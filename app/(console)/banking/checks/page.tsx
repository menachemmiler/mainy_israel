"use client";

import { FormEvent, useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Money } from "@/components/ui/Money";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PageLoading } from "@/components/ui/PageLoading";
import { formatDateHe } from "@/lib/dates";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, BusyButton, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";

type Check = {
  id: string;
  number: string;
  payeeName: string;
  amount: string;
  status: string;
  valueDate: string;
  bankAccount: { labelHe: string };
};

export default function ChecksPage() {
  const [items, setItems] = useState<Check[]>([]);
  const [accounts, setAccounts] = useState<{ id: string; labelHe: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const save = useBusy();

  function load() {
    Promise.all([fetch("/api/banking/checks"), fetch("/api/banking/accounts")])
      .then(async ([c, a]) => {
        setItems((await c.json()).items ?? []);
        setAccounts((await a.json()).items ?? []);
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    await save.busy(async () => {
      await apiJson(
        await fetch("/api/banking/checks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bankAccountId: form.get("bankAccountId"),
            number: form.get("number"),
            payeeName: form.get("payeeName"),
            amount: form.get("amount"),
            valueDate: form.get("valueDate"),
          }),
        }),
      );
      formEl.reset();
      load();
    }, "הצ׳ק נרשם");
  }

  if (loading) return <PageLoading title="פנקס צ׳קים" variant="table" />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div>
        <PageHeader title="פנקס צ׳קים" />
        <p className="mb-3 text-sm text-[var(--muted)]">
          הפנקס הוא ניהול שוטף של הארגון במסד. פירעון בפועל יאומת מול תנועת בנק אחרי חיבור — בלי CRUD על התנועה.
        </p>
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-[var(--muted)]">
              <tr>
                <th className="p-3 text-right">מספר</th>
                <th className="p-3 text-right">מוטב</th>
                <th className="p-3 text-right">חשבון</th>
                <th className="p-3 text-right">ערך</th>
                <th className="p-3 text-right">סכום</th>
                <th className="p-3 text-right">מצב</th>
                <th className="p-3 text-right"></th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id} className="border-t border-[var(--line)]">
                  <td className="p-3">{c.number}</td>
                  <td className="p-3">{c.payeeName}</td>
                  <td className="p-3">{c.bankAccount.labelHe}</td>
                  <td className="p-3">{formatDateHe(c.valueDate)}</td>
                  <td className="p-3">
                    <Money value={c.amount} />
                  </td>
                  <td className="p-3">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="p-3">
                    <Can action="UPDATE" domain="BANK">
                      {c.status !== "CANCELLED" && (
                        <BusyButton
                          pending={save.pending}
                          pendingLabel="מבטל…"
                          className="text-xs text-[var(--danger)]"
                          onClick={() =>
                            save.busy(async () => {
                              await apiJson(await fetch(`/api/banking/checks/${c.id}`, { method: "DELETE" }));
                              load();
                            }, "הצ׳ק בוטל")
                          }
                        >
                          ביטול
                        </BusyButton>
                      )}
                    </Can>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <Can action="CREATE" domain="BANK">
        <form className="card h-fit space-y-3 p-4" onSubmit={onCreate}>
          <h2 className="font-medium">צ׳ק חדש</h2>
          <select name="bankAccountId" required className="w-full rounded-xl border p-2">
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.labelHe}
              </option>
            ))}
          </select>
          <input name="number" required placeholder="מספר צ׳ק" className="w-full rounded-xl border p-2" />
          <input name="payeeName" required placeholder="מוטב" className="w-full rounded-xl border p-2" />
          <input name="amount" required placeholder="סכום" className="w-full rounded-xl border p-2" />
          <input name="valueDate" type="date" required className="w-full rounded-xl border p-2" />
          <SubmitButton pending={save.pending} className="w-full">
            רישום צ׳ק
          </SubmitButton>
          <ActionNotice notice={save.notice} error={save.error} />
        </form>
      </Can>
    </div>
  );
}
