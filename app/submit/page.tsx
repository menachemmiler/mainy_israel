"use client";

import { FormEvent, useMemo, useRef, useState } from "react";
import { bankLabel, normalizeIsraeliAccount, searchBanks } from "@/lib/payments/israeli-bank";

export default function SubmitPaymentPage() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [number, setNumber] = useState("");
  const [bank, setBank] = useState("");
  const [branch, setBranch] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [bankOpen, setBankOpen] = useState(false);
  const [invoice, setInvoice] = useState<File | null>(null);
  const [confirmWithoutInvoice, setConfirmWithoutInvoice] = useState(false);
  const invoiceInput = useRef<HTMLInputElement>(null);
  const banks = useMemo(() => searchBanks(bank), [bank]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const account = normalizeIsraeliAccount({ bank, branch, account: accountNumber });
    if ("error" in account) {
      setError(account.error);
      setConfirmWithoutInvoice(false);
      return;
    }
    if (!invoice && !confirmWithoutInvoice) {
      setConfirmWithoutInvoice(true);
      return;
    }
    setPending(true);
    const body = new FormData(event.currentTarget);
    body.set("bankName", account.label);
    body.set("branch", account.branch);
    body.set("accountNumber", account.account);
    if (invoice) body.set("invoice", invoice);
    try {
      const response = await fetch("/api/public/payment-requests", {
        method: "POST",
        body,
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error ?? "לא ניתן לשלוח את הבקשה");
        return;
      }
      setNumber(data.number || "התקבלה");
    } catch {
      setError("לא ניתן לשלוח את הבקשה");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto min-h-dvh max-w-lg px-4 py-8">
      <p className="text-sm text-[var(--brand)]">מעייני ישראל</p>
      <h1 className="mt-1 text-2xl font-semibold">בקשת תשלום</h1>
      <p className="mt-2 text-sm text-[var(--muted)]">
        אין צורך בסיסמה. מלאו את הפרטים וצרפו חשבונית. הבקשה תגיע למי שמאשר תשלומים בעמותה.
      </p>

      {number ? (
        <section className="card mt-6 space-y-2 p-5">
          <h2 className="text-lg font-medium">הבקשה התקבלה</h2>
          <p>מספר הבקשה: {number}</p>
          <p className="text-sm text-[var(--muted)]">אפשר לשמור את המספר. אין צורך להיכנס לאתר שוב.</p>
        </section>
      ) : (
        <form className="card mt-6 space-y-3 p-5" onSubmit={onSubmit}>
          <label className="block text-sm">
            שם
            <input name="name" required className="mt-1 w-full rounded-xl border p-2" />
          </label>
          <label className="block text-sm">
            מייל
            <input name="email" type="email" required className="mt-1 w-full rounded-xl border p-2" />
          </label>
          <label className="block text-sm">
            על מה התשלום
            <input name="title" required placeholder="למשל הסעה לאירוע" className="mt-1 w-full rounded-xl border p-2" />
          </label>
          <label className="block text-sm">
            סכום בש״ח
            <input name="amount" required inputMode="decimal" placeholder="4200" className="mt-1 w-full rounded-xl border p-2" />
          </label>
          <fieldset className="space-y-3 rounded-xl border border-[var(--line)] p-3">
            <legend className="px-1 text-sm">חשבון שאליו להעביר</legend>
            <label className="block text-sm">
              שם בעל החשבון
              <input name="accountHolder" required className="mt-1 w-full rounded-xl border p-2" />
            </label>
            <label className="relative block text-sm">
              בנק
              <input
                name="bankName"
                required
                value={bank}
                autoComplete="off"
                placeholder="שם או קוד, למשל הפועלים או 12"
                className="mt-1 w-full rounded-xl border p-2"
                onChange={(event) => {
                  setBank(event.target.value);
                  setBankOpen(true);
                }}
                onFocus={() => setBankOpen(true)}
                onBlur={() => setTimeout(() => setBankOpen(false), 150)}
              />
              {bankOpen && banks.length > 0 && (
                <ul className="absolute z-10 mt-1 max-h-52 w-full overflow-y-auto rounded-xl border border-[var(--line)] bg-white shadow-lg">
                  {banks.map((item) => (
                    <li key={item.code}>
                      <button
                        type="button"
                        className="block w-full px-3 py-2 text-right text-sm hover:bg-[var(--bg)]"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          setBank(bankLabel(item));
                          setBankOpen(false);
                        }}
                      >
                        {bankLabel(item)}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm">
                סניף
                <input
                  name="branch"
                  required
                  inputMode="numeric"
                  value={branch}
                  placeholder="800"
                  className="mt-1 w-full rounded-xl border p-2"
                  onChange={(event) => setBranch(event.target.value.replace(/\D/g, "").slice(0, 3))}
                />
              </label>
              <label className="block text-sm">
                מספר חשבון
                <input
                  name="accountNumber"
                  required
                  inputMode="numeric"
                  value={accountNumber}
                  placeholder="123456"
                  className="mt-1 w-full rounded-xl border p-2"
                  onChange={(event) => setAccountNumber(event.target.value.replace(/\D/g, "").slice(0, 10))}
                />
              </label>
            </div>
          </fieldset>
          <div>
            <input
              ref={invoiceInput}
              name="invoice"
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => {
                setInvoice(event.target.files?.[0] ?? null);
                setConfirmWithoutInvoice(false);
              }}
            />
            <button
              type="button"
              className="w-full rounded-xl border border-[var(--brand)] bg-white px-4 py-2 text-sm font-medium text-[var(--brand)]"
              onClick={() => invoiceInput.current?.click()}
            >
              {invoice ? "החלפת חשבונית" : "העלאת חשבונית"}
            </button>
            <p className="mt-1 text-xs text-[var(--muted)]">
              {invoice ? invoice.name : "PDF או צילום. אפשר גם לשלוח בלי קובץ."}
            </p>
          </div>
          <input name="companySite" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
          {confirmWithoutInvoice && (
            <div className="rounded-xl border border-[var(--danger)] bg-white p-3 text-sm">
              <p>שים לב, לא צורפה חשבונית. ברצונך לשלוח בכל זאת?</p>
              <div className="mt-3 flex gap-2">
                <button type="submit" disabled={pending} className="rounded-xl bg-[var(--brand)] px-3 py-2 text-white disabled:opacity-60">
                  שליחה בכל זאת
                </button>
                <button
                  type="button"
                  className="rounded-xl border border-[var(--line)] px-3 py-2"
                  onClick={() => {
                    setConfirmWithoutInvoice(false);
                    invoiceInput.current?.click();
                  }}
                >
                  העלאת חשבונית
                </button>
              </div>
            </div>
          )}
          {error && <p className="text-sm text-[var(--danger)]">{error}</p>}
          {!confirmWithoutInvoice && (
            <button type="submit" disabled={pending} className="w-full rounded-xl bg-[var(--brand)] px-4 py-2 text-white disabled:opacity-60">
              {pending ? "שולח…" : "שליחת בקשה"}
            </button>
          )}
        </form>
      )}
    </main>
  );
}
