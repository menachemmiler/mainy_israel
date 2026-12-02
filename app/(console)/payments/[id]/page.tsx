"use client";

import { FormEvent, useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Money } from "@/components/ui/Money";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, BusyButton, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";

type Item = {
  id: string;
  number: string;
  title: string;
  status: string;
  amount: string;
  approvedAmount: string | null;
  remainderDecision: string | null;
  remainderReason: string | null;
  payOn: string | null;
  archivedAt: string | null;
  version: number;
  payeeId: string | null;
  submitterId: string | null;
  submitterName: string | null;
  submitterEmail: string | null;
  payeeBankName: string | null;
  payeeBranch: string | null;
  payeeAccountNumber: string | null;
  payeeAccountHolder: string | null;
  invoiceFileName: string | null;
  source: string;
  openDraft: { id: string; status: string } | null;
  projectId: string | null;
  divisionId: string | null;
  payee?: { displayName: string } | null;
  submitter?: { displayName: string } | null;
  project?: { nameHe: string; divisionId: string | null } | null;
  division?: { nameHe: string } | null;
};

const REMAINDER_LABEL: Record<string, string> = {
  OPEN: "היתרה נשארת פתוחה",
  CANCELLED: "היתרה בוטלה",
};

export default function PaymentDetailPage() {
  const params = useParams<{ id: string }>();
  const [item, setItem] = useState<Item | null>(null);
  const [error, setError] = useState("");
  const [partialOpen, setPartialOpen] = useState(false);
  const [approvedInput, setApprovedInput] = useState("");
  const [contacts, setContacts] = useState<{ id: string; displayName: string }[]>([]);
  const [divisions, setDivisions] = useState<{ id: string; nameHe: string }[]>([]);
  const [projects, setProjects] = useState<{ id: string; nameHe: string; divisionId: string | null }[]>([]);
  const [divisionId, setDivisionId] = useState("");
  const [projectId, setProjectId] = useState("");
  const save = useBusy();

  async function load() {
    const res = await fetch(`/api/payments/${params.id}`);
    const data = await res.json();
    if (!res.ok) setError(data.error ?? "לא נמצא");
    else setItem(data.item);
  }

  useEffect(() => {
    load();
    fetch("/api/lookups")
      .then((r) => r.json())
      .then((d) => {
        setContacts(d.contacts ?? []);
        setDivisions(d.divisions ?? []);
        setProjects(d.projects ?? []);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  useEffect(() => {
    if (!item) return;
    setDivisionId(item.divisionId ?? "");
    setProjectId(item.projectId ?? "");
  }, [item]);

  async function act(status: string, extra?: Record<string, string>) {
    if (!item) return;
    await save.busy(async () => {
      const data = await apiJson(
        await fetch(`/api/payments/${item.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status, version: item.version, ...extra }),
        }),
      );
      setItem(data.item);
      setPartialOpen(false);
    }, status === "approved" ? "ההוצאה אושרה במלואה. מועד התשלום ייקבע בגזברות." : "ההחלטה נשמרה.");
  }

  async function cancel() {
    if (!item) return;
    await save.busy(async () => {
      await apiJson(await fetch(`/api/payments/${item.id}`, { method: "DELETE" }));
      await load();
    }, "הבקשה נדחתה");
  }

  function onPartial(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    act("partial", {
      approvedAmount: String(form.get("approvedAmount") ?? ""),
      remainderDecision: String(form.get("remainderDecision") ?? ""),
      remainderReason: String(form.get("remainderReason") ?? ""),
    });
  }

  if (error && !item) return <p className="text-[var(--danger)]">{error}</p>;
  if (!item) return <PageLoading variant="detail" />;

  const requested = Number(item.amount);
  const approvedNow = Number(approvedInput);
  const remainderPreview =
    approvedInput && Number.isFinite(approvedNow) ? Math.max(0, requested - approvedNow) : null;
  const openForDecision = ["draft", "pending_approval", "needs_info"].includes(item.status);
  const approved = item.approvedAmount != null ? Number(item.approvedAmount) : null;
  const remainder = approved != null ? Math.max(0, requested - approved) : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="בדיקת בקשת תשלום"
        actions={
          <div className="flex flex-wrap gap-2">
            {(item.status === "approved" || item.status === "partial") && (
              <Can action="CREATE" domain="BANK">
                <Link
                  href={item.openDraft ? "/banking/drafts" : `/banking/drafts?request=${item.id}`}
                  className="rounded-xl bg-[var(--brand)] px-3 py-2 text-xs text-white"
                >
                  {item.openDraft ? "לטיוטת ההעברה" : "הכנת טיוטת העברה"}
                </Link>
              </Can>
            )}
            <Can action="UPDATE" domain="PAYMENT_REQUEST">
              <BusyButton
                pending={save.pending}
                className="rounded-xl border border-[var(--line)] px-3 py-2 text-xs"
                onClick={() => {
                  save.busy(async () => {
                    const data = await apiJson(
                      await fetch(`/api/payments/${item.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ archived: !item.archivedAt, version: item.version }),
                      }),
                    );
                    setItem(data.item);
                  }, item.archivedAt ? "הבקשה הוחזרה לרשימה" : "הבקשה הועברה לארכיון");
                }}
              >
                {item.archivedAt ? "החזרה מהארכיון" : "לארכיון"}
              </BusyButton>
            </Can>
            <Link href="/payments" className="rounded-xl border border-[var(--line)] px-3 py-2 text-sm">
              לכל הבקשות
            </Link>
          </div>
        }
      />
      <p className="text-sm text-[var(--muted)]">
        {item.number} · {item.title}. אחרי אישור הגזברות קובעת את מועד התשלום. האישור לא יוצר טיוטת העברה.
      </p>
      <ActionNotice notice={save.notice} error={save.error || error} />

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-3 p-5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-medium">מה מבקשים לאשר</h2>
            <StatusBadge status={item.status} />
          </div>
          <Field label="מבקש" value={item.submitterName || item.submitter?.displayName || "—"} />
          {item.submitterEmail && <Field label="מייל" value={item.submitterEmail} />}
          {item.source === "public" && <Field label="מקור" value="קישור פתוח לספק" />}
          <Field label="מועד תשלום" value={item.payOn ?? "טרם נקבע"} />
          <Field label="מהות" value={item.title} />
          <Field label="זכאי / מוטב" value={item.payee?.displayName ?? "—"} />
          <Field
            label="שיוך"
            value={[item.division?.nameHe, item.project?.nameHe].filter(Boolean).join(" · ") || "—"}
          />
          <div>
            מבוקש: <Money value={item.amount} />
          </div>
          {approved != null && (
            <div>
              אושר: <Money value={item.approvedAmount ?? "0"} />
            </div>
          )}
          {remainder != null && remainder > 0 && (
            <div>
              יתרה: <Money value={remainder.toFixed(2)} />
              {item.remainderDecision ? ` · ${REMAINDER_LABEL[item.remainderDecision] ?? item.remainderDecision}` : ""}
            </div>
          )}
          {item.remainderReason && <p className="text-[var(--muted)]">סיבת היתרה: {item.remainderReason}</p>}
          <Can action="UPDATE" domain="PAYMENT_REQUEST">
            <form
              className="grid gap-2 border-t border-[var(--line)] pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                save.busy(async () => {
                  const data = await apiJson(
                    await fetch(`/api/payments/${item.id}`, {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        title: form.get("title"),
                        amount: form.get("amount"),
                        submitterName: form.get("submitterName") || null,
                        payeeId: form.get("payeeId") || null,
                        divisionId: divisionId || null,
                        projectId: projectId || null,
                        payOn: form.get("payOn") || null,
                        version: item.version,
                      }),
                    }),
                  );
                  setItem(data.item);
                }, "הבקשה עודכנה");
              }}
            >
              <input name="title" required defaultValue={item.title} key={`${item.id}-${item.version}-title`} className="rounded-xl border p-2" />
              <input name="amount" required inputMode="decimal" defaultValue={item.amount} key={`${item.id}-${item.version}-amount`} className="rounded-xl border p-2" />
              <input
                name="submitterName"
                placeholder="מבקש"
                defaultValue={item.submitterName || item.submitter?.displayName || ""}
                key={`${item.id}-${item.version}-submitter`}
                className="rounded-xl border p-2"
              />
              <select name="payeeId" key={`${item.id}-${item.version}-payee`} defaultValue={item.payeeId ?? ""} className="rounded-xl border p-2">
                <option value="">זכאי / מוטב</option>
                {contacts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.displayName}
                  </option>
                ))}
              </select>
              <label className="text-sm text-[var(--muted)]">
                שיוך לאגף
                <select
                  value={divisionId}
                  onChange={(event) => {
                    const next = event.target.value;
                    setDivisionId(next);
                    const chosen = projects.find((project) => project.id === projectId);
                    if (chosen?.divisionId && next && chosen.divisionId !== next) setProjectId("");
                  }}
                  className="mt-1 w-full rounded-xl border p-2 text-[var(--ink)]"
                >
                  <option value="">בלי אגף</option>
                  {divisions.map((division) => (
                    <option key={division.id} value={division.id}>
                      {division.nameHe}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm text-[var(--muted)]">
                שיוך לפרויקט
                <select
                  value={projectId}
                  onChange={(event) => {
                    const next = event.target.value;
                    setProjectId(next);
                    const chosen = projects.find((project) => project.id === next);
                    if (chosen?.divisionId) setDivisionId(chosen.divisionId);
                  }}
                  className="mt-1 w-full rounded-xl border p-2 text-[var(--ink)]"
                >
                  <option value="">בלי פרויקט</option>
                  {projects
                    .filter((project) => !divisionId || !project.divisionId || project.divisionId === divisionId)
                    .map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.nameHe}
                      </option>
                    ))}
                </select>
              </label>
              <label className="text-sm text-[var(--muted)]">
                מועד תשלום
                <input name="payOn" type="date" defaultValue={item.payOn ?? ""} key={`${item.id}-${item.version}-payOn`} className="mt-1 w-full rounded-xl border p-2 text-[var(--ink)]" />
              </label>
              <SubmitButton pending={save.pending}>שמירת עריכה</SubmitButton>
            </form>
          </Can>
        </section>

        <section className="card space-y-3 p-5 text-sm">
          <h2 className="font-medium">מסמך ומידע תומך</h2>
          {item.invoiceFileName ? (
            <a href={`/api/payments/${item.id}/invoice`} className="block rounded-xl border border-[var(--line)] p-4 text-[var(--brand)] underline" target="_blank" rel="noreferrer">
              {item.invoiceFileName}
            </a>
          ) : (
            <div className="rounded-xl border border-dashed border-[var(--line)] p-6 text-center text-[var(--muted)]">
              אין מסמך מצורף לבקשה הזו
            </div>
          )}
          {item.payeeAccountNumber ? (
            <div className="space-y-1">
              <div>בעל החשבון: {item.payeeAccountHolder}</div>
              <div>בנק: {item.payeeBankName}</div>
              <div>סניף: {item.payeeBranch}</div>
              <div>חשבון: {item.payeeAccountNumber}</div>
              <p className="text-[var(--muted)]">הפרטים הגיעו ממילוי הספק. הם עדיין לא חשבון מאומת.</p>
            </div>
          ) : (
            <p className="text-[var(--muted)]">בדיקת כפילות לא הורצה. אין כאן חשבון מוטב מאומת.</p>
          )}
          <div>
            כבר שולם על חיוב זה: <Money value="0" />
          </div>
        </section>
      </div>

      {partialOpen && openForDecision && (
        <form className="card space-y-3 p-5" onSubmit={onPartial}>
          <h2 className="font-medium">אישור חלקי</h2>
          <p className="text-sm text-[var(--muted)]">
            התזרים יקבל רק את הסכום שמאשרים. את היתרה מתעדים עם החלטה וסיבה.
          </p>
          <label className="block text-sm">
            סכום לאישור
            <input
              name="approvedAmount"
              required
              inputMode="decimal"
              value={approvedInput}
              onChange={(e) => setApprovedInput(e.target.value)}
              placeholder={`קטן מ־${requested}`}
              className="mt-1 w-full rounded-xl border p-2"
            />
          </label>
          {remainderPreview != null && (
            <p className="text-sm">
              יתרה: <Money value={remainderPreview.toFixed(2)} />
            </p>
          )}
          <label className="block text-sm">
            החלטת היתרה
            <select name="remainderDecision" required className="mt-1 w-full rounded-xl border p-2" defaultValue="">
              <option value="" disabled>
                בחרו מה קורה עם היתרה
              </option>
              <option value="OPEN">להשאיר את היתרה פתוחה</option>
              <option value="CANCELLED">לבטל את היתרה</option>
            </select>
          </label>
          <label className="block text-sm">
            סיבה
            <textarea name="remainderReason" required rows={3} className="mt-1 w-full rounded-xl border p-2" />
          </label>
          <div className="flex gap-2">
            <SubmitButton pending={save.pending}>שמירת אישור חלקי</SubmitButton>
            <button type="button" className="rounded-xl px-3 py-2 text-sm text-[var(--muted)]" onClick={() => setPartialOpen(false)}>
              ביטול
            </button>
          </div>
        </form>
      )}

      {openForDecision && (
        <div className="card flex flex-wrap gap-2 p-3">
          <Can action="APPROVE" domain="PAYMENT_REQUEST">
            <BusyButton
              pending={save.pending}
              className="rounded-xl bg-[var(--brand)] px-4 py-2 text-sm text-white"
              onClick={() => act("approved")}
            >
              אישור הוצאה
            </BusyButton>
            <BusyButton
              pending={save.pending}
              className="rounded-xl border border-[var(--line)] px-4 py-2 text-sm"
              onClick={() => setPartialOpen(true)}
            >
              אישור חלקי
            </BusyButton>
          </Can>
          <Can action="UPDATE" domain="PAYMENT_REQUEST">
            <BusyButton pending={save.pending} className="px-3 py-2 text-sm text-[var(--brand)]" onClick={() => act("needs_info")}>
              בקשת השלמה
            </BusyButton>
            <BusyButton pending={save.pending} className="px-3 py-2 text-sm text-[var(--muted)]" onClick={cancel}>
              דחיית הבקשה
            </BusyButton>
          </Can>
        </div>
      )}
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span className="text-[var(--muted)]">{label}: </span>
      {value}
    </div>
  );
}
