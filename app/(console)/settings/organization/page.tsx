"use client";

import { FormEvent, useEffect, useState, type ReactNode } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, BusyButton, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";

type Row = { id: string; nameHe: string; code?: string; city?: string | null; isRestricted?: boolean; isActive?: boolean };

type Org = {
  entity?: { nameHe: string; taxId: string };
  divisions: Row[];
  branches: Row[];
  funds: Row[];
  campaigns: Row[];
};

export default function OrganizationSettingsPage() {
  const [data, setData] = useState<Org | null>(null);
  const save = useBusy();

  function load() {
    fetch("/api/settings/organization")
      .then((r) => r.json())
      .then(setData);
  }

  useEffect(() => {
    load();
  }, []);

  async function createKind(e: FormEvent<HTMLFormElement>, kind: string, extra?: Record<string, unknown>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    await save.busy(async () => {
      await apiJson(
        await fetch("/api/settings/organization", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind,
            nameHe: form.get("nameHe"),
            code: form.get("code") || undefined,
            ...extra,
          }),
        }),
      );
      formEl.reset();
      load();
    }, "נשמר");
  }

  async function rename(kind: string, row: Row) {
    const next = window.prompt("שם מעודכן", row.nameHe);
    if (!next || next === row.nameHe) return;
    await save.busy(async () => {
      await apiJson(
        await fetch("/api/settings/organization", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind, id: row.id, nameHe: next }),
        }),
      );
      load();
    }, "השם עודכן");
  }

  async function archive(kind: "division" | "branch" | "campaign", row: Row) {
    if (!window.confirm(`להעביר את «${row.nameHe}» לארכיון? הרשומות המשויכות נשארות.`)) return;
    await save.busy(async () => {
      await apiJson(
        await fetch("/api/settings/organization", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ kind, id: row.id }),
        }),
      );
      load();
    }, "הועבר לארכיון");
  }

  if (!data) return <PageLoading title="ארגון ומבנה" variant="cards" />;

  const activeDivisions = data.divisions.filter((d) => d.isActive !== false);

  return (
    <div>
      <PageHeader title="ארגון ומבנה" />
      <p className="mb-4 text-sm text-[var(--muted)]">
        {data.entity?.nameHe} · ח.פ. {data.entity?.taxId}. הוספת אגף נעשית כאן, בלי שינוי קוד — כפי שכתוב באפיון.
      </p>
      <ActionNotice notice={save.notice} error={save.error} />

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <section className="card space-y-3 p-4">
          <h2 className="font-medium">אגפים</h2>
          <ul className="space-y-2 text-sm">
            {activeDivisions.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {d.nameHe} <span className="text-[var(--muted)]">({d.code})</span>
                </span>
                <Can action="UPDATE" domain="ORGANIZATION">
                  <span className="flex gap-2">
                    <BusyButton pending={save.pending} className="text-xs text-[var(--brand)]" onClick={() => rename("division", d)}>
                      עריכה
                    </BusyButton>
                    <BusyButton
                      pending={save.pending}
                      pendingLabel="מאחסן…"
                      className="text-xs text-[var(--danger)]"
                      onClick={() => archive("division", d)}
                    >
                      ארכוב
                    </BusyButton>
                  </span>
                </Can>
              </li>
            ))}
            {activeDivisions.length === 0 && <li className="text-[var(--muted)]">אין אגפים פעילים</li>}
          </ul>
          <Can action="UPDATE" domain="ORGANIZATION">
            <form className="grid gap-2 border-t border-[var(--line)] pt-3" onSubmit={(e) => createKind(e, "division")}>
              <h3 className="text-sm font-medium">אגף חדש</h3>
              <input name="nameHe" required placeholder="שם האגף, למשל קופת החסד" className="rounded-xl border p-2" />
              <input name="code" required placeholder="קוד קצר באנגלית, למשל charity" className="rounded-xl border p-2" />
              <SubmitButton pending={save.pending}>הוספת אגף</SubmitButton>
            </form>
          </Can>
        </section>

        <Group
          title="סניפים"
          items={data.branches.filter((b) => b.isActive !== false)}
          kind="branch"
          onRename={rename}
          onArchive={archive}
          pending={save.pending}
          extra={(row) => (row.city ? ` · ${row.city}` : "")}
        >
          <Can action="UPDATE" domain="ORGANIZATION">
            <form className="grid gap-2 border-t border-[var(--line)] pt-3" onSubmit={(e) => createKind(e, "branch")}>
              <h3 className="text-sm font-medium">סניף חדש</h3>
              <input name="nameHe" required placeholder="שם" className="rounded-xl border p-2" />
              <input name="code" placeholder="קוד" className="rounded-xl border p-2" />
              <SubmitButton pending={save.pending}>הוספת סניף</SubmitButton>
            </form>
          </Can>
        </Group>

        <Group title="קרנות" items={data.funds} kind="fund" onRename={rename} pending={save.pending} extra={(row) => (row.isRestricted ? " · מוגבלת" : "")}>
          <Can action="UPDATE" domain="ORGANIZATION">
            <form className="grid gap-2 border-t border-[var(--line)] pt-3" onSubmit={(e) => createKind(e, "fund")}>
              <h3 className="text-sm font-medium">קרן חדשה</h3>
              <input name="nameHe" required placeholder="שם" className="rounded-xl border p-2" />
              <input name="code" placeholder="קוד" className="rounded-xl border p-2" />
              <SubmitButton pending={save.pending}>הוספת קרן</SubmitButton>
            </form>
          </Can>
        </Group>

        <Group
          title="מסעות גיוס"
          items={data.campaigns.filter((c) => c.isActive !== false)}
          kind="campaign"
          onRename={rename}
          onArchive={archive}
          pending={save.pending}
        >
          <Can action="UPDATE" domain="ORGANIZATION">
            <form className="grid gap-2 border-t border-[var(--line)] pt-3" onSubmit={(e) => createKind(e, "campaign")}>
              <h3 className="text-sm font-medium">מסע חדש</h3>
              <input name="nameHe" required placeholder="שם" className="rounded-xl border p-2" />
              <SubmitButton pending={save.pending}>הוספת מסע</SubmitButton>
            </form>
          </Can>
        </Group>
      </div>
    </div>
  );
}

