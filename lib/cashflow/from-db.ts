import type { CashflowItemInput } from "@/lib/cashflow/forecast";
import { prisma } from "@/lib/db";
import { toIsoDate } from "@/lib/dates";

function remaining(amount: { toFixed: () => string } | number | string, paid: number) {
  return Math.max(0, Number(amount) - paid);
}

export async function cashflowItemsFromDb(entityId: string, currency: "ILS" | "USD" | "EUR"): Promise<CashflowItemInput[]> {
  const [payments, commitments, checks, drafts] = await Promise.all([
    prisma.paymentRequest.findMany({
      where: {
        entityId,
        currency,
        status: { in: ["pending_approval", "approved", "partial"] },
        archivedAt: null,
      },
      include: { payee: true },
    }),
    prisma.commitment.findMany({
      where: { entityId, currency, status: { in: ["PENDING", "FAILED", "PARTIAL", "FUTURE"] } },
      include: { contact: true, donations: true },
    }),
    prisma.bankCheck.findMany({
      where: {
        bankAccount: { entityId, currency },
        status: { in: ["READY", "DELIVERED", "DEPOSITED"] },
      },
    }),
    prisma.transferDraft.findMany({
      where: {
        bankAccount: { entityId, currency },
        status: { in: ["LOCAL_DRAFT", "MOCK_PREPARED", "AWAITING_SIGNATURES", "AWAITING_BANK_VERIFY"] },
      },
      include: { items: true },
    }),
  ]);

  const items: CashflowItemInput[] = [];

  for (const p of payments) {
    const dated = p.status === "approved" || p.status === "partial";
    items.push({
      id: `pay-${p.id}`,
      date: p.payOn ? toIsoDate(p.payOn) : dated ? toIsoDate(p.updatedAt) : null,
      direction: "OUT",
      amount: String(p.approvedAmount ?? p.amount),
      currency,
      source: "PAYMENT_REQUEST",
      sourceLabelHe: "בקשת תשלום",
      description: `${p.number} · ${p.title}`,
      certainty: p.status === "approved" ? "HIGH" : "MEDIUM",
      ownerHe: p.payee?.displayName ?? "ממתין לאישור",
      version: p.version,
      accountKey: "ils",
    });
  }

  for (const c of commitments) {
    const paid = c.donations.reduce((sum, d) => sum + Number(d.amount), 0);
    const left = remaining(c.amount, paid);
    if (left <= 0) continue;
    items.push({
      id: `commit-${c.id}`,
      date: null,
      direction: "IN",
      amount: left.toFixed(2),
      currency,
      source: "COMMITMENT",
      sourceLabelHe: "התחייבות לגבייה",
      description: c.purpose ?? c.contact.displayName,
      certainty: c.status === "PENDING" ? "HIGH" : "MEDIUM",
      ownerHe: c.contact.displayName,
      version: 1,
      accountKey: "ils",
    });
  }

  for (const check of checks) {
    items.push({
      id: `check-${check.id}`,
      date: toIsoDate(check.valueDate),
      direction: check.direction === "INCOMING" ? "IN" : "OUT",
      amount: String(check.amount),
      currency,
      source: "CHECK",
      sourceLabelHe: "פנקס צ׳קים",
      description: `צ׳ק ${check.number} · ${check.payeeName}`,
      certainty: "CONFIRMED",
      ownerHe: check.payeeName,
      version: 1,
      accountKey: "ils",
    });
  }

  for (const d of drafts) {
    items.push({
      id: `draft-${d.id}`,
      date: toIsoDate(d.transferDate),
      direction: "OUT",
      amount: String(d.amount),
      currency,
      source: "TRANSFER_DRAFT",
      sourceLabelHe: "טיוטת העברה",
      description: d.listName ?? d.items[0]?.beneficiaryName ?? "טיוטה",
      certainty: "HIGH",
      ownerHe: d.items[0]?.beneficiaryName ?? "טיוטה",
      version: 1,
      accountKey: "ils",
      linkedDraft: true,
    });
  }

  return items;
}
