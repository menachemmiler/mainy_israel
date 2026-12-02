"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Money } from "@/components/ui/Money";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";

type Payment = { id: string; number: string; title: string; amount: string; status: string };

export default function PayrollPage() {
  const [items, setItems] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const save = useBusy();

  function load() {
    fetch("/api/payments")
      .then((r) => r.json())
      .then((d) => setItems((d.items ?? []).filter((p: Payment) => p.title.includes("שכר"))))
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
        await fetch("/api/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: `שכר · ${form.get("title")}`,
            amount: form.get("amount"),
          }),
        }),
      );
      formEl.reset();
      load();
    }, "שורת השכר נוצרה");
  }

  if (loading) return <PageLoading title="שכר וקבועים" variant="table" />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
      <div>
        <PageHeader title="שכר וקבועים" />
        <p className="mb-3 text-sm text-[var(--muted)]">מחזור שכר מנוהל כבקשות תשלום במסד, בהרשאת שכר/גזבר בלבד.</p>
        <div className="card divide-y divide-[var(--line)]">
          {items.map((p) => (
            <Link key={p.id} href={`/payments/${p.id}`} className="flex items-center justify-between p-4">
              <span>
                {p.number} · {p.title}
              </span>
              <Money value={p.amount} />
            </Link>
          ))}
          {items.length === 0 && <p className="p-6 text-[var(--muted)]">אין מחזור שכר במסד.</p>}
        </div>
      </div>
      <Can action="CREATE" domain="PAYMENT_REQUEST">
        <form className="card h-fit space-y-3 p-4" onSubmit={onCreate}>
          <h2 className="font-medium">שורה חדשה</h2>
          <input name="title" required placeholder="תיאור מחזור" className="w-full rounded-xl border p-2" />
          <input name="amount" required placeholder="סכום" className="w-full rounded-xl border p-2" />
          <SubmitButton pending={save.pending} className="w-full">
            יצירה
          </SubmitButton>
          <ActionNotice notice={save.notice} error={save.error} />
        </form>
      </Can>
    </div>
  );
}
