"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { PageLoading } from "@/components/ui/PageLoading";
import { useCan } from "@/components/auth/AuthContext";
import { ActionNotice, BusyButton, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";
import { ISRAELI_BANKS, bankLabel } from "@/lib/payments/israeli-bank";

type VendorAccount = {
  accountHolder: string | null;
  bankName: string | null;
  branch: string | null;
  accountNumber: string | null;
};

type Vendor = {
  id: string;
  displayName: string;
  channels: { type: string; value: string }[];
  vendorAccount: VendorAccount | null;
};

const emptyDraft = {
  id: "",
  displayName: "",
  email: "",
  accountHolder: "",
  bank: "",
  branch: "",
  accountNumber: "",
};

function emailOf(vendor: Vendor) {
  return vendor.channels.find((channel) => channel.type === "email")?.value ?? "";
}

function bankCode(label: string | null) {
  return label?.match(/^(\d{2})/)?.[1] ?? "";
}

export default function VendorsPage() {
  const can = useCan();
  const canCreate = can("CREATE", "CONTACT");
  const canUpdate = can("UPDATE", "CONTACT");
  const [items, setItems] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState(emptyDraft);
  const save = useBusy();
  const editing = Boolean(draft.id);

  function load() {
    fetch("/api/contacts?role=vendor")
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  function startEdit(vendor: Vendor) {
    setDraft({
      id: vendor.id,
      displayName: vendor.displayName,
      email: emailOf(vendor),
      accountHolder: vendor.vendorAccount?.accountHolder ?? "",
      bank: bankCode(vendor.vendorAccount?.bankName ?? null),
      branch: vendor.vendorAccount?.branch ?? "",
      accountNumber: vendor.vendorAccount?.accountNumber ?? "",
    });
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const payload = {
      displayName: draft.displayName,
      email: draft.email,
      accountHolder: draft.accountHolder,
      bankName: draft.bank,
      branch: draft.branch,
      accountNumber: draft.accountNumber,
    };
    await save.busy(async () => {
      if (editing) {
        await apiJson(
          await fetch(`/api/contacts/${draft.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          }),
        );
      } else {
        await apiJson(
          await fetch("/api/contacts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...payload, kind: "ORGANIZATION", roles: ["vendor"] }),
          }),
        );
      }
      setDraft(emptyDraft);
      load();
    }, editing ? "הספק עודכן" : "הספק נוצר");
  }

  if (loading) return <PageLoading title="ספקים" variant="table" />;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
      <div>
        <PageHeader title="ספקים" />
        <ActionNotice error={save.error} />
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[var(--muted)]">
                <th className="p-3 text-right">שם</th>
                <th className="p-3 text-right">מייל</th>
                <th className="p-3 text-right">שם בעל החשבון</th>
                <th className="p-3 text-right">בנק</th>
                <th className="p-3 text-right">סניף</th>
                <th className="p-3 text-right">חשבון</th>
                {canUpdate && <th className="p-3"></th>}
              </tr>
            </thead>
            <tbody>
              {items.map((vendor) => (
                <tr key={vendor.id} className="border-t border-[var(--line)]">
                  <td className="p-3">
                    <Link className="underline" href={`/contacts/${vendor.id}`}>
                      {vendor.displayName}
                    </Link>
                  </td>
                  <td className="p-3">{emailOf(vendor) || "—"}</td>
                  <td className="p-3">{vendor.vendorAccount?.accountHolder || "—"}</td>
                  <td className="p-3">{vendor.vendorAccount?.bankName || "—"}</td>
                  <td className="p-3">{vendor.vendorAccount?.branch || "—"}</td>
                  <td className="p-3">{vendor.vendorAccount?.accountNumber || "—"}</td>
                  {canUpdate && (
                    <td className="p-3">
                      <button type="button" className="underline" onClick={() => startEdit(vendor)}>
                        עריכה
                      </button>
                      <BusyButton
                        pending={save.pending}
                        pendingLabel="מאחסן…"
                        className="mr-3 text-xs text-[var(--danger)]"
                        onClick={() =>
                          save.busy(async () => {
                            await apiJson(await fetch(`/api/contacts/${vendor.id}`, { method: "DELETE" }));
                            load();
                          }, "הספק הועבר לארכיון")
                        }
                      >
                        ארכוב
                      </BusyButton>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {items.length === 0 && <p className="p-6 text-[var(--muted)]">אין ספקים. צרו כרטיס ספק.</p>}
        </div>
      </div>
      {(canCreate || editing) && (
        <form className="card h-fit space-y-3 p-4" onSubmit={onSubmit}>
          <h2 className="font-medium">{editing ? "עריכת ספק" : "ספק חדש"}</h2>
          <input
            required
            placeholder="שם הספק"
            className="w-full rounded-xl border p-2"
            value={draft.displayName}
            onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
          />
          <input
            type="email"
            placeholder="מייל"
            className="w-full rounded-xl border p-2"
            value={draft.email}
            onChange={(e) => setDraft({ ...draft, email: e.target.value })}
          />
          <input
            placeholder="שם בעל החשבון"
            className="w-full rounded-xl border p-2"
            value={draft.accountHolder}
            onChange={(e) => setDraft({ ...draft, accountHolder: e.target.value })}
          />
          <select
            className="w-full rounded-xl border p-2"
            value={draft.bank}
            onChange={(e) => setDraft({ ...draft, bank: e.target.value })}
          >
            <option value="">בלי פרטי בנק</option>
            {ISRAELI_BANKS.map((bank) => (
              <option key={bank.code} value={bank.code}>
                {bankLabel(bank)}
              </option>
            ))}
          </select>
          <input
            inputMode="numeric"
            placeholder="מספר סניף"
            className="w-full rounded-xl border p-2"
            value={draft.branch}
            onChange={(e) => setDraft({ ...draft, branch: e.target.value.replace(/\D/g, "").slice(0, 3) })}
          />
          <input
            inputMode="numeric"
            placeholder="מספר חשבון"
            className="w-full rounded-xl border p-2"
            value={draft.accountNumber}
            onChange={(e) => setDraft({ ...draft, accountNumber: e.target.value.replace(/\D/g, "").slice(0, 10) })}
          />
          <SubmitButton pending={save.pending} className="w-full">
            {editing ? "שמירת שינוי" : "יצירה"}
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
