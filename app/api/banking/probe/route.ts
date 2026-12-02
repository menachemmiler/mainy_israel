import { prisma } from "@/lib/db";
import { ApiError, errorResponse, json, requirePermission } from "@/lib/api/http";
import { todayIl, toIsoDate } from "@/lib/dates";
import { FibiApiError } from "@/services/fibi/client";
import { MissingBankTokenError, syncAccountTransactions } from "@/services/fibi";

function defaultRange() {
  const end = todayIl();
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 31);
  return { fromDate: toIsoDate(start), toDate: toIsoDate(end) };
}

function bankErrorText(error: unknown) {
  const message = error instanceof Error ? error.message : "שגיאת שרת";
  if (/Unsupported state|unable to authenticate data/i.test(message)) {
    return "הטוקן שמור במסד, אבל המפתח בסביבה הזו לא פותח אותו. הבדיקה רצה מהאתר שבו הטוקן נשמר.";
  }
  if (error instanceof MissingBankTokenError || error instanceof FibiApiError) return message;
  if (/^(Missing secret: |TOKEN_ENCRYPTION_KEY )/.test(message)) return message;
  return message;
}

export async function GET(request: Request) {
  try {
    const principal = await requirePermission({ action: "READ", domain: "BANK" });
    const url = new URL(request.url);
    const bankAccountId = url.searchParams.get("bankAccountId");
    if (!bankAccountId) throw new ApiError(400, "חסר חשבון");
    const account = await prisma.bankAccount.findFirst({
      where: { id: bankAccountId, entityId: principal.entityId },
      include: { connection: true },
    });
    if (!account) throw new ApiError(404, "חשבון לא נמצא");

    const fallback = defaultRange();
    const range = {
      fromDate: url.searchParams.get("fromDate") || fallback.fromDate,
      toDate: url.searchParams.get("toDate") || fallback.toDate,
    };
    const token = await prisma.oAuthToken.findFirst({
      where: { bankAccountId: account.id, provider: "FIBI" },
      orderBy: { updatedAt: "desc" },
      select: { accessExpiresAt: true, refreshExpiresAt: true, environment: true },
    });

    const accountCheck = {
      key: "account",
      label: "חשבון שמור",
      status: "found" as const,
      detail: `${account.labelHe} · ${account.bankNameHe} · סניף ${account.branch} · ${account.account} · סוג ${account.accountType ?? "—"} · ${account.currency}`,
    };
    const tokenCheck = token
      ? {
          key: "token",
          label: "טוקן שמור",
          status: "found" as const,
          detail: `גישה עד ${token.accessExpiresAt.toISOString()} · רענון עד ${token.refreshExpiresAt.toISOString()} · ${token.environment}`,
        }
      : {
          key: "token",
          label: "טוקן שמור",
          status: "empty" as const,
          detail: "אין טוקן שמור לחשבון הזה",
        };

    try {
      const result = await syncAccountTransactions({
        bankAccountId: account.id,
        fromDate: range.fromDate,
        toDate: range.toDate,
        currencyIso: account.currency === "USD" ? "USD" : account.currency === "ILS" ? "ILS" : undefined,
      });
      return json({
        accountId: account.id,
        range,
        checks: [
          accountCheck,
          tokenCheck,
          { key: "call", label: "קריאה לבנק", status: "found", detail: "הבנק ענה" },
          {
            key: "opening",
            label: "יתרת פתיחה",
            status: result.openingBalance != null ? "found" : "empty",
            detail: result.openingBalance ?? "השדה לא הגיע בתשובה",
          },
          {
            key: "closing",
            label: "יתרת סגירה",
            status: result.closingBalance != null ? "found" : "empty",
            detail: result.closingBalance ?? "השדה לא הגיע בתשובה",
          },
          {
            key: "movements",
            label: "תנועות",
            status: result.count > 0 ? "found" : "empty",
            detail:
              result.count > 0
                ? `${result.count} תנועות בתשובה · ${result.inserted} חדשות נשמרו`
                : "הבנק ענה בלי רשימת תנועות",
          },
          {
            key: "write",
            label: "כתיבה לבנק",
            status: "blocked",
            detail: result.writeMode === "live" ? "מצב שידור חי" : "חסומה · מצב מדומה",
          },
        ],
        movements: result.movements,
        response: result.response,
        error: null,
      });
    } catch (error) {
      const detail = bankErrorText(error);
      const bankBody =
        error instanceof FibiApiError && error.body.details && typeof error.body.details === "object"
          ? error.body.details
          : null;
      return json({
        accountId: account.id,
        range,
        checks: [
          accountCheck,
          tokenCheck,
          { key: "call", label: "קריאה לבנק", status: "failed", detail },
        ],
        movements: [],
        response: bankBody,
        error: detail,
      });
    }
  } catch (error) {
    return errorResponse(error);
  }
}
