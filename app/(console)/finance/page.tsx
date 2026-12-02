import Link from "next/link";
import { PageHeader } from "@/components/ui/PageHeader";

const AREAS = [
  { href: "/payments", title: "בקשות", spec: "כל תשלום מגיע לאישור מנהל הכספים" },
  { href: "/banking", title: "חשבונות ויתרות", spec: "יתרה מאומתת עם מועד חתך" },
  { href: "/banking/check", title: "נתונים מהבנק בדיקה", spec: "מה הבנק החזיר בקריאה האחרונה" },
  { href: "/banking/movements", title: "תנועות", spec: "שליפת עו״ש ומט״ח מפאגי" },
  { href: "/banking/matching", title: "התאמות", spec: "תנועת בנק מול רשומה תפעולית" },
  { href: "/banking/drafts", title: "טיוטות העברה", spec: "B01 · שידור mock עד אישור" },
  { href: "/banking/checks", title: "צ׳קים", spec: "B03 פנקס צ׳קים" },
  { href: "/banking/cashflow", title: "תזרים", spec: "סעיף 7 · מועד נפרד מטיוטת בנק" },
  { href: "/payroll", title: "שכר וקבועים", spec: "מחזור שכר בהרשאה ייעודית" },
  { href: "/budget", title: "תקציב", spec: "שנתי וחודשי ויעדי מימון" },
];

export default function FinanceHubPage() {
  return (
    <div>
      <PageHeader title="כספים ותזרים" />
      <p className="mb-4 text-sm text-[var(--muted)]">
        תחום אחד לבקשות, בנק, תזרים, שכר ותקציב — כפי שחידד מנהל הכספים בנובמבר 2026. החתימה הסופית נשארת בבנק.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {AREAS.map((area) => (
          <Link key={area.href} href={area.href} className="card block p-4 hover:border-[var(--brand)]">
            <div className="font-medium">{area.title}</div>
            <div className="mt-1 text-xs text-[var(--brand)]">{area.spec}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
