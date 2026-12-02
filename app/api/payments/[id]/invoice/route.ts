import { prisma } from "@/lib/db";
import { ApiError, errorResponse, requirePermission } from "@/lib/api/http";
import { invoiceContentType, readInvoice } from "@/lib/payments/invoice";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "READ", domain: "PAYMENT_REQUEST" });
    const { id } = await params;
    const item = await prisma.paymentRequest.findFirst({
      where: { id, entityId: principal.entityId },
    });
    if (!item?.invoicePath) throw new ApiError(404, "אין חשבונית מצורפת");
    const bytes = await readInvoice(item.invoicePath);
    if (!bytes) throw new ApiError(404, "הקובץ לא נמצא");
    const name = item.invoiceFileName || "invoice";
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": invoiceContentType(item.invoicePath),
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(name)}`,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
