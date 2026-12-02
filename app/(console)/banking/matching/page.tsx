"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Money } from "@/components/ui/Money";
import { PageLoading } from "@/components/ui/PageLoading";
import { BankSourcedNote } from "@/components/ui/BankSourcedNote";

type Movement = { id: string; description: string | null; amount: string; beneficiaryName: string | null };
type Payment = { id: string; number: string; title: string; amount: string };

export default function MatchingPage() {
  const [movements, setMovements] = useState<Movement[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetch("/api/banking/movements"), fetch("/api/payments")])
      .then(async ([m, p]) => {
        setMovements((await m.json()).items ?? []);
        setPayments((await p.json()).items ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoading title="התאמות בנק" variant="table" />;

  return (
    <div>
      <PageHeader title="התאמות בנק" />
      <BankSourcedNote>
        צד הבנק יתמלא אחרי סנכרון תנועות. צד תפעולי מגיע מבקשות במסד. אין CRUD על תנועת בנק.
      </BankSourcedNote>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4">
          <h2 className="mb-3 font-medium">תנועות בנק</h2>
          {movements.length === 0 && <p className="text-sm text-[var(--muted)]">אין תנועות — הבנק עדיין לא מחובר.</p>}
          {movements.map((m) => (
            <div key={m.id} className="flex justify-between border-t border-[var(--line)] py-2 text-sm">
              <span>{m.description ?? m.beneficiaryName}</span>
              <Money value={m.amount} />
            </div>
          ))}
        </div>
        <div className="card p-4">
          <h2 className="mb-3 font-medium">בקשות תפעוליות</h2>
          {payments.map((p) => (
            <div key={p.id} className="flex justify-between border-t border-[var(--line)] py-2 text-sm">
              <span>
                {p.number} · {p.title}
              </span>
              <Money value={p.amount} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
