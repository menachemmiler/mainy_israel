import { prisma } from "@/lib/db";
import { can, maskNationalId } from "@/lib/rbac/engine";
import { ApiError, errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { cleanChannel, cleanNationalId, cleanRole } from "@/lib/contacts/fields";
import { assertEmailAvailable, readVendorBank, setVendorEmail } from "@/lib/vendors/ensure";
import { moneyJson } from "@/lib/api/money-json";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "READ", domain: "CONTACT" });
    const { id } = await params;
    const contact = await prisma.contact.findFirst({
      where: { id, entityId: principal.entityId },
      include: {
        roles: true,
        channels: true,
        vendorAccount: true,
        addresses: true,
        commitments: { include: { allocations: { include: { division: true } } } },
        donations: { include: { allocations: { include: { division: true } } } },
        assignedTasks: { where: { status: { in: ["OPEN", "WAITING"] } }, take: 10 },
      },
    });
    if (!contact) throw new ApiError(404, "כרטיס לא נמצא");

    const isVendor = contact.roles.some((role) => role.role === "vendor");
    const canPayments = can(principal, "READ", "PAYMENT_REQUEST");
    const emails = contact.channels.filter((channel) => channel.type === "email").map((channel) => channel.value);
    const paymentRows =
      isVendor && canPayments
        ? await prisma.paymentRequest.findMany({
            where: {
              entityId: principal.entityId,
              OR: [
                { payeeId: contact.id },
                ...emails.map((email) => ({ submitterEmail: { equals: email, mode: "insensitive" as const } })),
              ],
            },
            include: {
              transferDrafts: { where: { status: { not: "CANCELLED" } }, orderBy: { createdAt: "desc" }, take: 1 },
            },
            orderBy: { createdAt: "desc" },
            take: 50,
          })
        : [];

    const allowId = can(principal, "READ", "CONTACT", undefined, "nationalId");
    const donorRead = can(principal, "READ", "DONOR");
    const divisionIds = principal.grants
      .filter((g) => g.domain === "DONOR" && g.scope.divisionId)
      .map((g) => g.scope.divisionId as string);
    const entityDonor = principal.grants.some((g) => g.domain === "DONOR" && g.scope.type === "ENTITY");

    const filterAlloc = <T extends { divisionId: string }>(rows: T[]) => {
      if (!donorRead) return [];
      if (entityDonor) return rows;
      return rows.filter((r) => divisionIds.includes(r.divisionId));
    };

    return json({
      item: {
        ...contact,
        nationalId: maskNationalId(contact.nationalId, allowId),
        commitments: donorRead ? contact.commitments : [],
        donations: (donorRead ? contact.donations : []).map((d) => ({
          ...d,
          allocations: filterAlloc(d.allocations),
        })),
        payments: isVendor && canPayments
          ? paymentRows.map((payment) => ({
              id: payment.id,
              number: payment.number,
              title: payment.title,
              amount: moneyJson(payment.amount),
              currency: payment.currency,
              createdAt: payment.createdAt,
              progress: paymentProgress(payment.status, payment.transferDrafts[0]?.status),
            }))
          : null,
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

const patchSchema = z.object({
  displayName: z.string().min(1).optional(),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  city: z.string().optional(),
  notes: z.string().optional(),
  kind: z.enum(["PERSON", "FAMILY", "ORGANIZATION"]).optional(),
  role: z.string().optional(),
  nationalId: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  accountHolder: z.string().optional(),
  bankName: z.string().optional(),
  branch: z.string().optional(),
  accountNumber: z.string().optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "CONTACT" });
    const { id } = await params;
    const body = patchSchema.parse(await request.json());
    const existing = await prisma.contact.findFirst({ where: { id, entityId: principal.entityId } });
    if (!existing) throw new ApiError(404, "כרטיס לא נמצא");

    const nationalId = cleanNationalId(body.nationalId);
    const role = cleanRole(body.role);
    const channel = cleanChannel(body.phone);
    const bankTouched =
      body.accountHolder !== undefined ||
      body.bankName !== undefined ||
      body.branch !== undefined ||
      body.accountNumber !== undefined;
    const bank = bankTouched ? readVendorBank(body) : undefined;
    if (nationalId !== undefined && !can(principal, "UPDATE", "CONTACT", undefined, "nationalId")) {
      throw new ApiError(403, "אין הרשאה לשמור תעודת זהות");
    }
    if (channel?.type === "email") {
      await assertEmailAvailable(prisma, existing.entityId, channel.value, id);
    }

    const item = await prisma.$transaction(async (tx) => {
      await tx.contact.update({
        where: { id },
        data: {
          displayName: body.displayName,
          firstName: body.firstName,
          lastName: body.lastName,
          city: body.city,
          notes: body.notes,
          kind: body.kind,
          ...(nationalId !== undefined ? { nationalId } : {}),
        },
      });
      if (role !== undefined) {
        await tx.contactRole.deleteMany({ where: { contactId: id } });
        if (role) await tx.contactRole.create({ data: { contactId: id, role } });
      }
      if (body.email !== undefined) {
        await setVendorEmail(tx, id, body.email.trim() || null);
      }
      if (bank !== undefined) {
        await tx.vendorProfile.upsert({
          where: { contactId: id },
          create: { contactId: id, ...(bank ?? {}) },
          update: bank ?? { accountHolder: null, bankName: null, branch: null, accountNumber: null },
        });
      }
      if (channel !== undefined) {
        const current = await tx.contactChannel.findFirst({
          where: { contactId: id },
          orderBy: [{ isPrimary: "desc" }, { id: "asc" }],
        });
        if (channel === null) {
          if (current) await tx.contactChannel.delete({ where: { id: current.id } });
        } else if (current) {
          await tx.contactChannel.update({
            where: { id: current.id },
            data: { type: channel.type, value: channel.value, isPrimary: true },
          });
        } else {
          await tx.contactChannel.create({
            data: { contactId: id, type: channel.type, value: channel.value, isPrimary: true },
          });
        }
      }
      return tx.contact.findFirstOrThrow({
        where: { id },
        include: { roles: true, channels: true, vendorAccount: true },
      });
    });
    const allowId = can(principal, "READ", "CONTACT", undefined, "nationalId");
    await writeAudit({
      principal,
      action: "update",
      domain: "CONTACT",
      recordType: "Contact",
      recordId: item.id,
    });
    return json({
      item: { ...item, nationalId: maskNationalId(item.nationalId, allowId) },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "CONTACT" });
    const { id } = await params;
    const existing = await prisma.contact.findFirst({ where: { id, entityId: principal.entityId } });
    if (!existing) throw new ApiError(404, "כרטיס לא נמצא");
    const item = await prisma.contact.update({ where: { id }, data: { isActive: false } });
    await writeAudit({
      principal,
      action: "archive",
      domain: "CONTACT",
      recordType: "Contact",
      recordId: item.id,
    });
    return json({ item });
  } catch (error) {
    return errorResponse(error);
  }
}

function paymentProgress(status: string, draftStatus?: string) {
  if (status === "rejected") return "rejected";
  if (status === "paid" || draftStatus === "EXECUTED" || draftStatus === "MATCHED") return "done";
  if (status === "approved" || status === "partial") return "approved_waiting";
  return "pending";
}
