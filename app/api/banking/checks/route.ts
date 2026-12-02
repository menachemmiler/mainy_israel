import { prisma } from "@/lib/db";
import { moneyJson } from "@/lib/api/money-json";
import { errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { z } from "zod";

export async function GET() {
  try {
    const principal = await requirePermission({ action: "READ", domain: "BANK" });
    const items = await prisma.bankCheck.findMany({
      where: { bankAccount: { entityId: principal.entityId } },
      include: { bankAccount: true },
      orderBy: { valueDate: "desc" },
    });
    return json({
      items: items.map((item) => ({ ...item, amount: moneyJson(item.amount) })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

const createSchema = z.object({
  bankAccountId: z.string(),
  number: z.string().min(1),
  payeeName: z.string().min(1),
  amount: z.union([z.string(), z.number()]),
  valueDate: z.string(),
  direction: z.enum(["INCOMING", "OUTGOING"]).default("OUTGOING"),
});

export async function POST(request: Request) {
  try {
    const principal = await requirePermission({ action: "CREATE", domain: "BANK" });
    const body = createSchema.parse(await request.json());
    const account = await prisma.bankAccount.findFirst({
      where: { id: body.bankAccountId, entityId: principal.entityId },
    });
    if (!account) {
      return json({ error: "חשבון לא נמצא" }, 404);
    }
    const item = await prisma.bankCheck.create({
      data: {
        bankAccountId: body.bankAccountId,
        number: body.number,
        payeeName: body.payeeName,
        amount: String(body.amount),
        valueDate: new Date(body.valueDate),
        direction: body.direction,
      },
    });
    await writeAudit({
      principal,
      action: "create",
      domain: "BANK",
      recordType: "BankCheck",
      recordId: item.id,
    });
    return json({ item: { ...item, amount: moneyJson(item.amount) } }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
