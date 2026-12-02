"use client";

import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";
import { Can } from "@/components/auth/AuthContext";

const CARDS = [
  {
    href: "/settings/access",
    title: "מה המשתמש יראה",
    spec: "מטריצת תחום ופעולה לפי זהות",
    domain: "SETTINGS" as const,
  },
  {
    href: "/settings/organization",
    title: "ארגון ומבנה",
    spec: "אגפים, סניפים, קרנות ומסעות",
    domain: "ORGANIZATION" as const,
  },
  {
    href: "/settings/connections",
    title: "חיבורי בנק",
    spec: "OAuth לפאגי · לא ניהול שוטף",
    domain: "INTEGRATION" as const,
  },
];

export default function SettingsHubPage() {
  return (
    <div>
      <PageHeader title="הגדרות" />
      <p className="mb-4 text-sm text-[var(--muted)]">
        כאן נמצא כל מה שאינו עבודה יומית: הרשאות, מבנה הארגון וחיבור לבנק. כספים, משימות וכרטיסים נשארים בתפריט הראשי.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {CARDS.map((card) => (
          <Can key={card.href} action="READ" domain={card.domain}>
            <Link href={card.href} className="card block p-4 hover:border-[var(--brand)]">
              <div className="font-medium">{card.title}</div>
              <div className="mt-1 text-xs text-[var(--brand)]">{card.spec}</div>
            </Link>
          </Can>
        ))}
      </div>
    </div>
  );
}
