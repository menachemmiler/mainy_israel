import { prisma } from "@/lib/db";
import { ApiError, errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { z } from "zod";

type Params = { params: Promise<{ id: string }> };

const patchSchema = z.object({
  nameHe: z.string().min(1).optional(),
  budgetAmount: z.union([z.string(), z.number(), z.null()]).optional(),
  divisionId: z.union([z.string(), z.null()]).optional(),
  isActive: z.boolean().optional(),
});

export async function PATCH(request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "PROJECT" });
    const { id } = await params;
    const body = patchSchema.parse(await request.json());
    const existing = await prisma.project.findFirst({ where: { id, entityId: principal.entityId } });
    if (!existing) throw new ApiError(404, "פרויקט לא נמצא");
    const item = await prisma.project.update({
      where: { id },
      data: {
        nameHe: body.nameHe,
        budgetAmount: body.budgetAmount === null ? null : body.budgetAmount != null ? String(body.budgetAmount) : undefined,
        divisionId: body.divisionId === undefined ? undefined : body.divisionId || null,
        isActive: body.isActive,
      },
    });
    await writeAudit({
      principal,
      action: "update",
      domain: "PROJECT",
      recordType: "Project",
      recordId: item.id,
    });
    return json({ item });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const principal = await requirePermission({ action: "UPDATE", domain: "PROJECT" });
    const { id } = await params;
    const existing = await prisma.project.findFirst({ where: { id, entityId: principal.entityId } });
    if (!existing) throw new ApiError(404, "פרויקט לא נמצא");
    const item = await prisma.project.update({ where: { id }, data: { isActive: false } });
    await writeAudit({
      principal,
      action: "archive",
      domain: "PROJECT",
      recordType: "Project",
      recordId: item.id,
    });
    return json({ item });
  } catch (error) {
    return errorResponse(error);
  }
}
