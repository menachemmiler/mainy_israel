import { prisma } from "@/lib/db";
import { can } from "@/lib/rbac/engine";
import { errorResponse, json, requirePrincipal } from "@/lib/api/http";

export async function GET() {
  try {
    const principal = await requirePrincipal();
    const entityId = principal.entityId;
    const [divisions, projects, contacts, users, accounts] = await Promise.all([
      prisma.division.findMany({ where: { entityId, isActive: true }, orderBy: { nameHe: "asc" } }),
      can(principal, "READ", "PROJECT")
        ? prisma.project.findMany({ where: { entityId, isActive: true }, orderBy: { nameHe: "asc" } })
        : Promise.resolve([]),
      can(principal, "READ", "CONTACT")
        ? prisma.contact.findMany({
            where: { entityId, isActive: true, mergedIntoId: null },
            select: { id: true, displayName: true },
            orderBy: { displayName: "asc" },
            take: 200,
          })
        : Promise.resolve([]),
      can(principal, "READ", "SETTINGS")
        ? prisma.user.findMany({
            where: { entityId, isActive: true },
            select: { id: true, nameHe: true, email: true },
            orderBy: { nameHe: "asc" },
          })
        : prisma.user.findMany({
            where: { entityId, isActive: true },
            select: { id: true, nameHe: true, email: true },
            orderBy: { nameHe: "asc" },
            take: 50,
          }),
      can(principal, "READ", "BANK")
        ? prisma.bankAccount.findMany({
            where: { entityId },
            select: { id: true, labelHe: true, currency: true },
            orderBy: { labelHe: "asc" },
          })
        : Promise.resolve([]),
    ]);
    return json({ divisions, projects, contacts, users, accounts });
  } catch (error) {
    return errorResponse(error);
  }
}
