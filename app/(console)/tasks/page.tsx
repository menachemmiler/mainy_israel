"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Money } from "@/components/ui/Money";
import { formatDateHe } from "@/lib/dates";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";
import { ScreenDivisionFilter } from "@/components/ui/DivisionFilter";

const TABS = [
  ["open", "לטיפול"],
  ["done", "טופלו"],
];

type Task = {
  id: string;
  type: string;
  title: string;
  status: string;
  amount: string | null;
  currency: string;
  dueAt: string | null;
  contact?: { displayName: string } | null;
  assignee?: { nameHe: string } | null;
  division?: { id: string; nameHe: string } | null;
};

export default function TasksPage() {
  const [tab, setTab] = useState("open");
  const [divisionFilter, setDivisionFilter] = useState("");
  const [items, setItems] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const save = useBusy();

  useEffect(() => {
    setLoading(true);
    fetch(`/api/tasks?tab=${tab}`)
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .finally(() => setLoading(false));
  }, [tab]);

  return (
    <div>
      <PageHeader
        title="תיבת משימות"
        filters={
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex gap-2">
              {TABS.map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setTab(id)}
                  className={`rounded-full px-3 py-1 text-sm ${tab === id ? "bg-[var(--brand)] text-white" : "bg-white"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <ScreenDivisionFilter value={divisionFilter} onChange={setDivisionFilter} />
          </div>
        }
      />
      {loading ? (
        <PageLoading variant="table" />
      ) : (
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-[var(--muted)]">
            <tr>
              <th className="p-3 text-right">סוג</th>
              <th className="p-3 text-right">משימה</th>
              <th className="p-3 text-right">תורם / ספק</th>
              <th className="p-3 text-right">סכום</th>
              <th className="p-3 text-right">אחראי</th>
              <th className="p-3 text-right">יעד</th>
              <th className="p-3 text-right">מצב</th>
            </tr>
          </thead>
          <tbody>
            {(divisionFilter ? items.filter((t) => t.division?.id === divisionFilter) : items).map((t) => (
              <tr key={t.id} className="border-t border-[var(--line)]">
                <td className="p-3">{t.type}</td>
                <td className="p-3">
                  <Link className="underline" href={`/tasks/${t.id}`}>
                    {t.title}
                  </Link>
                </td>
                <td className="p-3">{t.contact?.displayName ?? "—"}</td>
                <td className="p-3">
                  <Money value={t.amount} currency={t.currency} />
                </td>
                <td className="p-3">{t.assignee?.nameHe ?? "ללא אחראי"}</td>
                <td className="p-3">{formatDateHe(t.dueAt)}</td>
                <td className="p-3">
                  <StatusBadge status={t.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {items.length === 0 && <p className="p-6 text-[var(--muted)]">אין משימות בתור זה. צרו משימה ידנית או ייבאו לידים.</p>}
      </div>
      )}
      <Can action="CREATE" domain="TASK">
        <form
          className="card mt-4 grid gap-3 p-4 md:grid-cols-4"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const formEl = e.currentTarget;
            const form = new FormData(formEl);
            save.busy(async () => {
              await apiJson(
                await fetch("/api/tasks", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    type: form.get("type"),
                    title: form.get("title"),
                    description: form.get("description") || undefined,
                    amount: form.get("amount") ? Number(form.get("amount")) : undefined,
                  }),
                }),
              );
              formEl.reset();
              setTab("open");
              const d = await (await fetch("/api/tasks?tab=open")).json();
              setItems(d.items ?? []);
            }, "המשימה נוצרה");
          }}
        >
          <h2 className="font-medium md:col-span-4">משימה חדשה</h2>
          <div className="md:col-span-4">
            <ActionNotice notice={save.notice} error={save.error} />
          </div>
          <select name="type" className="rounded-xl border p-2" defaultValue="GENERAL">
            <option value="GENERAL">כללית</option>
            <option value="COMPLETION">השלמה</option>
            <option value="LEAD">ליד</option>
            <option value="COLLECTION_REFUSAL">סירוב גבייה</option>
            <option value="EXCEPTION">חריג</option>
          </select>
          <input name="title" required placeholder="כותרת" className="rounded-xl border p-2" />
          <input name="amount" placeholder="סכום" className="rounded-xl border p-2" />
          <SubmitButton pending={save.pending}>יצירה</SubmitButton>
        </form>
      </Can>
    </div>
  );
}
