"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { PageLoading } from "@/components/ui/PageLoading";
import { useCan } from "@/components/auth/AuthContext";
import { ActionNotice, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";
import { contactRolesLabel } from "@/lib/contacts/labels";

type Contact = {
  id: string;
  displayName: string;
  kind: string;
  city: string | null;
  nationalId: string | null;
  roles: { role: string }[];
  channels: { type: string; value: string; isPrimary?: boolean }[];
};

const emptyDraft = {
  id: "",
  kind: "PERSON",
  displayName: "",
  city: "",
  role: "",
  nationalId: "",
  phone: "",
};

function primaryChannel(c: Contact) {
  return c.channels.find((ch) => ch.isPrimary)?.value ?? c.channels[0]?.value ?? "";
}

export default function ContactsPage() {
  const can = useCan();
  const canCreate = can("CREATE", "CONTACT");
  const canUpdate = can("UPDATE", "CONTACT");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [items, setItems] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState(emptyDraft);
  const save = useBusy();
  const editing = Boolean(draft.id);
  const idLocked = draft.nationalId.includes("*");

  function load(query = q, roleFilter = role) {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (roleFilter) params.set("role", roleFilter);
    setLoading(true);
    fetch(`/api/contacts?${params.toString()}`)
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    const t = setTimeout(() => load(q, role), 150);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, role]);

  function remove(c: Contact) {
    if (!window.confirm(`למחוק את ${c.displayName}?`)) return;
    save.busy(async () => {
      await apiJson(await fetch(`/api/contacts/${c.id}`, { method: "DELETE" }));
      if (draft.id === c.id) setDraft(emptyDraft);
      load(q, role);
    }, "הכרטיס נמחק");
  }

  function startEdit(c: Contact) {
    setDraft({
      id: c.id,
      kind: c.kind || "PERSON",
      displayName: c.displayName,
      city: c.city ?? "",
      role: c.roles[0]?.role ?? "",
      nationalId: c.nationalId ?? "",
      phone: primaryChannel(c),
    });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const payload = {
      kind: draft.kind,
      displayName: draft.displayName,
      city: draft.city,
      roles: draft.role ? [draft.role] : [],
      role: draft.role,
      nationalId: idLocked ? undefined : draft.nationalId,
      phone: draft.phone,
    };
    await save.busy(async () => {
      if (editing) {
        await apiJson(
          await fetch(`/api/contacts/${draft.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              kind: payload.kind,
              displayName: payload.displayName,
              city: payload.city,
              role: payload.role,
              nationalId: payload.nationalId,
              phone: payload.phone,
            }),
          }),
        );
      } else {
        await apiJson(
          await fetch("/api/contacts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }),
        );
      }
      setDraft(emptyDraft);
      load(q);
    }, editing ? "הכרטיס עודכן" : "הכרטיס נוצר");
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div>
        <PageHeader
          title="אנשי קשר / אלפון"
          filters={
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="חיפוש לפי שם, משפחה או עיר"
                className="w-full max-w-md rounded-xl border border-[var(--line)] p-2"
              />
              {[
                ["", "כללי"],
                ["donor", "תורם"],
                ["vendor", "ספק"],
                ["staff", "צוות"],
              ].map(([value, label]) => (
                <button
                  key={value || "all"}
                  type="button"
                  onClick={() => setRole(value)}
                  className={`rounded-full px-3 py-1 text-sm ${role === value ? "bg-[var(--brand)] text-white" : "border border-[var(--line)]"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          }
        />
        <ActionNotice error={save.error} />
        {loading ? (
          <PageLoading variant="table" />
        ) : (
          <>
            <div className="grid gap-3 md:hidden">
              {items.map((c) => (
                <div key={c.id} className="card p-4">
                  <Link href={`/contacts/${c.id}`} className="font-medium underline">
                    {c.displayName}
                  </Link>
                  <div className="text-sm text-[var(--muted)]">
                    {c.city || "—"} · {contactRolesLabel(c.roles)} · {primaryChannel(c) || "—"} · {c.nationalId ?? "ללא ת״ז"}
                  </div>
                  {canUpdate && (
                    <div className="mt-2 flex gap-3 text-sm">
                      <button type="button" className="underline" onClick={() => startEdit(c)}>
                        עריכה
                      </button>
                      <button type="button" className="text-[var(--danger)] underline" onClick={() => remove(c)}>
                        מחיקה
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="card hidden overflow-x-auto md:block">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[var(--muted)]">
                    <th className="p-3 text-right">שם</th>
                    <th className="p-3 text-right">עיר</th>
                    <th className="p-3 text-right">תפקידים</th>
                    <th className="p-3 text-right">קשר</th>
                    <th className="p-3 text-right">ת״ז</th>
                    {canUpdate && <th className="p-3 text-right"></th>}
                  </tr>
                </thead>
                <tbody>
                  {items.map((c) => (
                    <tr key={c.id} className="border-t border-[var(--line)]">
                      <td className="p-3">
                        <Link className="underline" href={`/contacts/${c.id}`}>
                          {c.displayName}
                        </Link>
                      </td>
                      <td className="p-3">{c.city || "—"}</td>
                      <td className="p-3">{contactRolesLabel(c.roles)}</td>
                      <td className="p-3">{primaryChannel(c) || "—"}</td>
                      <td className="p-3">{c.nationalId ?? "—"}</td>
                      {canUpdate && (
                        <td className="p-3">
                          <button type="button" className="underline" onClick={() => startEdit(c)}>
                            עריכה
                          </button>
                          <button type="button" className="mr-3 text-[var(--danger)] underline" onClick={() => remove(c)}>
                            מחיקה
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      {(canCreate || editing) && (
        <form className="card h-fit space-y-3 p-4" onSubmit={onSubmit}>
          <h2 className="font-medium">{editing ? "עריכת כרטיס" : "כרטיס חדש"}</h2>
          <select
            className="w-full rounded-xl border p-2"
            value={draft.kind}
            onChange={(e) => setDraft({ ...draft, kind: e.target.value })}
          >
            <option value="PERSON">אדם</option>
            <option value="FAMILY">משפחה</option>
            <option value="ORGANIZATION">ארגון</option>
          </select>
          <input
            required
            placeholder="שם לתצוגה"
            className="w-full rounded-xl border p-2"
            value={draft.displayName}
            onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
          />
          <input
            placeholder="עיר"
            className="w-full rounded-xl border p-2"
            value={draft.city}
            onChange={(e) => setDraft({ ...draft, city: e.target.value })}
          />
          <select
            className="w-full rounded-xl border p-2"
            value={draft.role}
            onChange={(e) => setDraft({ ...draft, role: e.target.value })}
          >
            <option value="">ללא תפקיד</option>
            <option value="donor">תורם</option>
            <option value="vendor">ספק</option>
            <option value="staff">צוות</option>
          </select>
          <input
            placeholder="תעודת זהות"
            inputMode="numeric"
            className="w-full rounded-xl border p-2 disabled:bg-[var(--bg)]"
            value={draft.nationalId}
            disabled={idLocked}
            onChange={(e) => setDraft({ ...draft, nationalId: e.target.value })}
          />
          <input
            placeholder="קשר — טלפון או מייל"
            className="w-full rounded-xl border p-2"
            value={draft.phone}
            onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
          />
          <SubmitButton pending={save.pending} className="w-full">
            {editing ? "שמירת שינוי" : "יצירת כרטיס"}
          </SubmitButton>
          {editing && (
            <button type="button" className="w-full text-sm underline" onClick={() => setDraft(emptyDraft)}>
              ביטול
            </button>
          )}
          <ActionNotice notice={save.notice} error={save.error} />
        </form>
      )}
    </div>
  );
}
