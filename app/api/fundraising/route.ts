import { prisma } from "@/lib/db";
import { moneyJson } from "@/lib/api/money-json";
import { errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { z } from "zod";

export async function GET() {
  try {
    const principal = await requirePermission({ action: "READ", domain: "DONOR" });
    const items = await prisma.commitment.findMany({
      where: { entityId: principal.entityId },
      include: {
        contact: true,
        campaign: true,
        allocations: { include: { division: true } },
        donations: true,
      },
      orderBy: { createdAt: "desc" },
    });
    return json({
      items: items.map((item) => ({
        ...item,
        amount: moneyJson(item.amount),
        collected: item.donations.reduce((sum, d) => sum + Number(d.amount), 0).toFixed(2),
        donations: item.donations.map((d) => ({ ...d, amount: moneyJson(d.amount) })),
        allocations: item.allocations.map((a) => ({ ...a, amount: moneyJson(a.amount) })),
      })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

const createSchema = z.object({
  contactId: z.string(),
  amount: z.union([z.string(), z.number()]),
  purpose: z.string().optional(),
  campaignId: z.string().optional(),
  divisionId: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const principal = await requirePermission({ action: "CREATE", domain: "DONOR" });
    const body = createSchema.parse(await request.json());
    const item = await prisma.commitment.create({
      data: {
        entityId: principal.entityId,
        contactId: body.contactId,
        amount: String(body.amount),
        purpose: body.purpose,
        campaignId: body.campaignId,
        status: "PENDING",
        allocations: body.divisionId
          ? { create: { divisionId: body.divisionId, amount: String(body.amount) } }
          : undefined,
      },
    });
    await writeAudit({
      principal,
      action: "create",
      domain: "DONOR",
      recordType: "Commitment",
      recordId: item.id,
    });
    return json({ item: { ...item, amount: moneyJson(item.amount) } }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
