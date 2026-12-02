/** Ami / FIBI: after OTP, «סיום» opens a URL with code={access_code}&state=null. */

export function parseBankAccessCodeInput(raw: string): { code: string; redirectUri?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { code: "" };

  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const url = new URL(trimmed);
      const code = url.searchParams.get("code") ?? url.searchParams.get("access_code") ?? "";
      return { code, redirectUri: `${url.origin}${url.pathname}` };
    }
  } catch {
    /* not a URL */
  }

  const fromQuery = trimmed.match(/(?:^|[?&])(?:code|access_code)=([^&\s]+)/i);
  if (fromQuery?.[1]) {
    return { code: decodeURIComponent(fromQuery[1]) };
  }
  return { code: trimmed };
}
