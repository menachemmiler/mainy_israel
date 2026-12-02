"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Money } from "@/components/ui/Money";
import { formatDateTimeHe } from "@/lib/dates";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { PageLoading } from "@/components/ui/PageLoading";
import { useCan } from "@/components/auth/AuthContext";
import { BankSourcedNote } from "@/components/ui/BankSourcedNote";

type QueueItem = {
  id: string;
  tabs: string[];
  title: string;
  detail: string;
  amount: string | null;
  action: string;
  href: string;
};

type HomeData = {
  bankSyncedAt: string | null;
  bankConnected: boolean;
  balances: { id: string; labelHe: string; currency: string; currentBalance: string | null }[];
  openTasks: number;
  overdueTasks: number;
  pendingCollections: number;
  awaitingMine: number;
  missingOthers: number;
  awaitingUpdate: number;
  drafts: { id: string; status: string; amount: string; listName: string | null }[];
  queue: QueueItem[];
  showOthers?: boolean;
  needsMe?: number;
};

const TABS = [
  ["mine", "פתוחות שלי"],
  ["today", "היום"],
  ["overdue", "באיחור"],
  ["all", "כל הצוות"],
] as const;

export default function HomePage() {
  const can = useCan();
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<(typeof TABS)[number][0]>("mine");
  const seesBank = can("READ", "BANK");
  const seesTasks = can("READ", "TASK");
  const seesDonors = can("READ", "DONOR");
  const seesProjects = can("READ", "PROJECT");
  const seesPayroll = can("READ", "PAYROLL");
  const seesPayments = can("READ", "PAYMENT_REQUEST");
  const submitsPayments = can("CREATE", "PAYMENT_REQUEST");
  const approvesPayments = can("APPROVE", "PAYMENT_REQUEST");
  const hasWork = seesBank || seesTasks || seesDonors || seesProjects || seesPayroll || seesPayments;

  useEffect(() => {
    fetch("/api/home")
      .then((r) => r.json())
      .then((d) => (d.error ? setError(d.error) : setData(d)))
      .catch(() => setError("לא ניתן לטעון את העבודה שלי"));
  }, []);

  if (!data && !error) {
    return <PageLoading title="העבודה שלי" variant="dashboard" />;
  }

  const rows = (data?.queue ?? []).filter((row) => row.tabs.includes(tab));
  const tabs = TABS.filter(([id]) => data?.showOthers !== false || id !== "all");
  const showCounters =
    approvesPayments || (submitsPayments && !approvesPayments) || (seesTasks && data?.showOthers !== false) || seesBank;
  const showTiles = seesBank || (seesProjects && !seesBank) || seesPayroll || seesTasks || seesDonors;

  return (
    <div>
      <PageHeader
        title="העבודה שלי"
        actions={
          <div className="flex flex-wrap gap-2">
            {submitsPayments && (
              <Link href="/payments" className="rounded-xl bg-[var(--brand)] px-4 py-2 text-sm text-white">
                בקשה חדשה
              </Link>
            )}
            {can("CREATE", "PROJECT") && !seesBank && (
              <Link href="/projects" className="rounded-xl border border-[var(--brand)] px-4 py-2 text-sm text-[var(--brand)]">
                עלות צפויה
              </Link>
            )}
            {can("CREATE", "DONOR") && !approvesPayments && (
              <Link href="/fundraising" className="rounded-xl bg-[var(--brand)] px-4 py-2 text-sm text-white">
                התחייבות חדשה
              </Link>
            )}
            {can("CREATE", "TASK") && !submitsPayments && !seesBank && !can("CREATE", "DONOR") && (
              <Link href="/tasks" className="rounded-xl bg-[var(--brand)] px-4 py-2 text-sm text-white">
                משימה חדשה
              </Link>
            )}
          </div>
        }
        filters={
          seesBank ? (
            <p className="text-sm text-[var(--muted)]">
              עדכון בנק אחרון: {data?.bankSyncedAt ? formatDateTimeHe(data.bankSyncedAt) : "טרם סונכרן"}
            </p>
          ) : null
        }
      />
      {error && <p className="text-[var(--danger)]">{error}</p>}
      {!hasWork && (
        <p className="text-sm text-[var(--muted)]">אין כרטיסי עבודה בתחום שלך. התפריט מציג את המסכים שמותרים לך.</p>
      )}
      {seesBank && !data?.bankConnected && (
        <BankSourcedNote>
          יתרות ותנועות יופיעו כאן אחרי חיבור פאגי בהגדרות. התור למטה מגיע ממשימות ובקשות במסד.
        </BankSourcedNote>
      )}

      {showCounters && <div className="grid gap-3 md:grid-cols-3">
        {approvesPayments && (
          <Counter value={data?.awaitingMine ?? 0} label="ממתינות להחלטה שלי" href="/payments" />
        )}
        {submitsPayments && !approvesPayments && (
          <Counter value={data?.needsMe ?? 0} label="נדרש ממני" href="/payments" />
        )}
        {seesTasks && data?.showOthers !== false && (
          <Counter value={data?.missingOthers ?? 0} label="חסרים פרטים מאחרים" href="/tasks" />
        )}
        {seesBank && <Counter value={data?.awaitingUpdate ?? 0} label="טיוטות ממתינות" href="/banking/drafts" />}
      </div>}

      {showTiles && <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {seesBank && (
          <Tile href="/banking" title="יתרות">
            {(data?.balances ?? []).length === 0 && <p className="text-sm text-[var(--muted)]">אין חשבונות מוגדרים</p>}
            {data?.balances.map((b) => (
              <div key={b.id} className="flex justify-between text-sm">
                <span>{b.labelHe}</span>
                <Money value={b.currentBalance} currency={b.currency} />
              </div>
            ))}
          </Tile>
        )}
        {seesProjects && !seesBank && <Tile href="/projects" title="פרויקטים" />}
        {seesPayroll && <Tile href="/payroll" title="שכר וקבועים" />}
        {seesTasks && <Tile href="/tasks" title="משימות פתוחות" value={data?.openTasks} />}
        {seesTasks && <Tile href="/tasks?tab=open" title="באיחור" value={data?.overdueTasks} tone="danger" />}
        {seesDonors && <Tile href="/fundraising" title="גבייה ממתינה" value={data?.pendingCollections} />}
      </div>}

      {hasWork && <section className="card mt-6 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-medium">מה דורש טיפול עכשיו</h2>
          <div className="flex flex-wrap gap-2 text-sm">
            {tabs.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={tab === id ? "text-[var(--brand)] underline" : "text-[var(--muted)]"}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {rows.length === 0 && (
          <p className="text-sm text-[var(--muted)]">אין פעולות שמועדן הגיע בלשונית זו.</p>
        )}
        <div className="divide-y divide-[var(--line)]">
          {rows.map((row) => (
            <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <div className="font-medium">{row.title}</div>
                <div className="text-sm text-[var(--muted)]">
                  {row.amount ? (
                    <>
                      <Money value={row.amount} /> · {row.detail}
                    </>
                  ) : (
                    row.detail
                  )}
                </div>
              </div>
              <Link href={row.href} className="rounded-xl bg-[var(--brand)] px-4 py-2 text-sm text-white">
                {row.action}
              </Link>
            </div>
          ))}
        </div>
      </section>}

      {seesBank && <section className="mt-6">
        <h2 className="mb-3 text-lg font-medium">אצוות וטיוטות בנק</h2>
        <div className="card divide-y divide-[var(--line)]">
          {(data?.drafts ?? []).length === 0 && <p className="p-4 text-sm text-[var(--muted)]">אין טיוטות פתוחות</p>}
          {data?.drafts.map((d) => (
            <Link key={d.id} href="/banking/drafts" className="flex items-center justify-between p-4">
              <span>{d.listName ?? "העברה בודדת"}</span>
              <span className="flex items-center gap-3">
                <Money value={d.amount} />
                <StatusBadge status={d.status} />
              </span>
            </Link>
          ))}
        </div>
      </section>}
    </div>
  );
}

function Counter({ value, label, href }: { value: number; label: string; href: string }) {
  return (
    <Link href={href} className="card block p-4 text-center">
      <div className="text-3xl font-semibold">{value}</div>
      <div className="mt-1 text-sm text-[var(--muted)]">{label}</div>
    </Link>
  );
}

function Tile({
  title,
  href,
  value,
  children,
  tone,
}: {
  title: string;
  href: string;
  value?: number;
  children?: ReactNode;
  tone?: "danger";
}) {
  return (
    <Link href={href} className="card block p-4">
      <div className="mb-2 text-sm text-[var(--muted)]">{title}</div>
      {value != null && (
        <div className={`text-2xl font-semibold ${tone === "danger" ? "text-[var(--danger)]" : ""}`}>{value}</div>
      )}
      <div className="space-y-1">{children}</div>
    </Link>
  );
}
