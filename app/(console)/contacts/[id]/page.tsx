"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { Money } from "@/components/ui/Money";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, BusyButton, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";
import { contactRolesLabel } from "@/lib/contacts/labels";

type Contact = {
  id: string;
  displayName: string;
  kind: string;
  city: string | null;
  nationalId: string | null;
  notes: string | null;
  roles: { role: string }[];
  channels: { type: string; value: string; isPrimary?: boolean }[];
  vendorAccount: {
    accountHolder: string | null;
    bankName: string | null;
    branch: string | null;
    accountNumber: string | null;
  } | null;
  donations: { id: string; amount: string; currency: string; allocations: { amount: string; division: { nameHe: string } }[] }[];
  payments: { id: string; number: string; title: string; amount: string | null; currency: string; createdAt: string; progress: string }[] | null;
  assignedTasks: { id: string; title: string }[];
};

const PROGRESS_LABEL: Record<string, string> = {
  done: "בוצע",
  approved_waiting: "אושר ממתין לביצוע",
  pending: "ממתין לאישור",
  rejected: "נדחה",
};

function primaryChannel(c: Contact) {
  return c.channels.find((ch) => ch.isPrimary)?.value ?? c.channels[0]?.value ?? "";
}

export default function ContactCardPage() {
  const params = useParams<{ id: string }>();
  const [item, setItem] = useState<Contact | null>(null);
  const [error, setError] = useState("");
  const [kind, setKind] = useState("PERSON");
  const [city, setCity] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [notes, setNotes] = useState("");
  const [role, setRole] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [phone, setPhone] = useState("");
  const save = useBusy();
  const idLocked = nationalId.includes("*");

  useEffect(() => {
    fetch(`/api/contacts/${params.id}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error);
        else apply(d.item);
      });
    function apply(next: Contact) {
      setItem(next);
      setKind(next.kind || "PERSON");
      setCity(next.city ?? "");
      setDisplayName(next.displayName ?? "");
      setNotes(next.notes ?? "");
      setRole(next.roles?.[0]?.role ?? "");
      setNationalId(next.nationalId ?? "");
      setPhone(primaryChannel(next));
    }
  }, [params.id]);

  if (error) return <p className="text-[var(--danger)]">{error}</p>;
  if (!item) return <PageLoading variant="detail" />;

  const isDonor = item.roles.some((entry) => entry.role === "donor");
  const isVendor = item.roles.some((entry) => entry.role === "vendor");

  async function onSave(e: FormEvent) {
    e.preventDefault();
    await save.busy(async () => {
      const data = await apiJson(
        await fetch(`/api/contacts/${params.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            displayName,
            kind,
            city,
            notes,
            role,
            phone,
            nationalId: idLocked ? undefined : nationalId,
          }),
        }),
      );
      if (data.item) {
        const next = { ...item!, ...data.item };
        setItem(next);
        setNationalId(next.nationalId ?? "");
        setPhone(primaryChannel(next));
        setRole(next.roles?.[0]?.role ?? "");
      }
    }, "הכרטיס עודכן");
  }

  return (
    <div>
      <PageHeader title={item.displayName} />
      <div className="grid gap-4 lg:grid-cols-[1fr_280px]">
        <div className="card p-4">
          <p className="text-sm text-[var(--muted)]">
            {item.city || "—"} · ת״ז {item.nationalId ?? "אין"} · {contactRolesLabel(item.roles)} · {primaryChannel(item) || "אין קשר"}
          </p>
          {item.vendorAccount && (
            <div className="mt-4 text-sm">
              <h2 className="font-medium">פרטי ספק</h2>
              <p>מייל: {item.channels.find((channel) => channel.type === "email")?.value || "—"}</p>
              <p>שם בעל החשבון: {item.vendorAccount.accountHolder || "—"}</p>
              <p>בנק: {item.vendorAccount.bankName || "—"}</p>
              <p>סניף: {item.vendorAccount.branch || "—"}</p>
              <p>חשבון: {item.vendorAccount.accountNumber || "—"}</p>
            </div>
          )}
          {isDonor && (
            <>
              <h2 className="mt-4 font-medium">ציר תרומות</h2>
              <p className="text-xs text-[var(--muted)]">תרומה מפוצלת נספרת פעם אחת בכרטיס, וההקצאות מוצגות לפי הרשאת האגף.</p>
              <ul className="mt-2 space-y-3">
                {item.donations.map((d) => (
                  <li key={d.id} className="rounded-xl bg-[var(--bg)] p-3">
                    <div>
                      סך התרומה: <Money value={d.amount} currency={d.currency} />
                    </div>
                    <ul className="mt-1 text-sm">
                      {d.allocations.map((a, i) => (
                        <li key={i}>
                          {a.division.nameHe}: <Money value={a.amount} currency={d.currency} />
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
                {item.donations.length === 0 && <li className="text-sm text-[var(--muted)]">אין תרומות</li>}
              </ul>
            </>
          )}
          {isVendor && item.payments && (
            <>
              <h2 className="mt-4 font-medium">בקשות תשלום</h2>
              <ul className="mt-2 space-y-2">
                {item.payments.map((payment) => (
                  <li key={payment.id} className="rounded-xl bg-[var(--bg)] p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/payments/${payment.id}`} className="underline">
                        {payment.number} · {payment.title}
                      </Link>
                      <span>{PROGRESS_LABEL[payment.progress] ?? payment.progress}</span>
                    </div>
                    <div className="mt-1 text-[var(--muted)]">
                      {payment.amount && <Money value={payment.amount} currency={payment.currency} />}
                      {" · "}
                      {new Date(payment.createdAt).toLocaleDateString("he-IL")}
                    </div>
                  </li>
                ))}
                {item.payments.length === 0 && <li className="text-sm text-[var(--muted)]">אין בקשות תשלום</li>}
              </ul>
            </>
          )}
        </div>
        <aside className="card space-y-3 p-4">
          <h2 className="font-medium">משימות פתוחות</h2>
          {item.assignedTasks.length === 0 && <p className="text-sm text-[var(--muted)]">אין משימות</p>}
          {item.assignedTasks.map((t) => (
            <div key={t.id} className="text-sm">
              {t.title}
            </div>
          ))}
          <Can action="UPDATE" domain="CONTACT">
            <form className="space-y-3" onSubmit={onSave}>
              <label className="block text-sm">
                שם לתצוגה
                <input className="mt-1 w-full rounded-xl border p-2" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
              </label>
              <label className="block text-sm">
                סוג
                <select className="mt-1 w-full rounded-xl border p-2" value={kind} onChange={(e) => setKind(e.target.value)}>
                  <option value="PERSON">אדם</option>
                  <option value="FAMILY">משפחה</option>
                  <option value="ORGANIZATION">ארגון</option>
                </select>
              </label>
              <label className="block text-sm">
                עיר
                <input className="mt-1 w-full rounded-xl border p-2" value={city} onChange={(e) => setCity(e.target.value)} />
              </label>
              <label className="block text-sm">
                תפקיד
                <select className="mt-1 w-full rounded-xl border p-2" value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="">ללא תפקיד</option>
                  <option value="donor">תורם</option>
                  <option value="vendor">ספק</option>
                  <option value="staff">צוות</option>
                </select>
              </label>
              <label className="block text-sm">
                תעודת זהות
                <input
                  className="mt-1 w-full rounded-xl border p-2 disabled:bg-[var(--bg)]"
                  inputMode="numeric"
                  value={nationalId}
                  disabled={idLocked}
                  onChange={(e) => setNationalId(e.target.value)}
                />
              </label>
              <label className="block text-sm">
                קשר
                <input className="mt-1 w-full rounded-xl border p-2" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="טלפון או מייל" />
              </label>
              <label className="block text-sm">
                הערה
                <textarea className="mt-1 w-full rounded-xl border p-2" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
              <SubmitButton pending={save.pending} className="w-full">
                שמירת שינוי
              </SubmitButton>
            </form>
            <BusyButton
              pending={save.pending}
              pendingLabel="מוחק…"
              className="w-full text-sm text-[var(--danger)]"
              onClick={() => {
                if (!window.confirm(`למחוק את ${item.displayName}?`)) return;
                save.busy(async () => {
                  await apiJson(await fetch(`/api/contacts/${params.id}`, { method: "DELETE" }));
                  window.location.href = "/contacts";
                }, "הכרטיס נמחק");
              }}
            >
              מחיקת כרטיס
            </BusyButton>
          </Can>
          <ActionNotice notice={save.notice} error={save.error} />
        </aside>
      </div>
    </div>
  );
}
