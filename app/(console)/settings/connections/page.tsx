"use client";

import { FormEvent, useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";

type Connection = {
  id: string;
  provider: string;
  labelHe: string;
  status: string;
  accessExists: boolean;
  dataRead: boolean;
  writeAllowed: boolean;
  capabilityVerified: boolean;
  bankAccount?: { id: string; labelHe: string } | null;
};

function ConnectionsInner() {
  const search = useSearchParams();
  const [items, setItems] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [accountId, setAccountId] = useState("");
  const [notice, setNotice] = useState(
    search.get("oauth") === "ok" ? "Refresh Token נשמר מוצפן. Access Token תקף ל־30 דקות, Refresh ל־90 יום." : "",
  );
  const [error, setError] = useState(search.get("oauth") === "error" ? search.get("message") ?? "החיבור נכשל" : "");
  const save = useBusy();
  const importCode = useBusy();

  useEffect(() => {
    fetch("/api/integrations")
      .then((r) => r.json())
      .then((d) => {
        const rows = d.items ?? [];
        setItems(rows);
        const first = rows.find((c: Connection) => c.bankAccount?.id)?.bankAccount?.id;
        if (first) setAccountId(first);
      })
      .finally(() => setLoading(false));
  }, []);

  async function onPaste(e: FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    await save.busy(async () => {
      await apiJson(
        await fetch("/api/fibi/oauth/import-refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bankAccountId: accountId, refreshToken: token }),
        }),
      );
      setToken("");
      const again = await fetch("/api/integrations");
      setItems((await again.json()).items ?? []);
    }, "Refresh Token נשמר מוצפן מתוך הפורטל.");
  }

  if (loading) {
    return <PageLoading title="חיבורי בנק" variant="cards" />;
  }

  return (
    <div className="space-y-5">
      <PageHeader title="חיבורי בנק" />
      <p className="text-sm text-[var(--muted)]">
        הגדרת החיבור לפאגי — לא ניהול שוטף. סיסמת הבנק לא נשמרת אצלנו. Access Token תקף 30 דקות; Refresh Token 90 יום.
        הנפקת access_code — בערך פעם בשנה.
      </p>

      {notice && <div className="rounded-xl bg-[#e8f6ee] p-3 text-sm">{notice}</div>}
      {error && <div className="rounded-xl bg-[#fde8e8] p-3 text-sm text-[var(--danger)]">{error}</div>}

      <div className="grid gap-4">
        {items.map((c) => (
          <div key={c.id} className="card p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-medium">{c.labelHe}</div>
                <div className="text-sm text-[var(--muted)]">
                  {c.provider} · {c.bankAccount?.labelHe}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={c.status} />
                <Can action="MANAGE_CONNECTION" domain="INTEGRATION">
                  {c.bankAccount?.id && (
                    <a
                      href={`/api/fibi/oauth/start?bankAccountId=${c.bankAccount.id}`}
                      className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm"
                    >
                      OAuth עם Redirect (רק אם עודכן בקטלוג)
                    </a>
                  )}
                </Can>
              </div>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
              <Flag on={c.accessExists} label="גישה קיימת" />
              <Flag on={c.dataRead} label="נקראו נתונים" />
              <Flag on={c.writeAllowed} label="מותרת כתיבה" />
              <Flag on={c.capabilityVerified} label="יכולת אומתה" />
            </div>
          </div>
        ))}
      </div>

      <Can action="MANAGE_CONNECTION" domain="INTEGRATION">
        <form
          className="card space-y-3 p-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            setNotice("");
            await importCode.busy(async () => {
              await apiJson(
                await fetch("/api/fibi/oauth/import-code", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ bankAccountId: accountId, input: accessCode }),
                }),
              );
              setAccessCode("");
              const again = await fetch("/api/integrations");
              setItems((await again.json()).items ?? []);
            }, "access_code הוחלף בטוקנים. Refresh Token נשמר מוצפן ל־90 יום.");
          }}
        >
          <h2 className="font-medium">הדבקת access_code אחרי «סיום» בפורטל</h2>
          <ol className="list-decimal space-y-1 pr-5 text-sm text-[var(--muted)]">
            <li>OTP בפורטל פאגי → «ניהול שירותי API»</li>
            <li>כפתור כחול «סיום» למעלה</li>
            <li>בכתובת החלון: <code className="text-[var(--ink)]">code=…&amp;state=null</code></li>
            <li>הדביקו כאן את כל הכתובת, או רק את ה־access_code. אנחנו מחליפים אותו בטוקן מול הבנק.</li>
          </ol>
          <select
            className="w-full rounded-xl border border-[var(--line)] p-2"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {items
              .filter((c) => c.bankAccount?.id)
              .map((c) => (
                <option key={c.bankAccount!.id} value={c.bankAccount!.id}>
                  {c.bankAccount!.labelHe}
                </option>
              ))}
          </select>
          <textarea
            className="min-h-24 w-full rounded-xl border border-[var(--line)] p-2"
            value={accessCode}
            onChange={(e) => setAccessCode(e.target.value)}
            placeholder="https://…?code=…&state=null   או   access_code"
            required
          />
          <SubmitButton pending={importCode.pending}>החלף access_code בטוקן</SubmitButton>
          <ActionNotice notice={importCode.notice} error={importCode.error} />
        </form>

        <form className="card space-y-3 p-4" onSubmit={onPaste}>
          <h2 className="font-medium">הדבקת Refresh Token (אם כבר יש)</h2>
          <p className="text-sm text-[var(--muted)]">
            רק אם קיבלתם Refresh Token מוכן. הדרך הרגילה היא access_code למעלה.
          </p>
          <select
            className="w-full rounded-xl border border-[var(--line)] p-2"
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
          >
            {items
              .filter((c) => c.bankAccount?.id)
              .map((c) => (
                <option key={c.bankAccount!.id} value={c.bankAccount!.id}>
                  {c.bankAccount!.labelHe}
                </option>
              ))}
          </select>
          <textarea
            className="min-h-24 w-full rounded-xl border border-[var(--line)] p-2"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Refresh Token"
            required
          />
          <SubmitButton pending={save.pending}>שמור טוקן</SubmitButton>
          <ActionNotice notice={save.notice} error={save.error} />
        </form>
      </Can>
    </div>
  );
}

function Flag({ on, label }: { on: boolean; label: string }) {
  return (
    <div className={on ? "status-ok rounded-xl px-2 py-1" : "status-muted rounded-xl px-2 py-1"}>
      {label}: {on ? "כן" : "לא"}
    </div>
  );
}

export default function ConnectionsPage() {
  return (
    <Suspense fallback={<PageLoading title="חיבורי בנק" variant="cards" />}>
      <ConnectionsInner />
    </Suspense>
  );
}
