"use client";

import { FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Money } from "@/components/ui/Money";
import { PageLoading } from "@/components/ui/PageLoading";
import { ActionNotice, BusyButton, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";
import { Can } from "@/components/auth/AuthContext";

type Draft = {
  id: string;
  kind: string;
  status: string;
  amount: string;
  currency: string;
  writeMode: string;
  bankTransactionId: string | null;
  bankAccount: { labelHe: string };
};

function todayIso() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
}

function bankCode(label: string | null) {
  return label?.match(/^(\d{2})/)?.[1] ?? "";
}

export default function DraftsPage() {
  return (
    <Suspense fallback={<PageLoading title="טיוטות העברה" variant="table" />}>
      <DraftsScreen />
    </Suspense>
  );
}

function DraftsScreen() {
  const requestId = useSearchParams().get("request") ?? "";
  const [items, setItems] = useState<Draft[]>([]);
  const [accounts, setAccounts] = useState<{ id: string; labelHe: string }[]>([]);
  const [accountId, setAccountId] = useState("");
  const [loading, setLoading] = useState(true);
  const [writeMode, setWriteMode] = useState<"mock" | "live">("mock");
  const [requestLabel, setRequestLabel] = useState("");
  const [beneficiary, setBeneficiary] = useState("");
  const [bank, setBank] = useState("");
  const [branch, setBranch] = useState("");
  const [account, setAccount] = useState("");
  const [amount, setAmount] = useState("");
  const [transferDate, setTransferDate] = useState(todayIso);
  const [comment, setComment] = useState("");
  const save = useBusy();

  async function load() {
    const [d, a] = await Promise.all([fetch("/api/banking/drafts"), fetch("/api/banking/accounts")]);
    const drafts = await d.json();
    const acc = await a.json();
    setItems(drafts.items ?? []);
    setWriteMode(drafts.writeMode === "live" ? "live" : "mock");
    setAccounts(acc.items ?? []);
    if (!accountId && acc.items?.[0]) setAccountId(acc.items[0].id);
    setLoading(false);
  }

  useEffect(() => {
    load();
    if (!requestId) return;
    fetch(`/api/payments/${requestId}`)
      .then((response) => response.json())
      .then((data) => {
        const payment = data.item;
        if (!payment) return;
        setRequestLabel(`${payment.number} · ${payment.title}`);
        setBeneficiary(payment.payeeAccountHolder || payment.payee?.displayName || payment.submitterName || "");
        setBank(bankCode(payment.payeeBankName));
        setBranch(payment.payeeBranch ?? "");
        setAccount(payment.payeeAccountNumber ?? "");
        setAmount(String(payment.approvedAmount || payment.amount || ""));
        setComment(payment.number);
        setTransferDate(todayIso());
      })
      .catch(() => setRequestLabel(""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestId]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await save.busy(async () => {
      await apiJson(
        await fetch("/api/banking/drafts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            kind: "SINGLE",
            bankAccountId: accountId,
            idempotencyKey: `ui-${Date.now()}`,
            bank,
            branch,
            account,
            beneficiary_name: beneficiary,
            amount,
            transfer_date: transferDate,
            comment,
            paymentRequestId: requestId || undefined,
          }),
        }),
      );
      if (!requestId) {
        setBeneficiary("");
        setBank("");
        setBranch("");
        setAccount("");
        setAmount("");
        setComment("");
        setTransferDate(todayIso());
      }
      await load();
    }, writeMode === "live" ? "הטיוטה נשלחה לבנק וממתינה לחתימה בפורטל" : "הטיוטה נשמרה במצב מדומה");
  }

  if (loading) {
    return <PageLoading title="טיוטות העברה" variant="table" />;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div>
        <PageHeader title="טיוטות העברה" />
        <div className="mb-3 rounded-xl bg-[#fff4d6] p-3 text-sm">
          {writeMode === "live" ? (
            <>
              השידור לבנק <strong>פתוח</strong>. שליחה יוצרת טיוטה בבנק, והחתימה הסופית נשארת בפורטל.
            </>
          ) : (
            <>
              השידור לבנק <strong>כבוי</strong>. השליחה נשמרת כאן במצב מדומה.
            </>
          )}
        </div>
        <div className="card divide-y divide-[var(--line)]">
          {items.map((d) => (
            <div key={d.id} className="flex items-center justify-between p-4 text-sm">
              <div>
                <div>
                  {d.kind === "BATCH" ? "אצווה" : "העברה בודדת"} · {d.bankAccount.labelHe}
                </div>
                <div className="text-xs text-[var(--muted)]">{d.bankTransactionId ?? "אין מזהה בנק"}</div>
              </div>
              <div className="flex items-center gap-3">
                <Money value={d.amount} currency={d.currency} />
                <StatusBadge status={d.status} />
                <Can action="UPDATE" domain="BANK">
                  {d.status !== "CANCELLED" && (
                    <BusyButton
                      pending={save.pending}
                      pendingLabel="מבטל…"
                      className="text-xs text-[var(--danger)]"
                      onClick={() =>
                        save.busy(async () => {
                          await apiJson(await fetch(`/api/banking/drafts/${d.id}`, { method: "DELETE" }));
                          await load();
                        }, "הטיוטה בוטלה")
                      }
                    >
                      ביטול
                    </BusyButton>
                  )}
                </Can>
              </div>
            </div>
          ))}
        </div>
      </div>
      <form className="card space-y-3 p-4" onSubmit={onSubmit}>
        <h2 className="font-medium">{requestLabel ? "טיוטה מהבקשה" : writeMode === "live" ? "טיוטה בודדת" : "טיוטה בודדת (מדומה)"}</h2>
        {requestLabel && <p className="text-sm text-[var(--muted)]">{requestLabel}</p>}
        <select className="w-full rounded-xl border p-2" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
          {accounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.labelHe}
            </option>
          ))}
        </select>
        <input required placeholder="שם מוטב" value={beneficiary} onChange={(e) => setBeneficiary(e.target.value)} className="w-full rounded-xl border p-2" />
        <div className="grid grid-cols-3 gap-2">
          <input required placeholder="בנק 2 ספרות" value={bank} onChange={(e) => setBank(e.target.value)} className="rounded-xl border p-2" />
          <input required placeholder="סניף" value={branch} onChange={(e) => setBranch(e.target.value)} className="rounded-xl border p-2" />
          <input required placeholder="חשבון" value={account} onChange={(e) => setAccount(e.target.value)} className="rounded-xl border p-2" />
        </div>
        <input required placeholder="סכום" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-xl border p-2" />
        <label className="block text-sm text-[var(--muted)]">
          תאריך העברה
          <input type="date" required value={transferDate} onChange={(e) => setTransferDate(e.target.value)} className="mt-1 w-full rounded-xl border p-2 text-[var(--ink)]" />
        </label>
        <input placeholder="הערה לבנק" value={comment} onChange={(e) => setComment(e.target.value)} className="w-full rounded-xl border p-2" />
        <SubmitButton pending={save.pending} className="w-full">
          {writeMode === "live" ? "שלח טיוטה לבנק" : "הכן טיוטה מדומה"}
        </SubmitButton>
        <ActionNotice notice={save.notice} error={save.error} />
      </form>
    </div>
  );
}
