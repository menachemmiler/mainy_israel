import { ApiError } from "@/lib/api/http";
import { normalizeIsraeliAccount } from "@/lib/payments/israeli-bank";
import type { Prisma, PrismaClient } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type VendorPaymentDetails = {
  entityId: string;
  name: string;
  email: string;
  accountHolder: string;
  bankName: string;
  branch: string;
  accountNumber: string;
};

export function readVendorBank(input: {
  accountHolder?: string;
  bankName?: string;
  branch?: string;
  accountNumber?: string;
}) {
  const accountHolder = input.accountHolder?.trim() ?? "";
  const bankName = input.bankName?.trim() ?? "";
  const branch = input.branch?.trim() ?? "";
  const accountNumber = input.accountNumber?.trim() ?? "";
  if (!accountHolder && !bankName && !branch && !accountNumber) return null;
  if (accountHolder.length < 2) throw new ApiError(400, "מלאו את שם בעל החשבון");
  const account = normalizeIsraeliAccount({ bank: bankName, branch, account: accountNumber });
  if ("error" in account) throw new ApiError(400, account.error);
  return {
    accountHolder,
    bankName: account.label,
    branch: account.branch,
    accountNumber: account.account,
  };
}

export async function assertEmailAvailable(db: Db, entityId: string, email: string, exceptContactId?: string) {
  const taken = await db.contactChannel.findFirst({
    where: {
      type: "email",
      value: { equals: email, mode: "insensitive" },
      ...(exceptContactId ? { contactId: { not: exceptContactId } } : {}),
      contact: { entityId, isActive: true, mergedIntoId: null },
    },
    select: { id: true },
  });
  if (taken) throw new ApiError(400, "המייל כבר שמור על כרטיס אחר");
}

/** Find a vendor by email, then by name. Create one when neither matches. */
export async function ensureVendor(db: Db, details: VendorPaymentDetails) {
  const email = details.email.trim();
  const name = details.name.trim();
  if (!EMAIL.test(email)) throw new ApiError(400, "מלאו כתובת מייל תקינה");

  const include = { channels: true, roles: true } as const;
  const byEmail = await db.contact.findFirst({
    where: {
      entityId: details.entityId,
      isActive: true,
      mergedIntoId: null,
      channels: { some: { type: "email", value: { equals: email, mode: "insensitive" } } },
    },
    include,
  });
  const existing =
    byEmail ??
    (await db.contact.findFirst({
      where: {
        entityId: details.entityId,
        isActive: true,
        mergedIntoId: null,
        displayName: { equals: name, mode: "insensitive" },
        roles: { some: { role: "vendor" } },
      },
      include,
    }));

  const bank = {
    accountHolder: details.accountHolder,
    bankName: details.bankName,
    branch: details.branch,
    accountNumber: details.accountNumber,
  };

  if (!existing) {
    await assertEmailAvailable(db, details.entityId, email);
    const created = await db.contact.create({
      data: {
        entityId: details.entityId,
        kind: "ORGANIZATION",
        displayName: name,
        roles: { create: [{ role: "vendor" }] },
        channels: { create: [{ type: "email", value: email, isPrimary: true }] },
        vendorAccount: { create: bank },
      },
    });
    return created.id;
  }

  await db.contact.update({ where: { id: existing.id }, data: { displayName: name } });
  if (!existing.roles.some((role) => role.role === "vendor")) {
    await db.contactRole.create({ data: { contactId: existing.id, role: "vendor" } });
  }
  const hasEmail = existing.channels.some(
    (channel) => channel.type === "email" && channel.value.toLowerCase() === email.toLowerCase(),
  );
  if (!hasEmail) {
    await assertEmailAvailable(db, details.entityId, email, existing.id);
    await db.contactChannel.create({
      data: {
        contactId: existing.id,
        type: "email",
        value: email,
        isPrimary: existing.channels.length === 0,
      },
    });
  }
  await db.vendorProfile.upsert({
    where: { contactId: existing.id },
    create: { contactId: existing.id, ...bank },
    update: bank,
  });
  return existing.id;
}

export async function setVendorEmail(db: Db, contactId: string, email: string | null) {
  if (email && !EMAIL.test(email)) throw new ApiError(400, "כתובת המייל אינה תקינה");
  if (email) {
    const contact = await db.contact.findFirst({ where: { id: contactId }, select: { entityId: true } });
    if (contact) await assertEmailAvailable(db, contact.entityId, email, contactId);
  }
  const current = await db.contactChannel.findFirst({
    where: { contactId, type: "email" },
    orderBy: [{ isPrimary: "desc" }, { id: "asc" }],
  });
  if (!email) {
    if (current) await db.contactChannel.delete({ where: { id: current.id } });
    return;
  }
  if (current) {
    await db.contactChannel.update({ where: { id: current.id }, data: { value: email } });
    return;
  }
  await db.contactChannel.create({
    data: { contactId, type: "email", value: email, isPrimary: true },
  });
}
