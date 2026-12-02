import { prisma } from "@/lib/db";
import { ApiError, errorResponse, json, requirePermission, writeAudit } from "@/lib/api/http";
import { createFibiClient, exchangeAuthorizationCode, FibiApiError, storeTokenSet } from "@/services/fibi";
import { parseBankAccessCodeInput } from "@/services/fibi/auth/access-code";
import { z } from "zod";

const schema = z.object({
  bankAccountId: z.string().min(1),
  input: z.string().min(4),
});

/** Ami: paste the URL after «סיום» (code=access_code) or the code itself. */
export async function POST(request: Request) {
  try {
    const principal = await requirePermission({ action: "MANAGE_CONNECTION", domain: "INTEGRATION" });
    const body = schema.parse(await request.json());
    const parsed = parseBankAccessCodeInput(body.input);
    if (!parsed.code) throw new ApiError(400, "לא נמצא access_code. הדביקו את כתובת החלון אחרי «סיום», או את הקוד עצמו.");

    const account = await prisma.bankAccount.findUnique({ where: { id: body.bankAccountId } });
    if (!account) throw new ApiError(404, "חשבון לא נמצא");

    const { config } = await createFibiClient();
    const tokens = await exchangeAuthorizationCode(config, parsed.code, parsed.redirectUri ?? config.redirectUri);
    await storeTokenSet({
      config,
      bankAccountId: account.id,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      accessExpiresAt: tokens.accessExpiresAt,
      refreshExpiresAt: tokens.refreshExpiresAt,
      tokenType: tokens.tokenType,
    });
    await prisma.integrationConnection.updateMany({
      where: { bankAccountId: account.id },
      data: { accessExists: true, status: "CONNECTED" },
    });
    await writeAudit({
      principal,
      action: "IMPORT_ACCESS_CODE",
      domain: "INTEGRATION",
      recordType: "OAuthToken",
      recordId: account.id,
    });
    return json({ ok: true, refreshExpiresAt: tokens.refreshExpiresAt });
  } catch (error) {
    if (error instanceof FibiApiError) {
      return json({ error: error.message }, error.body.status >= 400 ? error.body.status : 502);
    }
    return errorResponse(error);
  }
}
