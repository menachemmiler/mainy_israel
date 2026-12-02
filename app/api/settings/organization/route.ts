import { prisma } from "@/lib/db";
import { errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { z } from "zod";

export async function GET() {
  try {
    const principal = await requirePermission({ action: "READ", domain: "ORGANIZATION" });
    const entityId = principal.entityId;
    const [entity, divisions, branches, funds, campaigns, projects] = await Promise.all([
      prisma.legalEntity.findUnique({ where: { id: entityId } }),
      prisma.division.findMany({ where: { entityId }, orderBy: { nameHe: "asc" } }),
      prisma.branch.findMany({ where: { entityId }, orderBy: { nameHe: "asc" } }),
      prisma.fund.findMany({ where: { entityId }, orderBy: { nameHe: "asc" } }),
      prisma.campaign.findMany({ where: { entityId }, orderBy: { nameHe: "asc" } }),
      prisma.project.findMany({ where: { entityId, isActive: true }, orderBy: { nameHe: "asc" } }),
    ]);
    return json({ entity, divisions, branches, funds, campaigns, projects });
  } catch (error) {
    return errorResponse(error);
  }
}

const createSchema = z.object({
  kind: z.enum(["division", "branch", "fund", "campaign"]),
  nameHe: z.string().min(1),
  code: z.string().min(1).optional(),
  city: z.string().optional(),
  isCharityFund: z.boolean().optional(),
  isRestricted: z.boolean().optional(),
});

export async function POST(request: Request) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "ORGANIZATION" });
    const body = createSchema.parse(await request.json());
    const entityId = principal.entityId;
    let item;
    if (body.kind === "division") {
      item = await prisma.division.create({
        data: {
          entityId,
          code: body.code ?? body.nameHe.slice(0, 12),
          nameHe: body.nameHe,
          isCharityFund: body.isCharityFund ?? false,
        },
      });
    } else if (body.kind === "branch") {
      item = await prisma.branch.create({
        data: { entityId, code: body.code ?? body.nameHe.slice(0, 12), nameHe: body.nameHe, city: body.city ?? "" },
      });
    } else if (body.kind === "fund") {
      item = await prisma.fund.create({
        data: {
          entityId,
          code: body.code ?? body.nameHe.slice(0, 12),
          nameHe: body.nameHe,
          isRestricted: body.isRestricted ?? false,
        },
      });
    } else {
      item = await prisma.campaign.create({ data: { entityId, nameHe: body.nameHe } });
    }
    await writeAudit({
      principal,
      action: "create",
      domain: "ORGANIZATION",
      recordType: body.kind,
      recordId: item.id,
    });
    return json({ item }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}

const patchSchema = z.object({
  kind: z.enum(["division", "branch", "fund", "campaign"]),
  id: z.string(),
  nameHe: z.string().min(1).optional(),
  code: z.string().optional(),
  city: z.string().optional(),
  isActive: z.boolean().optional(),
  isRestricted: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "ORGANIZATION" });
    const body = patchSchema.parse(await request.json());
    const entityId = principal.entityId;
    let item;
    if (body.kind === "division") {
      item = await prisma.division.updateMany({
        where: { id: body.id, entityId },
        data: {
          nameHe: body.nameHe,
          code: body.code,
          isActive: body.isActive,
        },
      });
    } else if (body.kind === "branch") {
      item = await prisma.branch.updateMany({
        where: { id: body.id, entityId },
        data: { nameHe: body.nameHe, code: body.code, city: body.city, isActive: body.isActive },
      });
    } else if (body.kind === "fund") {
      item = await prisma.fund.updateMany({
        where: { id: body.id, entityId },
        data: { nameHe: body.nameHe, code: body.code, isRestricted: body.isRestricted },
      });
    } else {
      item = await prisma.campaign.updateMany({
        where: { id: body.id, entityId },
        data: { nameHe: body.nameHe, isActive: body.isActive },
      });
    }
    if (!item.count) return json({ error: "רשומה לא נמצאה" }, 404);
    await writeAudit({
      principal,
      action: "update",
      domain: "ORGANIZATION",
      recordType: body.kind,
      recordId: body.id,
    });
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "ORGANIZATION" });
    const body = z.object({ kind: z.enum(["division", "branch", "campaign"]), id: z.string() }).parse(await request.json());
    const entityId = principal.entityId;
    let count = 0;
    if (body.kind === "division") {
      count = (
        await prisma.division.updateMany({ where: { id: body.id, entityId }, data: { isActive: false } })
      ).count;
    } else if (body.kind === "branch") {
      count = (await prisma.branch.updateMany({ where: { id: body.id, entityId }, data: { isActive: false } })).count;
    } else {
      count = (await prisma.campaign.updateMany({ where: { id: body.id, entityId }, data: { isActive: false } })).count;
    }
    if (!count) return json({ error: "רשומה לא נמצאה" }, 404);
    await writeAudit({
      principal,
      action: "archive",
      domain: "ORGANIZATION",
      recordType: body.kind,
      recordId: body.id,
    });
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
