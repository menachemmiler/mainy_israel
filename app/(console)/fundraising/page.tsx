"use client";

import { FormEvent, useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Money } from "@/components/ui/Money";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, BusyButton, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";
import { ScreenDivisionFilter } from "@/components/ui/DivisionFilter";

type Item = {
  id: string;
  amount: string;
  collected: string;
  purpose: string | null;
  status: string;
  contact: { displayName: string };
  allocations: { divisionId: string; division?: { nameHe: string } }[];
};

export default function FundraisingPage() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [contacts, setContacts] = useState<{ id: string; displayName: string }[]>([]);
  const [divisions, setDivisions] = useState<{ id: string; nameHe: string }[]>([]);
  const [divisionFilter, setDivisionFilter] = useState("");
  const save = useBusy();

  function load() {
    fetch("/api/fundraising")
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
    fetch("/api/lookups")
      .then((r) => r.json())
      .then((d) => {
        setContacts(d.contacts ?? []);
        setDivisions(d.divisions ?? []);
      });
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
            purpose: form.get("purpose"),
            divisionId: form.get("divisionId") || undefined,
          }),
        }),
      );
      formEl.reset();
      load();
    }, "ההתחייבות נוצרה");
  }

  const visible = divisionFilter
    ? items.filter((item) => item.allocations?.some((a) => a.divisionId === divisionFilter))
    : items;

  if (loading) return <PageLoading title="תורמים והתחייבויות" variant="table" />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div>
        <PageHeader
          title="תורמים והתחייבויות"
          filters={<ScreenDivisionFilter value={divisionFilter} onChange={setDivisionFilter} divisions={divisions} />}
        />
        <div className="card divide-y divide-[var(--line)]">
          {visible.map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
              <div>
                <div className="font-medium">{item.contact.displayName}</div>
                <div className="text-[var(--muted)]">{item.purpose}</div>
              </div>
              <div className="flex items-center gap-3">
                <span>
                  <Money value={item.collected} /> / <Money value={item.amount} />
                </span>
                <StatusBadge status={item.status} />
                <Can action="UPDATE" domain="DONOR">
                  <BusyButton
                    pending={save.pending}
                    className="text-xs text-[var(--brand)]"
                    onClick={() => {
                      const amount = window.prompt("סכום מעודכן", item.amount);
                      if (!amount) return;
                      const purpose = window.prompt("ייעוד", item.purpose ?? "") ?? item.purpose;
                      save.busy(async () => {
                        await apiJson(
                          await fetch(`/api/fundraising/${item.id}`, {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ amount, purpose }),
                          }),
                        );
                        load();
                      }, "ההתחייבות עודכנה");
                    }}
                  >
                    עריכה
                  </BusyButton>
                  <BusyButton
                    pending={save.pending}
                    pendingLabel="מבטל…"
                    className="text-xs text-[var(--danger)]"
                    onClick={() =>
                      save.busy(async () => {
                        await apiJson(await fetch(`/api/fundraising/${item.id}`, { method: "DELETE" }));
                        load();
                      }, "ההתחייבות בוטלה")
                    }
                  >
                    ביטול
                  </BusyButton>
                </Can>
              </div>
            </div>
          ))}
          {visible.length === 0 && <p className="p-6 text-[var(--muted)]">אין התחייבויות בתצוגה זו.</p>}
        </div>
      </div>
      <Can action="CREATE" domain="DONOR">
        <form className="card h-fit space-y-3 p-4" onSubmit={onCreate}>
          <h2 className="font-medium">התחייבות חדשה</h2>
          <select name="contactId" required className="w-full rounded-xl border p-2">
            <option value="">תורם</option>
            {contacts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.displayName}
              </option>
            ))}
          </select>
          <input name="amount" required placeholder="סכום" className="w-full rounded-xl border p-2" />
          <input name="purpose" placeholder="ייעוד" className="w-full rounded-xl border p-2" />
          <select name="divisionId" className="w-full rounded-xl border p-2">
            <option value="">אגף</option>
            {divisions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nameHe}
              </option>
            ))}
          </select>
          <SubmitButton pending={save.pending} className="w-full">
            יצירה
          </SubmitButton>
          <ActionNotice notice={save.notice} error={save.error} />
        </form>
      </Can>
    </div>
  );
}
