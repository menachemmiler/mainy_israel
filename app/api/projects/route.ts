import { prisma } from "@/lib/db";
import { errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import type { Decimal } from "@prisma/client/runtime/library";
import { z } from "zod";

function money(value: Decimal | null | undefined) {
  return value == null ? "0" : value.toFixed();
}

function expectedOf(cost: {
  status: string;
  estimateAmount: Decimal | null;
  committedAmount: Decimal | null;
  invoicedAmount: Decimal | null;
}) {
  if (cost.status === "NOT_REQUIRED") return 0;
  const invoiced = Number(cost.invoicedAmount ?? 0);
  const committed = Number(cost.committedAmount ?? 0);
  const estimate = Number(cost.estimateAmount ?? 0);
  if (invoiced > 0) return invoiced;
  if (committed > 0) return committed;
  return estimate;
}

function approvedOpenOf(cost: {
  committedAmount: Decimal | null;
  invoicedAmount: Decimal | null;
  paidAmount: Decimal | null;
  status: string;
}) {
  if (cost.status === "ESTIMATE" || cost.status === "UNREPORTED" || cost.status === "NOT_REQUIRED") {
    return 0;
  }
  const approved = Math.max(Number(cost.invoicedAmount ?? 0), Number(cost.committedAmount ?? 0));
  return Math.max(0, approved - Number(cost.paidAmount ?? 0));
}

export async function GET() {
  try {
    const principal = await requirePermission({ action: "READ", domain: "PROJECT" });
    const items = await prisma.project.findMany({
      where: { entityId: principal.entityId, isActive: true },
      include: {
        division: true,
        costs: {
          include: {
            owner: { select: { nameHe: true, email: true } },
            tasks: {
              where: { status: { in: ["OPEN", "WAITING"] } },
              orderBy: { priority: "desc" },
              take: 3,
            },
          },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { nameHe: "asc" },
    });

    return json({
      items: items.map((project) => {
        const expected = project.costs.reduce((sum, c) => sum + expectedOf(c), 0);
        const paid = project.costs.reduce((sum, c) => sum + Number(c.paidAmount ?? 0), 0);
        const approvedOpen = project.costs.reduce((sum, c) => sum + approvedOpenOf(c), 0);
        const unreported = project.costs.filter((c) => c.status === "ESTIMATE" || c.status === "UNREPORTED");
        return {
          id: project.id,
          code: project.code,
          nameHe: project.nameHe,
          divisionId: project.divisionId,
          divisionHe: project.division?.nameHe ?? null,
          budget: money(project.budgetAmount),
          expectedCost: expected.toFixed(2),
          paid: paid.toFixed(2),
          approvedOpen: approvedOpen.toFixed(2),
          unreportedCount: unreported.length,
          costs: project.costs.map((c) => ({
            id: c.id,
            titleHe: c.titleHe,
            status: c.status,
            estimateAmount: money(c.estimateAmount),
            committedAmount: money(c.committedAmount),
            invoicedAmount: money(c.invoicedAmount),
            paidAmount: money(c.paidAmount),
            notes: c.notes,
            ownerHe: c.owner?.nameHe ?? null,
            openTasks: c.tasks.map((t) => ({
              id: t.id,
              title: t.title,
              description: t.description,
            })),
          })),
        };
      }),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

const createSchema = z.object({
  nameHe: z.string().min(1),
  code: z.string().min(1),
  budgetAmount: z.union([z.string(), z.number()]).optional(),
  divisionId: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const principal = await requirePermission({ action: "CREATE", domain: "PROJECT" });
    const body = createSchema.parse(await request.json());
    const item = await prisma.project.create({
      data: {
        entityId: principal.entityId,
        nameHe: body.nameHe,
        code: body.code,
        budgetAmount: body.budgetAmount != null ? String(body.budgetAmount) : undefined,
        divisionId: body.divisionId || undefined,
      },
    });
    await writeAudit({
      principal,
      action: "create",
      domain: "PROJECT",
      recordType: "Project",
      recordId: item.id,
    });
    return json({ item }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
