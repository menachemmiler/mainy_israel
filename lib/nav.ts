import type { DomainCode } from "@prisma/client";
import { can } from "@/lib/rbac/engine";
import type { AuthPrincipal } from "@/lib/rbac/types";

export type NavChild = {
  href: string;
  label: string;
  domain?: DomainCode;
};

export type NavItem = {
  href: string;
  label: string;
  domain: DomainCode;
  children?: NavChild[];
  match?: string[];
  pin?: "end";
};

/**
 * ניווט לפי החלטת מנהל הכספים (24 בנובמבר 2026):
 * שש כניסות קבועות, והגדרות וחיבורים בתחתית.
 * המסכים והתהליכים מהאפיון הקודם נשמרים כילדים בתוך התחומים.
 */
export const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "העבודה שלי",
    domain: "ORGANIZATION",
    children: [
      { href: "/tasks", label: "תיבת משימות", domain: "TASK" },
      { href: "/communications", label: "תקשורת", domain: "COMMUNICATION" },
    ],
    match: ["/tasks", "/communications"],
  },
  {
    href: "/finance",
    label: "כספים ותזרים",
    domain: "BANK",
    match: [
      "/finance",
      "/payments",
      "/payroll",
      "/budget",
      "/banking",
      "/banking/movements",
      "/banking/matching",
      "/banking/drafts",
      "/banking/checks",
      "/banking/cashflow",
      "/banking/check",
    ],
    children: [
      { href: "/payments", label: "בקשות", domain: "PAYMENT_REQUEST" },
      { href: "/banking", label: "חשבונות ויתרות", domain: "BANK" },
      { href: "/banking/check", label: "נתונים מהבנק בדיקה", domain: "BANK" },
      { href: "/banking/movements", label: "תנועות", domain: "BANK" },
      { href: "/banking/matching", label: "התאמות", domain: "BANK" },
      { href: "/banking/drafts", label: "טיוטות העברה", domain: "BANK" },
      { href: "/banking/checks", label: "צ׳קים", domain: "BANK" },
      { href: "/banking/cashflow", label: "תזרים", domain: "CASHFLOW" },
      { href: "/payroll", label: "שכר וקבועים", domain: "PAYROLL" },
      { href: "/budget", label: "תקציב", domain: "BUDGET" },
    ],
  },
  { href: "/projects", label: "פרויקטים", domain: "PROJECT" },
  {
    href: "/fundraising",
    label: "גיוס ותורמים",
    domain: "DONOR",
    children: [
      { href: "/contacts", label: "אלפון", domain: "CONTACT" },
      { href: "/fundraising", label: "תורמים והתחייבויות" },
      { href: "/fundraising/recurring", label: "הוראות קבע" },
      { href: "/tasks", label: "משימות גבייה", domain: "TASK" },
    ],
  },
  {
    href: "/contacts",
    label: "אנשים וספקים",
    domain: "CONTACT",
    match: ["/contacts", "/vendors", "/travel"],
    children: [
      { href: "/contacts", label: "אנשי קשר / אלפון" },
      { href: "/vendors", label: "ספקים", domain: "VENDOR" },
      { href: "/travel", label: "נסיעות", domain: "VENDOR" },
    ],
  },
  { href: "/reports", label: "דוחות", domain: "REPORT" },
  {
    href: "/settings",
    label: "הגדרות",
    domain: "SETTINGS",
    pin: "end",
    match: ["/settings", "/banking/connections"],
    children: [
      { href: "/settings/access", label: "מה המשתמש יראה" },
      { href: "/settings/organization", label: "ארגון ומבנה", domain: "ORGANIZATION" },
      { href: "/settings/connections", label: "חיבורי בנק", domain: "INTEGRATION" },
    ],
  },
];

function canRead(principal: AuthPrincipal, domain: DomainCode) {
  if (domain === "SETTINGS") {
    return can(principal, "READ", "SETTINGS") || can(principal, "MANAGE_CONNECTION", "INTEGRATION");
  }
  if (domain === "INTEGRATION") {
    return can(principal, "READ", "INTEGRATION") || can(principal, "MANAGE_CONNECTION", "INTEGRATION");
  }
  return can(principal, "READ", domain);
}

export function navFor(principal: AuthPrincipal): NavItem[] {
  return NAV_ITEMS.map((item) => {
    const children = (item.children ?? []).filter((child) =>
      canRead(principal, child.domain ?? item.domain),
    );
    return { ...item, children };
  }).filter((item) => {
    if (item.href === "/") return true;
    if (item.children.length > 0) return true;
    return canRead(principal, item.domain);
  });
}

export function navItemCovers(pathname: string, item: NavItem) {
  const paths = [item.href, ...(item.match ?? [])];
  return paths.some((p) => {
    if (p === "/") return pathname === "/";
    if (p === "/banking") return pathname === "/banking";
    return pathname === p || pathname.startsWith(`${p}/`);
  });
}
