import { prisma } from "@/lib/db";
import { moneyJson } from "@/lib/api/money-json";
import { ApiError, errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  titleHe: z.string().min(1).optional(),
  status: z.enum(["UNREPORTED", "ESTIMATE", "COMMITTED", "INVOICED", "PAID", "NOT_REQUIRED"]).optional(),
  estimateAmount: z.union([z.string(), z.number()]).optional(),
  committedAmount: z.union([z.string(), z.number()]).optional(),
  invoicedAmount: z.union([z.string(), z.number()]).optional(),
  paidAmount: z.union([z.string(), z.number()]).optional(),
  notes: z.string().optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "PROJECT" });
    const { id } = await params;
    const body = patchSchema.parse(await request.json());
    const existing = await prisma.projectCost.findFirst({
      where: { id, project: { entityId: principal.entityId } },
    });
    if (!existing) throw new ApiError(404, "סעיף עלות לא נמצא");
    const item = await prisma.projectCost.update({
      where: { id },
      data: {
        titleHe: body.titleHe,
        status: body.status,
        estimateAmount: body.estimateAmount != null ? String(body.estimateAmount) : undefined,
        committedAmount: body.committedAmount != null ? String(body.committedAmount) : undefined,
        invoicedAmount: body.invoicedAmount != null ? String(body.invoicedAmount) : undefined,
        paidAmount: body.paidAmount != null ? String(body.paidAmount) : undefined,
        notes: body.notes,
      },
    });
    await writeAudit({
      principal,
      action: "update",
      domain: "PROJECT",
      recordType: "ProjectCost",
      recordId: item.id,
    });
    return json({
      item: {
        ...item,
        estimateAmount: moneyJson(item.estimateAmount),
        committedAmount: moneyJson(item.committedAmount),
        invoicedAmount: moneyJson(item.invoicedAmount),
        paidAmount: moneyJson(item.paidAmount),
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "PROJECT" });
    const { id } = await params;
    const existing = await prisma.projectCost.findFirst({
      where: { id, project: { entityId: principal.entityId } },
    });
    if (!existing) throw new ApiError(404, "סעיף עלות לא נמצא");
    await prisma.projectCost.delete({ where: { id } });
    await writeAudit({
      principal,
      action: "delete",
      domain: "PROJECT",
      recordType: "ProjectCost",
      recordId: id,
    });
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
