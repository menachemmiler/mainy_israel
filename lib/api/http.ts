import { NextResponse } from "next/server";
import { FibiApiError } from "@/services/fibi/client";
import { getSessionFromCookies } from "@/lib/auth/session";
import { loadPrincipal } from "@/lib/auth/principal";
import { assertAllowed } from "@/lib/rbac/engine";
import type { AccessCheck, AuthPrincipal } from "@/lib/rbac/types";
import { prisma } from "@/lib/db";
import type { DomainCode } from "@prisma/client";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function json<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

function prismaCode(error: unknown): string | undefined {
  if (error && typeof error === "object" && "code" in error && typeof (error as { code: unknown }).code === "string") {
    return (error as { code: string }).code;
  }
  return undefined;
}

export function isDbUnreachable(error: unknown) {
  const code = prismaCode(error);
  if (code === "P1001" || code === "P1002" || code === "P1017") return true;
  const message = error instanceof Error ? error.message : "";
  return /Can't reach database|Timed out fetching a new connection/i.test(message);
}

function prismaUserMessage(error: unknown): string | null {
  const code = prismaCode(error);
  if (isDbUnreachable(error)) {
    return "אין חיבור למסד כרגע. נסו שוב בעוד כמה שניות.";
  }
  if (code === "P2002") return "כבר קיימת רשומה עם אותו קוד.";
  if (code === "P2003") return "אי אפשר לשמור: חסרה רשומה מקושרת.";
  if (code === "P2025") return "הרשומה לא נמצאה.";
  return null;
}

export function errorResponse(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json({ error: error.message, details: error.details }, { status: error.status });
  }
  if (error instanceof FibiApiError) {
    console.error(error);
    return NextResponse.json(
      { error: error.message, details: error.body.details },
      { status: error.body.status && error.body.status < 500 ? error.body.status : 502 },
    );
  }
  if (error instanceof Error && /^(Missing secret: |TOKEN_ENCRYPTION_KEY )/.test(error.message)) {
    console.error(error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const prismaMessage = prismaUserMessage(error);
  if (prismaMessage) {
    console.error(error);
    return NextResponse.json({ error: prismaMessage }, { status: 503 });
  }
  if (error && typeof error === "object" && "status" in error && "message" in error) {
    const e = error as { status: number; message: string; errors?: unknown; decision?: unknown };
    return NextResponse.json(
      { error: e.message, details: e.errors ?? e.decision },
      { status: e.status || 500 },
    );
  }
  console.error(error);
  return NextResponse.json({ error: "שגיאת שרת" }, { status: 500 });
}

export async function requirePrincipal(): Promise<AuthPrincipal> {
  const session = await getSessionFromCookies();
  if (!session) throw new ApiError(401, "נדרשת התחברות");
  try {
    const principal = await loadPrincipal(session);
    if (!principal) throw new ApiError(401, "המשתמש אינו פעיל");
    return principal;
  } catch (error) {
    if (!isDbUnreachable(error)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 500));
    const principal = await loadPrincipal(session);
    if (!principal) throw new ApiError(401, "המשתמש אינו פעיל");
    return principal;
  }
}

export async function requirePermission(check: AccessCheck): Promise<AuthPrincipal> {
  const principal = await requirePrincipal();
  assertAllowed(principal, check);
  return principal;
}

export async function writeAudit(opts: {
  principal: AuthPrincipal;
  action: string;
  domain: DomainCode;
  recordType?: string;
  recordId?: string;
  reason?: string;
  before?: unknown;
  after?: unknown;
}) {
  await prisma.auditEvent.create({
    data: {
      entityId: opts.principal.entityId,
      actorId: opts.principal.userId,
      action: opts.action,
      domain: opts.domain,
      recordType: opts.recordType,
      recordId: opts.recordId,
      reason: opts.reason,
      before: opts.before as object | undefined,
      after: opts.after as object | undefined,
    },
  });
}