function Group({
  title,
  items,
  kind,
  extra,
  onRename,
  onArchive,
  pending,
  children,
}: {
  title: string;
  items: Row[];
  kind: "division" | "branch" | "fund" | "campaign";
  extra?: (row: Row) => string;
  onRename: (kind: string, row: Row) => void;
  onArchive?: (kind: "division" | "branch" | "campaign", row: Row) => void;
  pending: boolean;
  children?: ReactNode;
}) {
  return (
    <section className="card space-y-3 p-4">
      <h2 className="font-medium">{title}</h2>
      <ul className="space-y-2 text-sm">
        {items.map((row) => (
          <li key={row.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {row.nameHe}
              {row.code ? <span className="text-[var(--muted)]"> ({row.code})</span> : null}
              {extra?.(row)}
            </span>
            <Can action="UPDATE" domain="ORGANIZATION">
              <span className="flex gap-2">
                <BusyButton pending={pending} className="text-xs text-[var(--brand)]" onClick={() => onRename(kind, row)}>
                  עריכה
                </BusyButton>
                {onArchive && kind !== "fund" ? (
                  <BusyButton
                    pending={pending}
                    pendingLabel="מאחסן…"
                    className="text-xs text-[var(--danger)]"
                    onClick={() => onArchive(kind, row)}
                  >
                    ארכוב
                  </BusyButton>
                ) : null}
              </span>
            </Can>
          </li>
        ))}
        {items.length === 0 && <li className="text-[var(--muted)]">אין רשומות</li>}
      </ul>
      {children}
    </section>
  );
}
