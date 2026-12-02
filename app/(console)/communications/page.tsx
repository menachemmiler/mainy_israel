"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";

type Task = { id: string; title: string; description: string | null; type: string };

export default function CommunicationsPage() {
  const [items, setItems] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const save = useBusy();

  function load() {
    fetch("/api/tasks?tab=open")
      .then((r) => r.json())
      .then((d) => setItems((d.items ?? []).filter((t: Task) => t.type === "LEAD" || t.type === "GENERAL")))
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
            type: "LEAD",
            title: form.get("title"),
            description: `מקור: ${form.get("channel")} · ${form.get("description")}`,
          }),
        }),
      );
      formEl.reset();
      load();
    }, "הקליטה נשמרה כמשימה");
  }

  if (loading) return <PageLoading title="תקשורת" variant="table" />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div>
        <PageHeader title="מרכז תקשורת" />
        <p className="mb-3 text-sm text-[var(--muted)]">קליטה מוואטסאפ/מייל הופכת למשימה במסד. אין כסף בלי שיוך.</p>
        <div className="card divide-y divide-[var(--line)]">
          {items.map((t) => (
            <Link key={t.id} href={`/tasks/${t.id}`} className="block p-4">
              <div className="font-medium">{t.title}</div>
              <div className="text-sm text-[var(--muted)]">{t.description}</div>
            </Link>
          ))}
          {items.length === 0 && <p className="p-6 text-[var(--muted)]">אין קליטות פתוחות.</p>}
        </div>
      </div>
      <Can action="CREATE" domain="TASK">
        <form className="card h-fit space-y-3 p-4" onSubmit={onCreate}>
          <h2 className="font-medium">קליטה חדשה</h2>
          <select name="channel" className="w-full rounded-xl border p-2">
            <option>וואטסאפ</option>
            <option>מייל</option>
            <option>גיליון</option>
          </select>
          <input name="title" required placeholder="נושא" className="w-full rounded-xl border p-2" />
          <textarea name="description" placeholder="תוכן" className="min-h-20 w-full rounded-xl border p-2" />
          <SubmitButton pending={save.pending} className="w-full">
            יצירת משימה
          </SubmitButton>
          <ActionNotice notice={save.notice} error={save.error} />
        </form>
      </Can>
    </div>
  );
}
