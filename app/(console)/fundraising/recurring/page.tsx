"use client";

import { FormEvent, useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Money } from "@/components/ui/Money";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, BusyButton, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";

type Item = {
  id: string;
  amount: string;
  collected: string;
  purpose: string | null;
  status: string;
  contact: { displayName: string };
};

export default function RecurringPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [contacts, setContacts] = useState<{ id: string; displayName: string }[]>([]);
  const save = useBusy();

  function load() {
    fetch("/api/fundraising")
      .then((r) => r.json())
      .then((d) => {
        const all = (d.items ?? []) as Item[];
        setItems(all.filter((i) => (i.purpose ?? "").includes("קבע") || i.status === "PARTIAL"));
      })
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    fetch("/api/lookups")
      .then((r) => r.json())
      .then((d) => setContacts(d.contacts ?? []));
  }, []);

  async function onCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    await save.busy(async () => {
      await apiJson(
        await fetch("/api/fundraising", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contactId: form.get("contactId"),
            amount: form.get("amount"),
            purpose: `הוראת קבע · ${form.get("purpose") || ""}`.trim(),
          }),
        }),
      );
      formEl.reset();
      load();
    }, "הוראת הקבע נוצרה");
  }

  if (loading) return <PageLoading title="הוראות קבע" variant="table" />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div>
        <PageHeader title="הוראות קבע" />
        <p className="mb-4 text-sm text-[var(--muted)]">
          חיוב חוזר מנוהל במסד כהתחייבות. זיכוי בנק יופיע רק אחרי סנכרון מפאגי — בלי CRUD על תנועת הבנק.
        </p>
        <div className="card divide-y divide-[var(--line)]">
          {items.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div>
                <div className="font-medium">{item.contact.displayName}</div>
                <div className="text-[var(--muted)]">{item.purpose}</div>
              </div>
              <div className="flex items-center gap-3">
                <Money value={item.collected} /> / <Money value={item.amount} />
                <StatusBadge status={item.status} />
                <Can action="UPDATE" domain="DONOR">
                  <BusyButton
                    pending={save.pending}
                    pendingLabel="מבטל…"
                    className="text-xs text-[var(--danger)]"
                    onClick={() =>
                      save.busy(async () => {
                        await apiJson(await fetch(`/api/fundraising/${item.id}`, { method: "DELETE" }));
                        load();
                      }, "ההוראה בוטלה")
                    }
                  >
                    ביטול
                  </BusyButton>
                </Can>
              </div>
            </div>
          ))}
          {items.length === 0 && <p className="p-6 text-[var(--muted)]">אין הוראות קבע במסד.</p>}
        </div>
      </div>
      <Can action="CREATE" domain="DONOR">
        <form className="card h-fit space-y-3 p-4" onSubmit={onCreate}>
          <h2 className="font-medium">הוראת קבע חדשה</h2>
          <select name="contactId" required className="w-full rounded-xl border p-2">
            <option value="">תורם</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName}
              </option>
            ))}
          </select>
          <input name="amount" required placeholder="סכום חודשי" className="w-full rounded-xl border p-2" />
          <input name="purpose" placeholder="פירוט" className="w-full rounded-xl border p-2" />
          <SubmitButton pending={save.pending} className="w-full">
            יצירה
          </SubmitButton>
          <ActionNotice notice={save.notice} error={save.error} />
        </form>
      </Can>
    </div>
  );
}
