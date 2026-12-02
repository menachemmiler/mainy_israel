"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Money } from "@/components/ui/Money";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ScreenDivisionFilter, useDivisions } from "@/components/ui/DivisionFilter";
import { ActionNotice, BusyButton, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";

type Cost = {
  id: string;
  titleHe: string;
  status: string;
  estimateAmount: string;
  committedAmount: string;
  invoicedAmount: string;
  paidAmount: string;
  notes: string | null;
  ownerHe: string | null;
  openTasks: { id: string; title: string; description: string | null }[];
};

type Project = {
  id: string;
  code: string;
  nameHe: string;
  divisionId: string | null;
  divisionHe: string | null;
  budget: string;
  expectedCost: string;
  paid: string;
  approvedOpen: string;
  unreportedCount: number;
  costs: Cost[];
};

const STATUS_HE: Record<string, string> = {
  UNREPORTED: "טרם דווח",
  ESTIMATE: "אומדן",
  COMMITTED: "התחייבות",
  INVOICED: "חשבונית",
  PAID: "שולם",
  NOT_REQUIRED: "לא נדרש",
};

export default function ProjectsPage() {
  const divisions = useDivisions();
  const [divisionFilter, setDivisionFilter] = useState("");
  const [items, setItems] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const create = useBusy();
  const edit = useBusy();
  const costForm = useBusy();
  const removeCost = useBusy();
  const archive = useBusy();

  async function load() {
    const data = await fetch("/api/projects").then((r) => r.json());
    if (data.error) create.setError(data.error);
    else setItems(data.items ?? []);
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const visible = useMemo(
    () => (divisionFilter ? items.filter((p) => p.divisionId === divisionFilter) : items),
    [items, divisionFilter],
  );

  useEffect(() => {
    if (selectedId && visible.some((p) => p.id === selectedId)) return;
    setSelectedId(visible[0]?.id ?? null);
  }, [visible, selectedId]);

  const project = visible.find((p) => p.id === selectedId) ?? null;
  const followUps = project?.costs.flatMap((c) => c.openTasks.map((t) => ({ ...t, costTitle: c.titleHe }))) ?? [];

  if (loading) return <PageLoading title="פרויקטים" variant="cards" />;

  return (
    <div>
      <PageHeader
        title="פרויקטים"
        filters={
          <ScreenDivisionFilter value={divisionFilter} onChange={setDivisionFilter} divisions={divisions} />
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {visible.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setSelectedId(p.id)}
            className={`rounded-full px-3 py-1 text-sm ${
              p.id === selectedId ? "bg-[var(--brand)] text-white" : "bg-white border border-[var(--line)]"
            }`}
          >
            {p.nameHe}
          </button>
        ))}
        {visible.length === 0 && (
          <p className="text-sm text-[var(--muted)]">
            אין פרויקטים באגף שנבחר. בחרו «כל האגפים» כדי לראות את כולם — שום דבר לא נמחק.
          </p>
        )}
      </div>

      {project && (
        <>
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">{project.nameHe}</h2>
              <p className="text-sm text-[var(--muted)]">
                {project.code}
                {project.divisionHe ? ` · ${project.divisionHe}` : ""}
              </p>
            </div>
            <Can action="UPDATE" domain="PROJECT">
              <BusyButton
                pending={archive.pending}
                pendingLabel="מעביר לארכיון…"
                className="rounded-xl border border-[var(--danger)] px-3 py-2 text-sm text-[var(--danger)]"
                onClick={() => {
                  if (
                    !window.confirm(
                      `להעביר את «${project.nameHe}» לארכיון?\nהוא ייעלם מהרשימה הפעילה. הנתונים והעלויות נשמרים ולא נמחקים מהמסד.`,
                    )
                  ) {
                    return;
                  }
                  archive.busy(async () => {
                    await apiJson(await fetch(`/api/projects/${project.id}`, { method: "DELETE" }));
                    setSelectedId(null);
                    await load();
                  }, "הפרויקט הועבר לארכיון ואינו מוצג ברשימה הפעילה");
                }}
              >
                מחיקה / ארכוב
              </BusyButton>
            </Can>
          </div>
          <ActionNotice notice={archive.notice} error={archive.error} />
          <ActionNotice notice={edit.notice} error={edit.error} />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi label="תקציב" value={project.budget} />
            <Kpi label="עלות צפויה" value={project.expectedCost} />
            <Kpi label="שולם" value={project.paid} />
            <Kpi label="חוב מאושר פתוח" value={project.approvedOpen} />
          </div>

          <Can action="UPDATE" domain="PROJECT">
            <form
              key={project.id}
              className="card mt-4 grid gap-2 p-4 md:grid-cols-4"
              onSubmit={(e: FormEvent<HTMLFormElement>) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                edit.busy(async () => {
                  await apiJson(
                    await fetch(`/api/projects/${project.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        nameHe: form.get("nameHe"),
                        budgetAmount: form.get("budgetAmount") || null,
                        divisionId: form.get("divisionId") || null,
                      }),
                    }),
                  );
                  await load();
                }, "הפרויקט עודכן");
              }}
            >
              <h2 className="font-medium md:col-span-4">עריכת פרויקט</h2>
              <input name="nameHe" required defaultValue={project.nameHe} className="rounded-xl border p-2" />
              <input name="budgetAmount" defaultValue={project.budget} placeholder="תקציב" className="rounded-xl border p-2" />
              <select name="divisionId" defaultValue={project.divisionId ?? ""} className="rounded-xl border p-2">
                <option value="">בלי אגף</option>
                {divisions.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nameHe}
                  </option>
                ))}
              </select>
              <SubmitButton pending={edit.pending}>שמירת שינויים</SubmitButton>
            </form>
          </Can>

          <section className="card mt-4 p-5">
            <h2 className="mb-3 font-medium">עלויות ומצב טיפול</h2>
            <ul className="space-y-3 text-sm">
              {project.costs.map((c) => (
                <li key={c.id}>
                  <div className="flex justify-between gap-3">
                    <span>
                      {c.titleHe}
                      {c.status === "ESTIMATE" ? " · אומדן" : ""}
                    </span>
                    <Money value={displayAmount(c)} />
                  </div>
                  <div className="text-[var(--muted)]">
                    {STATUS_HE[c.status] ?? c.status}
                    {c.status === "INVOICED" || Number(c.paidAmount) > 0 ? (
                      <>
                        {" · "}שולם <Money value={c.paidAmount} /> · יתרה{" "}
                        <Money value={String(Number(displayAmount(c)) - Number(c.paidAmount))} />
                      </>
                    ) : null}
                    {c.notes ? ` · ${c.notes}` : ""}
                    {c.ownerHe ? ` · ${c.ownerHe}` : ""}
                  </div>
                  <Can action="UPDATE" domain="PROJECT">
                    <form
                      className="mt-2 flex flex-wrap items-center gap-2"
                      onSubmit={(e: FormEvent<HTMLFormElement>) => {
                        e.preventDefault();
                        const form = new FormData(e.currentTarget);
                        const status = String(form.get("status") || c.status);
                        const amount = String(form.get("amount") || "");
                        const payload: Record<string, string> = { status, titleHe: String(form.get("titleHe") || c.titleHe) };
                        if (status === "COMMITTED") payload.committedAmount = amount;
                        else if (status === "INVOICED" || status === "PAID") payload.invoicedAmount = amount;
                        else payload.estimateAmount = amount;
                        if (status === "PAID") payload.paidAmount = amount;
                        costForm.busy(async () => {
                          await apiJson(
                            await fetch(`/api/project-costs/${c.id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify(payload),
                            }),
                          );
                          await load();
                        }, "הסעיף עודכן");
                      }}
                    >
                      <input name="titleHe" defaultValue={c.titleHe} className="min-w-32 flex-1 rounded-xl border p-1.5 text-xs" />
                      <select name="status" defaultValue={c.status} className="rounded-xl border p-1.5 text-xs">
                        {Object.entries(STATUS_HE).map(([id, label]) => (
                          <option key={id} value={id}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <input name="amount" defaultValue={displayAmount(c)} className="w-28 rounded-xl border p-1.5 text-xs" />
                      <SubmitButton pending={costForm.pending} className="px-3 py-1.5 text-xs">
                        עדכון
                      </SubmitButton>
                      <BusyButton
                        pending={removeCost.pending}
                        pendingLabel="מוחק…"
                        className="text-xs text-[var(--danger)]"
                        onClick={() =>
                          removeCost.busy(async () => {
                            await apiJson(await fetch(`/api/project-costs/${c.id}`, { method: "DELETE" }));
                            await load();
                          }, "הסעיף נמחק")
                        }
                      >
                        מחיקה
                      </BusyButton>
                    </form>
                  </Can>
                </li>
              ))}
            </ul>
            <ActionNotice notice={removeCost.notice} error={removeCost.error} />
            <Can action="CREATE" domain="PROJECT">
              <form
                className="mt-4 grid gap-2 md:grid-cols-3"
                onSubmit={(e: FormEvent<HTMLFormElement>) => {
                  e.preventDefault();
                  const formEl = e.currentTarget;
                  const form = new FormData(formEl);
                  costForm.busy(async () => {
                    await apiJson(
                      await fetch(`/api/projects/${project.id}/costs`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          titleHe: form.get("titleHe"),
                          estimateAmount: form.get("estimateAmount"),
                          status: "ESTIMATE",
                        }),
                      }),
                    );
                    formEl.reset();
                    await load();
                  }, "הסעיף נוסף");
                }}
              >
                <input name="titleHe" required placeholder="סעיף חדש" className="rounded-xl border p-2" />
                <input name="estimateAmount" required placeholder="אומדן" className="rounded-xl border p-2" />
                <SubmitButton pending={costForm.pending}>הוספת סעיף</SubmitButton>
              </form>
              <div className="mt-2">
                <ActionNotice notice={costForm.notice} error={costForm.error} />
              </div>
            </Can>
          </section>

          {followUps.map((task) => (
            <div
              key={task.id}
              className="mt-4 rounded-xl border border-[var(--brand-2)]/50 bg-[color-mix(in_srgb,var(--brand-2)_16%,white)] p-4"
            >
              <div className="font-medium">{task.title}</div>
              <p className="mt-1 text-sm text-[var(--muted)]">{task.description}</p>
              <Link href={`/tasks/${task.id}`} className="mt-3 inline-block rounded-xl bg-[var(--brand)] px-4 py-2 text-sm text-white">
                פתיחת ההשלמה
              </Link>
            </div>
          ))}
        </>
      )}

      <Can action="CREATE" domain="PROJECT">
        <form
          className="card mt-4 grid gap-2 p-4 md:grid-cols-4"
          onSubmit={(e: FormEvent<HTMLFormElement>) => {
            e.preventDefault();
            const formEl = e.currentTarget;
            const form = new FormData(formEl);
            create.busy(async () => {
              const data = await apiJson(
                await fetch("/api/projects", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    nameHe: form.get("nameHe"),
                    code: form.get("code"),
                    budgetAmount: form.get("budgetAmount") || undefined,
                    divisionId: form.get("divisionId") || undefined,
                  }),
                }),
              );
              formEl.reset();
              await load();
              if (data.item?.id) {
                const createdDivision = data.item.divisionId ?? "";
                if (divisionFilter && createdDivision !== divisionFilter) setDivisionFilter("");
                setSelectedId(data.item.id);
              }
            }, "הפרויקט נוצר ונשמר. הוא מופיע ברשימה למעלה.");
          }}
        >
          <h2 className="font-medium md:col-span-4">פרויקט חדש</h2>
          <input name="nameHe" required placeholder="שם" className="rounded-xl border p-2" />
          <input name="code" required placeholder="קוד" className="rounded-xl border p-2" />
          <input name="budgetAmount" placeholder="תקציב" className="rounded-xl border p-2" />
          <select name="divisionId" className="rounded-xl border p-2" defaultValue={divisionFilter}>
            <option value="">בלי אגף</option>
            {divisions.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nameHe}
              </option>
            ))}
          </select>
          <div className="md:col-span-4 flex flex-wrap items-center gap-3">
            <SubmitButton pending={create.pending}>יצירת פרויקט</SubmitButton>
            <ActionNotice notice={create.notice} error={create.error} />
          </div>
        </form>
      </Can>
    </div>
  );
}

function displayAmount(c: Cost) {
  if (Number(c.invoicedAmount) > 0) return c.invoicedAmount;
  if (Number(c.committedAmount) > 0) return c.committedAmount;
  return c.estimateAmount;
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="card p-4 text-center">
      <div className="text-2xl font-semibold">
        <Money value={value} />
      </div>
      <div className="mt-1 text-sm text-[var(--muted)]">{label}</div>
    </div>
  );
}
