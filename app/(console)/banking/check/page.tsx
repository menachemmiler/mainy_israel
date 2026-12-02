"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { PageLoading } from "@/components/ui/PageLoading";
import { Money } from "@/components/ui/Money";
import { formatDateTimeHe } from "@/lib/dates";

type CheckStatus = "found" | "empty" | "blocked" | "failed";

type Check = {
  key: string;
  label: string;
  status: CheckStatus;
  detail: string;
};

type Movement = {
  valueDate: string | null;
  amount: string | null;
  currency: string;
  description: string | null;
  actionCode: string | null;
};

type Report = {
  range: { fromDate: string; toDate: string };
  checks: Check[];
  movements: Movement[];
  response: unknown;
  error: string | null;
};

type Account = { id: string; labelHe: string; currency: string };

const STATUS_LABEL: Record<CheckStatus, string> = {
  found: "יש נתון",
  empty: "נבדק, אין ערך",
  blocked: "חסום בכוונה",
  failed: "הבדיקה נעצרה",
};

export default function BankCheckPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  async function run(id: string) {
    setRunning(true);
    setError("");
    try {
      const res = await fetch(`/api/banking/probe?bankAccountId=${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "הבדיקה נכשלה");
      setReport(data);
    } catch (err) {
      setReport(null);
      setError(err instanceof Error ? err.message : "הבדיקה נכשלה");
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    fetch("/api/banking/accounts")
      .then((r) => r.json())
      .then(async (data) => {
        const items = (data.items ?? []) as Account[];
        setAccounts(items);
        const first = items.find((item) => item.currency === "ILS") ?? items[0];
        if (!first) return;
        setAccountId(first.id);
        await run(first.id);
      })
      .catch(() => setError("לא נטענו חשבונות"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader
        title="נתונים מהבנק בדיקה"
        actions={
          <button
            type="button"
            className="rounded-xl bg-[var(--brand)] px-3 py-2 text-sm text-white disabled:opacity-60"
            disabled={!accountId || running}
            onClick={() => run(accountId)}
          >
            {running ? "בודק…" : "בדיקה מול הבנק"}
          </button>
        }
      />
      {accounts.length > 1 && (
        <label className="mb-4 block text-sm">
          חשבון
          <select
            className="mt-1 block rounded-xl border border-[var(--line)] bg-white px-3 py-2"
            value={accountId}
            onChange={(event) => {
              setAccountId(event.target.value);
              void run(event.target.value);
            }}
          >
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.labelHe}
              </option>
            ))}
          </select>
        </label>
      )}
      {loading || (running && !report) ? (
        <PageLoading variant="cards" />
      ) : error ? (
        <p className="text-sm text-[var(--muted)]">{error}</p>
      ) : report ? (
        <div className="space-y-4">
          <p className="text-sm text-[var(--muted)]">
            טווח שנשלח לבנק: {report.range.fromDate} עד {report.range.toDate}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {report.checks.map((check) => (
              <div key={check.key} className="card p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-medium">{check.label}</div>
                  <span className="text-xs text-[var(--muted)]">{STATUS_LABEL[check.status]}</span>
                </div>
                <p className="mt-2 text-sm">
                  {check.key === "opening" || check.key === "closing" ? (
                    check.status === "found" ? (
                      <Money value={check.detail} />
                    ) : (
                      check.detail
                    )
                  ) : check.key === "token" ? (
                    <TokenDetail detail={check.detail} />
                  ) : (
                    check.detail
                  )}
                </p>
              </div>
            ))}
          </div>
          {report.movements.length > 0 && (
            <div className="card overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[var(--muted)]">
                    <th className="p-3 text-right">תאריך</th>
                    <th className="p-3 text-right">קוד</th>
                    <th className="p-3 text-right">תיאור</th>
                    <th className="p-3 text-right">סכום</th>
                  </tr>
                </thead>
                <tbody>
                  {report.movements.map((movement, index) => (
                    <tr key={`${movement.valueDate}-${index}`} className="border-t border-[var(--line)]">
                      <td className="p-3">{movement.valueDate ?? "—"}</td>
                      <td className="p-3">{movement.actionCode ?? "—"}</td>
                      <td className="p-3">{movement.description ?? "—"}</td>
                      <td className="p-3">
                        <Money value={movement.amount} currency={movement.currency} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="card p-4">
            <div className="font-medium">שדות שהבנק החזיר</div>
            <pre className="mt-3 overflow-x-auto text-xs" dir="ltr">
              {report.response == null ? "אין גוף תשובה" : JSON.stringify(report.response, null, 2)}
            </pre>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function TokenDetail({ detail }: { detail: string }) {
  const match = detail.match(/גישה עד (.+) · רענון עד (.+) · (.+)/);
  if (!match) return detail;
  return `גישה עד ${formatDateTimeHe(match[1])} · רענון עד ${formatDateTimeHe(match[2])} · ${match[3]}`;
}
