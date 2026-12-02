import { prisma } from "@/lib/db";
import { moneyJson } from "@/lib/api/money-json";
import { ApiError, errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { z } from "zod";

export async function GET(request: Request) {
  try {
    const principal = await requirePermission({ action: "READ", domain: "PAYMENT_REQUEST" });
    const archived = new URL(request.url).searchParams.get("archived") === "1";
    const items = await prisma.paymentRequest.findMany({
      where: { entityId: principal.entityId, archivedAt: archived ? { not: null } : null },
      include: { payee: true, submitter: true, project: true, division: true },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return json({
      items: items.map((item) => ({
        ...item,
        amount: moneyJson(item.amount),
        approvedAmount: moneyJson(item.approvedAmount),
        payOn: item.payOn ? item.payOn.toISOString().slice(0, 10) : null,
      })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

function parseAmount(value: string | number): string {
  const raw = String(value).trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,4})?$/.test(raw)) {
    throw new ApiError(400, "הסכום חייב להיות מספר, למשל 4200");
  }
  return raw;
}

const createSchema = z.object({
  title: z.string().min(1),
  amount: z.union([z.string(), z.number()]),
  payeeId: z.string().optional(),
  submitterName: z.string().optional(),
  projectId: z.string().optional(),
  divisionId: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const principal = await requirePermission({ action: "CREATE", domain: "PAYMENT_REQUEST" });
    const body = createSchema.parse(await request.json());
    const amount = parseAmount(body.amount);
    const count = await prisma.paymentRequest.count({ where: { entityId: principal.entityId } });
    const item = await prisma.paymentRequest.create({
      data: {
        entityId: principal.entityId,
        number: `REQ-${2000 + count + 1}`,
        title: body.title,
        amount,
        status: "pending_approval",
        payeeId: body.payeeId,
        submitterName: body.submitterName?.trim() || null,
        projectId: body.projectId,
        divisionId: body.divisionId || undefined,
      },
    });
    await writeAudit({
      principal,
      action: "create",
      domain: "PAYMENT_REQUEST",
      recordType: "PaymentRequest",
      recordId: item.id,
    });
    return json({ item: { ...item, amount: moneyJson(item.amount) } }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
