"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Money } from "@/components/ui/Money";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";
import { ScreenDivisionFilter, useDivisions } from "@/components/ui/DivisionFilter";

type Payment = {
  id: string;
  number: string;
  title: string;
  status: string;
  amount: string;
  payOn: string | null;
  version: number;
  source?: string;
  payee?: { displayName: string } | null;
  submitter?: { displayName: string } | null;
  project?: { nameHe: string } | null;
  division?: { id: string; nameHe: string } | null;
};

export default function PaymentsPage() {
  const divisions = useDivisions();
  const [divisionFilter, setDivisionFilter] = useState("");
  const save = useBusy();
  const [items, setItems] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [archive, setArchive] = useState(false);
  const [lookups, setLookups] = useState<{ contacts: { id: string; displayName: string }[]; projects: { id: string; nameHe: string }[] }>({
    contacts: [],
    projects: [],
  });

  async function load(showArchive = archive) {
    const res = await fetch(showArchive ? "/api/payments?archived=1" : "/api/payments");
    const data = await res.json();
    if (!res.ok) save.setError(data.error ?? "לא ניתן לטעון בקשות");
    else setItems(data.items ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load(false);
    fetch("/api/lookups")
      .then((r) => r.json())
      .then((d) => setLookups({ contacts: d.contacts ?? [], projects: d.projects ?? [] }));
  }, []);

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    await save.busy(async () => {
      await apiJson(
        await fetch("/api/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: form.get("title"),
            amount: form.get("amount"),
            payeeId: form.get("payeeId") || undefined,
            submitterName: form.get("submitterName") || undefined,
            projectId: form.get("projectId") || undefined,
            divisionId: form.get("divisionId") || undefined,
          }),
        }),
      );
      formEl.reset();
      await load();
    }, "הבקשה נוצרה");
  }

  const visible = divisionFilter ? items.filter((p) => p.division?.id === divisionFilter) : items;

  if (loading) return <PageLoading title="בקשות תשלום" variant="table" />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div>
        <PageHeader
          title={archive ? "ארכיון בקשות תשלום" : "בקשות תשלום"}
          filters={<ScreenDivisionFilter value={divisionFilter} onChange={setDivisionFilter} divisions={divisions} />}
          actions={
            <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-xl border border-[var(--line)] px-3 py-1.5 text-xs"
              onClick={async () => {
                const link = `${window.location.origin}/submit`;
                await navigator.clipboard.writeText(link);
                save.setNotice("הקישור לספקים הועתק");
              }}
            >
              קישור לספקים
            </button>
            <button
              type="button"
              className="rounded-xl border border-[var(--line)] px-3 py-1.5 text-xs"
              onClick={() => {
                const next = !archive;
                setArchive(next);
                setLoading(true);
                load(next);
              }}
            >
              {archive ? "בקשות פעילות" : "מהארכיון"}
            </button>
            </div>
          }
        />
        <ActionNotice notice={save.notice} error={save.error} />
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-[var(--muted)]">
              <tr>
                <th className="p-3 text-right">מספר</th>
                <th className="p-3 text-right">כותרת</th>
                <th className="p-3 text-right">זכאי</th>
                <th className="p-3 text-right">סכום</th>
                <th className="p-3 text-right">מועד תשלום</th>
                <th className="p-3 text-right">מצב</th>
                <th className="p-3 text-right" />
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr key={p.id} className="border-t border-[var(--line)]">
                  <td className="p-3">
                    <Link className="underline" href={`/payments/${p.id}`}>
                      {p.number}
                    </Link>
                  </td>
                  <td className="p-3">
                    {p.title}
                    {p.source === "public" && <div className="text-xs text-[var(--muted)]">מהקישור הפתוח</div>}
                  </td>
                  <td className="p-3">{p.payee?.displayName ?? "—"}</td>
                  <td className="p-3">
                    <Money value={p.amount} />
                  </td>
                  <td className="p-3">
                    <input
                      type="date"
                      defaultValue={p.payOn ?? ""}
                      key={`${p.id}-${p.version}-${p.payOn ?? ""}`}
                      className="rounded-lg border px-2 py-1"
                      onChange={(e) => {
                        const payOn = e.target.value;
                        save.busy(async () => {
                          await apiJson(
                            await fetch(`/api/payments/${p.id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ payOn: payOn || null, version: p.version }),
                            }),
                          );
                          await load();
                        }, payOn ? "מועד התשלום נשמר" : "מועד התשלום הוסר");
                      }}
                    />
                  </td>
                  <td className="p-3">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      className="text-xs text-[var(--muted)] underline"
                      onClick={() => {
                        save.busy(async () => {
                          await apiJson(
                            await fetch(`/api/payments/${p.id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ archived: !archive, version: p.version }),
                            }),
                          );
                          await load();
                        }, archive ? "הבקשה הוחזרה לרשימה" : "הבקשה הועברה לארכיון");
                      }}
                    >
                      {archive ? "החזרה" : "לארכיון"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length === 0 && (
            <p className="p-6 text-[var(--muted)]">
              אין בקשות בתצוגה זו. בחרו «כל האגפים» כדי לראות את כולן.
            </p>
          )}
        </div>
      </div>
      <Can action="CREATE" domain="PAYMENT_REQUEST">
        <form className="card h-fit space-y-3 p-4" onSubmit={onCreate}>
          <h2 className="font-medium">בקשה חדשה</h2>
          <input name="title" required placeholder="כותרת" className="w-full rounded-xl border p-2" />
          <input name="amount" required inputMode="decimal" placeholder="סכום, למשל 4200" className="w-full rounded-xl border p-2" />
          <input name="submitterName" placeholder="מבקש" className="w-full rounded-xl border p-2" />
          <select name="payeeId" className="w-full rounded-xl border p-2">
            <option value="">זכאי (אופציונלי)</option>
            {lookups.contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName}
              </option>
            ))}
          </select>
          <select name="projectId" className="w-full rounded-xl border p-2">
            <option value="">פרויקט (אופציונלי)</option>
            {lookups.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nameHe}
              </option>
            ))}
          </select>
          <select name="divisionId" className="w-full rounded-xl border p-2" defaultValue={divisionFilter}>
            <option value="">אגף (אופציונלי)</option>
            {divisions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nameHe}
              </option>
            ))}
          </select>
          <SubmitButton pending={save.pending} className="w-full">
            יצירת בקשה
          </SubmitButton>
          <ActionNotice notice={save.notice} error={save.error} />
        </form>
      </Can>
    </div>
  );
}
