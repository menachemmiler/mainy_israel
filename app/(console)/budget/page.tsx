"use client";

import { useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Money } from "@/components/ui/Money";
import { PageLoading } from "@/components/ui/PageLoading";
import { Can } from "@/components/auth/AuthContext";
import { ActionNotice, BusyButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";
import { ScreenDivisionFilter } from "@/components/ui/DivisionFilter";

type Project = { id: string; nameHe: string; budget: string; expectedCost: string; divisionId: string | null };

export default function BudgetPage() {
  const [items, setItems] = useState<Project[]>([]);
  const [divisionFilter, setDivisionFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const save = useBusy();

  function load() {
    fetch("/api/projects")
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  const visible = divisionFilter ? items.filter((p) => p.divisionId === divisionFilter) : items;

  if (loading) return <PageLoading title="תקציב" variant="table" />;

  return (
    <div>
      <PageHeader title="תקציב" filters={<ScreenDivisionFilter value={divisionFilter} onChange={setDivisionFilter} />} />
      <div className="mb-3">
        <ActionNotice notice={save.notice} error={save.error} />
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-[var(--muted)]">
            <tr>
              <th className="p-3 text-right">פרויקט</th>
              <th className="p-3 text-right">תקציב</th>
              <th className="p-3 text-right">עלות צפויה</th>
              <th className="p-3 text-right"></th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <tr key={p.id} className="border-t border-[var(--line)]">
                <td className="p-3">{p.nameHe}</td>
                <td className="p-3">
                  <Money value={p.budget} />
                </td>
                <td className="p-3">
                  <Money value={p.expectedCost} />
                </td>
                <td className="p-3">
                  <Can action="UPDATE" domain="PROJECT">
                    <BusyButton
                      pending={save.pending}
                      pendingLabel="שומר…"
                      className="text-[var(--brand)] underline"
                      onClick={() => {
                        const next = window.prompt("תקציב מעודכן", p.budget);
                        if (!next) return;
                        save.busy(async () => {
                          await apiJson(
                            await fetch(`/api/projects/${p.id}`, {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ budgetAmount: next }),
                            }),
                          );
                          load();
                        }, "התקציב עודכן");
                      }}
                    >
                      עריכה
                    </BusyButton>
                  </Can>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
