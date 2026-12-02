"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";

type Snapshot = {
  contacts?: number;
  tasks?: number;
  payments?: number;
  commitments?: number;
};

export default function ReportsPage() {
  const [snap, setSnap] = useState<Snapshot>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetch("/api/contacts").then((r) => r.json()),
      fetch("/api/tasks?tab=open").then((r) => r.json()),
      fetch("/api/payments").then((r) => r.json()),
      fetch("/api/fundraising").then((r) => r.json()),
    ])
      .then(([contacts, tasks, payments, funds]) => {
        setSnap({
          contacts: (contacts.items ?? []).length,
          tasks: (tasks.items ?? []).length,
          payments: (payments.items ?? []).length,
          commitments: (funds.items ?? []).length,
        });
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <PageLoading title="דוחות" variant="cards" />;

  const rows = [
    ["כרטיסים באלפון", snap.contacts ?? 0],
    ["משימות פתוחות", snap.tasks ?? 0],
    ["בקשות תשלום", snap.payments ?? 0],
    ["התחייבויות גיוס", snap.commitments ?? 0],
  ];

  return (
    <div>
      <PageHeader title="דוחות" />
      <p className="mb-4 text-sm text-[var(--muted)]">המספרים מהמסד לפי הרשאה. ייצוא כפוף לפעולת EXPORT.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={String(label)} className="card p-4">
            <div className="text-sm text-[var(--muted)]">{label}</div>
            <div className="mt-1 text-2xl font-semibold">{value}</div>
          </div>
        ))}
      </div>
      <Can action="EXPORT" domain="REPORT">
        <button
          type="button"
          className="mt-4 rounded-xl bg-[var(--brand)] px-4 py-2 text-sm text-white"
          onClick={() => {
            const blob = new Blob([JSON.stringify(snap, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = "mayanei-report.json";
            a.click();
          }}
        >
          ייצוא תמצית
        </button>
      </Can>
    </div>
  );
}
