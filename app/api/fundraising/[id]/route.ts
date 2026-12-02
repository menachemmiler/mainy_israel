import { prisma } from "@/lib/db";
import { moneyJson } from "@/lib/api/money-json";
import { ApiError, errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  status: z.enum(["FUTURE", "PENDING", "FAILED", "PARTIAL", "COLLECTED", "CANCELLED", "REFUNDED"]).optional(),
  purpose: z.string().optional(),
  amount: z.union([z.string(), z.number()]).optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "DONOR" });
    const { id } = await params;
    const body = patchSchema.parse(await request.json());
    const existing = await prisma.commitment.findFirst({ where: { id, entityId: principal.entityId } });
    if (!existing) throw new ApiError(404, "התחייבות לא נמצאה");
    const item = await prisma.commitment.update({
      where: { id },
      data: {
        status: body.status,
        purpose: body.purpose,
        amount: body.amount != null ? String(body.amount) : undefined,
      },
    });
    await writeAudit({
      principal,
      action: "update",
      domain: "DONOR",
      recordType: "Commitment",
      recordId: item.id,
    });
    return json({ item: { ...item, amount: moneyJson(item.amount) } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "DONOR" });
    const { id } = await params;
    const existing = await prisma.commitment.findFirst({ where: { id, entityId: principal.entityId } });
    if (!existing) throw new ApiError(404, "התחייבות לא נמצאה");
    const item = await prisma.commitment.update({
      where: { id },
      data: { status: "CANCELLED" },
    });
    await writeAudit({
      principal,
      action: "cancel",
      domain: "DONOR",
      recordType: "Commitment",
      recordId: item.id,
    });
    return json({ item: { ...item, amount: moneyJson(item.amount) } });
  } catch (error) {
    return errorResponse(error);
  }
}
