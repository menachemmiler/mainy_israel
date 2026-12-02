import { prisma } from "@/lib/db";
import { moneyJson } from "@/lib/api/money-json";
import { ApiError, errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

async function load(entityId: string, id: string) {
  const item = await prisma.paymentRequest.findFirst({
    where: { id, entityId },
    include: {
      payee: true,
      submitter: true,
      project: true,
      division: true,
      transferDrafts: { where: { status: { not: "CANCELLED" } }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!item) throw new ApiError(404, "בקשה לא נמצאה");
  const openDraft = item.transferDrafts[0] ?? null;
  const { transferDrafts: _drafts, ...rest } = item;
  return {
    ...rest,
    openDraft: openDraft ? { id: openDraft.id, status: openDraft.status } : null,
    amount: moneyJson(item.amount),
    approvedAmount: moneyJson(item.approvedAmount),
    payOn: item.payOn ? item.payOn.toISOString().slice(0, 10) : null,
  };
}

export async function GET(_request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "READ", domain: "PAYMENT_REQUEST" });
    const { id } = await params;
    return json({ item: await load(principal.entityId, id) });
  } catch (error) {
    return errorResponse(error);
  }
}

const patchSchema = z.object({
  status: z.enum(["draft", "pending_approval", "approved", "partial", "needs_info", "rejected", "paid"]).optional(),
  approvedAmount: z.union([z.string(), z.number()]).optional(),
  remainderDecision: z.enum(["OPEN", "CANCELLED"]).optional(),
  remainderReason: z.string().optional(),
  title: z.string().min(1).optional(),
  amount: z.union([z.string(), z.number()]).optional(),
  submitterName: z.string().nullable().optional(),
  payeeId: z.string().nullable().optional(),
  projectId: z.string().nullable().optional(),
  divisionId: z.string().nullable().optional(),
  payOn: z.string().nullable().optional(),
  archived: z.boolean().optional(),
  note: z.string().optional(),
  version: z.number(),
});

function decimalAmount(value: string | number, label: string): string {
  const raw = String(value).trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,4})?$/.test(raw) || Number(raw) <= 0) {
    throw new ApiError(400, `${label} חייב להיות מספר גדול מאפס`);
  }
  return raw;
}

export async function PATCH(request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "PAYMENT_REQUEST" });
    const { id } = await params;
    const body = patchSchema.parse(await request.json());
    const existing = await prisma.paymentRequest.findFirst({ where: { id, entityId: principal.entityId } });
    if (!existing) throw new ApiError(404, "בקשה לא נמצאה");
    if (existing.version !== body.version) {
      throw new ApiError(409, "התנגשות עריכה. רענן והכרע.");
    }
    if (body.status === "approved" || body.status === "partial") {
      await requirePermission({ action: "APPROVE", domain: "PAYMENT_REQUEST" });
    }

    if (body.payOn && !/^\d{4}-\d{2}-\d{2}$/.test(body.payOn)) {
      throw new ApiError(400, "מועד תשלום לא תקין");
    }

    let divisionId = body.divisionId === undefined ? undefined : body.divisionId || null;
    let projectId = body.projectId === undefined ? undefined : body.projectId || null;
    if (projectId) {
      const project = await prisma.project.findFirst({
        where: { id: projectId, entityId: principal.entityId, isActive: true },
      });
      if (!project) throw new ApiError(400, "הפרויקט לא נמצא");
      if (project.divisionId) divisionId = project.divisionId;
    }
    if (divisionId) {
      const division = await prisma.division.findFirst({
        where: { id: divisionId, entityId: principal.entityId, isActive: true },
      });
      if (!division) throw new ApiError(400, "האגף לא נמצא");
    }

    const requested = Number(existing.amount);
    let approvedAmount: string | undefined;
    let remainderDecision: string | undefined;
    let remainderReason: string | undefined;

    if (body.status === "partial") {
      if (body.approvedAmount == null) throw new ApiError(400, "חסר הסכום לאישור");
      approvedAmount = decimalAmount(body.approvedAmount, "הסכום לאישור");
      const approved = Number(approvedAmount);
      if (approved >= requested) {
        throw new ApiError(400, "באישור חלקי הסכום חייב להיות קטן מהסכום המבוקש. לאישור מלא השתמשו באישור הוצאה.");
      }
      if (body.remainderDecision !== "OPEN" && body.remainderDecision !== "CANCELLED") {
        throw new ApiError(400, "בחרו מה קורה עם היתרה");
      }
      const reason = body.remainderReason?.trim() ?? "";
      if (!reason) throw new ApiError(400, "תעדו סיבה ליתרה");
      remainderDecision = body.remainderDecision;
      remainderReason = reason;
    } else if (body.status === "approved") {
      approvedAmount = existing.amount.toString();
    } else if (body.approvedAmount != null) {
      approvedAmount = decimalAmount(body.approvedAmount, "הסכום לאישור");
    }

    const item = await prisma.paymentRequest.update({
      where: { id },
      data: {
        status: body.status,
        title: body.title,
        amount: body.amount != null ? decimalAmount(body.amount, "הסכום") : undefined,
        approvedAmount,
        remainderDecision,
        remainderReason,
        submitterName: body.submitterName === undefined ? undefined : body.submitterName?.trim() || null,
        submitterId: body.submitterName === undefined ? undefined : null,
        payeeId: body.payeeId === undefined ? undefined : body.payeeId || null,
        projectId,
        divisionId,
        payOn:
          body.payOn === undefined ? undefined : body.payOn ? new Date(`${body.payOn}T12:00:00.000Z`) : null,
        archivedAt: body.archived === undefined ? undefined : body.archived ? new Date() : null,
        version: { increment: 1 },
      },
    });
    await writeAudit({
      principal,
      action: body.status ?? "update",
      domain: "PAYMENT_REQUEST",
      recordType: "PaymentRequest",
      recordId: item.id,
      reason: remainderReason ?? body.note,
    });
    return json({ item: await load(principal.entityId, id) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "PAYMENT_REQUEST" });
    const { id } = await params;
    const existing = await prisma.paymentRequest.findFirst({ where: { id, entityId: principal.entityId } });
    if (!existing) throw new ApiError(404, "בקשה לא נמצאה");
    const item = await prisma.paymentRequest.update({
      where: { id },
      data: { status: "rejected", version: { increment: 1 } },
    });
    await writeAudit({
      principal,
      action: "cancel",
      domain: "PAYMENT_REQUEST",
      recordType: "PaymentRequest",
      recordId: item.id,
    });
    return json({ item: { ...item, amount: moneyJson(item.amount) } });
  } catch (error) {
    return errorResponse(error);
  }
}
