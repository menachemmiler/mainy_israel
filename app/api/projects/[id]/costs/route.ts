import { prisma } from "@/lib/db";
import { moneyJson } from "@/lib/api/money-json";
import { ApiError, errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

const createSchema = z.object({
  titleHe: z.string().min(1),
  status: z.enum(["UNREPORTED", "ESTIMATE", "COMMITTED", "INVOICED", "PAID", "NOT_REQUIRED"]).optional(),
  estimateAmount: z.union([z.string(), z.number()]).optional(),
  committedAmount: z.union([z.string(), z.number()]).optional(),
  invoicedAmount: z.union([z.string(), z.number()]).optional(),
  paidAmount: z.union([z.string(), z.number()]).optional(),
  notes: z.string().optional(),
});

export async function POST(request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "CREATE", domain: "PROJECT" });
    const { id } = await params;
    const project = await prisma.project.findFirst({ where: { id, entityId: principal.entityId } });
    if (!project) throw new ApiError(404, "פרויקט לא נמצא");
    const body = createSchema.parse(await request.json());
    const item = await prisma.projectCost.create({
      data: {
        projectId: id,
        titleHe: body.titleHe,
        status: body.status ?? "ESTIMATE",
        estimateAmount: body.estimateAmount != null ? String(body.estimateAmount) : undefined,
        committedAmount: body.committedAmount != null ? String(body.committedAmount) : undefined,
        invoicedAmount: body.invoicedAmount != null ? String(body.invoicedAmount) : undefined,
        paidAmount: body.paidAmount != null ? String(body.paidAmount) : undefined,
        notes: body.notes,
        ownerId: principal.userId,
      },
    });
    await writeAudit({
      principal,
      action: "create",
      domain: "PROJECT",
      recordType: "ProjectCost",
      recordId: item.id,
    });
    return json(
      {
        item: {
          ...item,
          estimateAmount: moneyJson(item.estimateAmount),
          committedAmount: moneyJson(item.committedAmount),
          invoicedAmount: moneyJson(item.invoicedAmount),
          paidAmount: moneyJson(item.paidAmount),
        },
      },
      201,
    );
  } catch (error) {
    return errorResponse(error);
  }
}
