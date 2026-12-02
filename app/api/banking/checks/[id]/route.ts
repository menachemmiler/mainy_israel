import { prisma } from "@/lib/db";
import { moneyJson } from "@/lib/api/money-json";
import { ApiError, errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  payeeName: z.string().min(1).optional(),
  amount: z.union([z.string(), z.number()]).optional(),
  status: z.enum(["READY", "DELIVERED", "DEPOSITED", "CLEARED", "RETURNED", "CANCELLED", "REPLACED"]).optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "BANK" });
    const { id } = await params;
    const body = patchSchema.parse(await request.json());
    const existing = await prisma.bankCheck.findFirst({
      where: { id, bankAccount: { entityId: principal.entityId } },
    });
    if (!existing) throw new ApiError(404, "צ׳ק לא נמצא");
    const item = await prisma.bankCheck.update({
      where: { id },
      data: {
        payeeName: body.payeeName,
        amount: body.amount != null ? String(body.amount) : undefined,
        status: body.status,
      },
    });
    await writeAudit({
      principal,
      action: "update",
      domain: "BANK",
      recordType: "BankCheck",
      recordId: item.id,
    });
    return json({ item: { ...item, amount: moneyJson(item.amount) } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "BANK" });
    const { id } = await params;
    const existing = await prisma.bankCheck.findFirst({
      where: { id, bankAccount: { entityId: principal.entityId } },
    });
    if (!existing) throw new ApiError(404, "צ׳ק לא נמצא");
    const item = await prisma.bankCheck.update({
      where: { id },
      data: { status: "CANCELLED" },
    });
    await writeAudit({
      principal,
      action: "cancel",
      domain: "BANK",
      recordType: "BankCheck",
      recordId: item.id,
    });
    return json({ item: { ...item, amount: moneyJson(item.amount) } });
  } catch (error) {
    return errorResponse(error);
  }
}
