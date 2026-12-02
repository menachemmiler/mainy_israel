import { prisma } from "@/lib/db";
import { ApiError, errorResponse, json } from "@/lib/api/http";
import { saveInvoice } from "@/lib/payments/invoice";
import { normalizeIsraeliAccount } from "@/lib/payments/israeli-bank";
import { ensureVendor } from "@/lib/vendors/ensure";

const hits = new Map<string, number[]>();

function tooMany(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((time) => now - time < 60 * 60 * 1000);
  if (recent.length >= 8) return true;
  recent.push(now);
  hits.set(ip, recent);
  return false;
}

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

export async function POST(request: Request) {
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (tooMany(ip)) throw new ApiError(429, "אפשר לשלוח עד 8 בקשות בשעה מהקישור הזה");

    const form = await request.formData();
    if (text(form, "companySite")) return json({ ok: true, number: "" });

    const name = text(form, "name");
    const email = text(form, "email");
    const title = text(form, "title");
    const amountRaw = text(form, "amount").replace(/,/g, "");
    const bankName = text(form, "bankName");
    const branch = text(form, "branch");
    const accountNumber = text(form, "accountNumber").replace(/\s/g, "");
    const accountHolder = text(form, "accountHolder");
    const invoice = form.get("invoice");

    if (name.length < 2) throw new ApiError(400, "מלאו את השם");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, "מלאו כתובת מייל תקינה");
    if (title.length < 2) throw new ApiError(400, "תארו על מה התשלום");
    if (!/^\d+(\.\d{1,2})?$/.test(amountRaw) || Number(amountRaw) <= 0) {
      throw new ApiError(400, "הסכום חייב להיות מספר, למשל 4200");
    }
    if (accountHolder.length < 2) throw new ApiError(400, "מלאו את שם בעל החשבון");
    const account = normalizeIsraeliAccount({ bank: bankName, branch, account: accountNumber });
    if ("error" in account) throw new ApiError(400, account.error);

    const entity = await prisma.legalEntity.findFirst({ orderBy: { createdAt: "asc" } });
    if (!entity) throw new ApiError(503, "העמותה עדיין לא הוגדרה במערכת");

    const count = await prisma.paymentRequest.count({ where: { entityId: entity.id } });
    const created = await prisma.$transaction(async (tx) => {
      const payeeId = await ensureVendor(tx, {
        entityId: entity.id,
        name,
        email,
        accountHolder,
        bankName: account.label,
        branch: account.branch,
        accountNumber: account.account,
      });
      return tx.paymentRequest.create({
        data: {
          entityId: entity.id,
          number: `REQ-${2000 + count + 1}`,
          title,
          amount: amountRaw,
          status: "pending_approval",
          submitterName: name,
          submitterEmail: email,
          payeeId,
          payeeBankName: account.label,
          payeeBranch: account.branch,
          payeeAccountNumber: account.account,
          payeeAccountHolder: accountHolder,
          source: "public",
        },
      });
    });

    if (invoice instanceof File && invoice.size > 0) {
      try {
        const saved = await saveInvoice(created.id, invoice);
        await prisma.paymentRequest.update({ where: { id: created.id }, data: saved });
      } catch (error) {
        await prisma.paymentRequest.delete({ where: { id: created.id } });
        throw new ApiError(400, error instanceof Error ? error.message : "לא ניתן לצרף את הקובץ");
      }
    }

    return json({ ok: true, number: created.number }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
