"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Money } from "@/components/ui/Money";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";

type Task = { id: string; title: string; amount: string | null; currency: string };

export default function TravelPage() {
  const [items, setItems] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const save = useBusy();

  function load() {
    fetch("/api/tasks?tab=open")
      .then((r) => r.json())
      .then((d) =>
        setItems((d.items ?? []).filter((t: Task) => t.title.includes("נסיעות") || t.title.includes("הסעות"))),
      )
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
        await fetch("/api/tasks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "COMPLETION",
            title: `נסיעות · ${form.get("title")}`,
            amount: form.get("amount") ? Number(form.get("amount")) : undefined,
          }),
        }),
      );
      formEl.reset();
      load();
    }, "הנסיעה נרשמה");
  }

  if (loading) return <PageLoading title="נסיעות" variant="table" />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
      <div>
        <PageHeader title="נסיעות" />
        <div className="card divide-y divide-[var(--line)]">
          {items.map((t) => (
            <Link key={t.id} href={`/tasks/${t.id}`} className="flex items-center justify-between p-4">
              <span>{t.title}</span>
              <Money value={t.amount} currency={t.currency} />
            </Link>
          ))}
          {items.length === 0 && <p className="p-6 text-[var(--muted)]">אין נסיעות פתוחות במסד.</p>}
        </div>
      </div>
      <Can action="CREATE" domain="TASK">
        <form className="card h-fit space-y-3 p-4" onSubmit={onCreate}>
          <h2 className="font-medium">נסיעה חדשה</h2>
          <input name="title" required placeholder="תיאור" className="w-full rounded-xl border p-2" />
          <input name="amount" placeholder="סכום" className="w-full rounded-xl border p-2" />
          <SubmitButton pending={save.pending} className="w-full">
            יצירה
          </SubmitButton>
          <ActionNotice notice={save.notice} error={save.error} />
        </form>
      </Can>
    </div>
  );
}
