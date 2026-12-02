import { prisma } from "@/lib/db";
import { ApiError, errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "BANK" });
    const { id } = await params;
    const existing = await prisma.transferDraft.findFirst({
      where: { id, bankAccount: { entityId: principal.entityId } },
    });
    if (!existing) throw new ApiError(404, "טיוטה לא נמצאה");
    const item = await prisma.transferDraft.update({
      where: { id },
      data: { status: "CANCELLED" },
    });
    await writeAudit({
      principal,
      action: "cancel",
      domain: "BANK",
      recordType: "TransferDraft",
      recordId: item.id,
    });
    return json({ item });
  } catch (error) {
    return errorResponse(error);
  }
}
