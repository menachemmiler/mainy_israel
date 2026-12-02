import { prisma } from "@/lib/db";
import { can, maskNationalId } from "@/lib/rbac/engine";
import { ApiError, errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { cleanChannel, cleanNationalId, cleanRoles } from "@/lib/contacts/fields";
import { assertEmailAvailable, readVendorBank } from "@/lib/vendors/ensure";
import { z } from "zod";

export async function GET(request: Request) {
  try {
    const principal = await requirePermission({ action: "READ", domain: "CONTACT" });
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() ?? "";
    const role = searchParams.get("role");

    const contacts = await prisma.contact.findMany({
      where: {
        entityId: principal.entityId,
        isActive: true,
        mergedIntoId: null,
        ...(role ? { roles: { some: { role } } } : {}),
        ...(q
          ? {
              OR: [
                { displayName: { contains: q, mode: "insensitive" } },
                { lastName: { contains: q, mode: "insensitive" } },
                { firstName: { contains: q, mode: "insensitive" } },
                { city: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: { roles: true, channels: true, vendorAccount: true },
      orderBy: { displayName: "asc" },
      take: 100,
    });

    const allowId = can(principal, "READ", "CONTACT", undefined, "nationalId");
    return json({
      items: contacts.map((c) => ({
        ...c,
        nationalId: maskNationalId(c.nationalId, allowId),
      })),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

const createSchema = z.object({
  kind: z.enum(["PERSON", "FAMILY", "ORGANIZATION"]).default("PERSON"),
  displayName: z.string().min(1),
  firstName: z.string().optional(),
  lastName: z.string().optional(),
  city: z.string().optional(),
  roles: z.array(z.string()).default([]),
  nationalId: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().optional(),
  accountHolder: z.string().optional(),
  bankName: z.string().optional(),
  branch: z.string().optional(),
  accountNumber: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const principal = await requirePermission({ action: "CREATE", domain: "CONTACT" });
    const body = createSchema.parse(await request.json());
    const roles = cleanRoles(body.roles);
    const nationalId = cleanNationalId(body.nationalId);
    const channel = cleanChannel(body.phone);
    const bank = readVendorBank(body);
    const email = body.email?.trim() ?? "";
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, "כתובת המייל אינה תקינה");
    const emails = new Set<string>();
    if (email) emails.add(email);
    if (channel?.type === "email") emails.add(channel.value);
    for (const value of emails) await assertEmailAvailable(prisma, principal.entityId, value);
    if (nationalId && !can(principal, "CREATE", "CONTACT", undefined, "nationalId")) {
      throw new ApiError(403, "אין הרשאה לשמור תעודת זהות");
    }
    const channels = [
      ...(channel ? [{ type: channel.type, value: channel.value, isPrimary: true }] : []),
      ...(email ? [{ type: "email" as const, value: email, isPrimary: !channel }] : []),
    ];
    const contact = await prisma.contact.create({
      data: {
        entityId: principal.entityId,
        kind: body.kind,
        displayName: body.displayName,
        firstName: body.firstName,
        lastName: body.lastName,
        city: body.city || undefined,
        nationalId: nationalId ?? undefined,
        roles: { create: roles.map((role) => ({ role })) },
        channels: channels.length ? { create: channels } : undefined,
        vendorAccount:
          roles.includes("vendor") || bank
            ? { create: bank ?? {} }
            : undefined,
      },
      include: { roles: true, channels: true, vendorAccount: true },
    });
    await writeAudit({
      principal,
      action: "create",
      domain: "CONTACT",
      recordType: "Contact",
      recordId: contact.id,
      after: { displayName: contact.displayName },
    });
    const allowId = can(principal, "READ", "CONTACT", undefined, "nationalId");
    return json({ item: { ...contact, nationalId: maskNationalId(contact.nationalId, allowId) } }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
