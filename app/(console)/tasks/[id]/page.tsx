"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/ui/PageHeader";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Money } from "@/components/ui/Money";
import { PageLoading } from "@/components/ui/PageLoading";
import { ActionNotice, BusyButton, SubmitButton } from "@/components/ui/SubmitButton";
import { apiJson, useBusy } from "@/lib/client/busy";

type Task = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  result: string | null;
  version: number;
  amount: string | null;
  currency: string;
  contact?: { displayName: string } | null;
  events: { id: string; kind: string; note: string | null; createdAt: string }[];
};

export default function TaskDetailPage() {
  const params = useParams<{ id: string }>();
  const [task, setTask] = useState<Task | null>(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState("");
  const save = useBusy();

  async function load() {
    const res = await fetch(`/api/tasks/${params.id}`);
    const data = await res.json();
    setTask(data.item);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  async function closeTask() {
    if (!task) return;
    await save.busy(async () => {
      await apiJson(
        await fetch(`/api/tasks/${task.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "DONE", note, result: note || "טופל", version: task.version }),
        }),
      );
      setMessage("המשימה נסגרה. מצב החיוב לא השתנה.");
      await load();
    }, "טופל");
  }

  if (!task) return <PageLoading variant="detail" />;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div>
        <PageHeader
          title={task.title}
          actions={
            <div className="flex gap-2">
              <BusyButton pending={save.pending} className="rounded-xl bg-[var(--brand)] px-4 py-2 text-white" onClick={closeTask}>
                סמן טופל
              </BusyButton>
              <BusyButton
                pending={save.pending}
                className="rounded-xl border border-[var(--line)] px-4 py-2"
                onClick={() => {
                  if (!task) return;
                  save.busy(async () => {
                    await apiJson(await fetch(`/api/tasks/${task.id}`, { method: "DELETE" }));
                    await load();
                  }, "המשימה בוטלה");
                }}
              >
                ביטול
              </BusyButton>
            </div>
          }
        />
        <div className="card space-y-3 p-4">
          <StatusBadge status={task.status} />
          <p>{task.description}</p>
          <form
            className="grid gap-2 md:grid-cols-[1fr_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              save.busy(async () => {
                await apiJson(
                  await fetch(`/api/tasks/${task.id}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ title: form.get("title"), version: task.version }),
                  }),
                );
                await load();
              }, "הכותרת עודכנה");
            }}
          >
            <input name="title" required defaultValue={task.title} key={`${task.id}-${task.version}`} className="rounded-xl border p-2" />
            <SubmitButton pending={save.pending}>שמירת כותרת</SubmitButton>
          </form>
          <ActionNotice notice={save.notice} error={save.error} />
          <p>
            תורם/ספק: {task.contact?.displayName ?? "—"} · סכום: <Money value={task.amount} currency={task.currency} />
          </p>
          <label className="block text-sm">
            מה נעשה ומה סוכם
            <textarea className="mt-1 w-full rounded-xl border p-2" value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          {message && <p className="text-sm text-[var(--ok)]">{message}</p>}
        </div>
      </div>
      <aside className="card p-4">
        <h2 className="mb-2 font-medium">היסטוריה</h2>
        <ul className="space-y-2 text-sm">
          {task.events.map((e) => (
            <li key={e.id}>
              <div className="text-[var(--muted)]">{e.kind}</div>
              <div>{e.note}</div>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
