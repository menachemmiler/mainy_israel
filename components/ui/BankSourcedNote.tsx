export function BankSourcedNote({
  title = "נתונים מהבנק",
  children = "יתרות ותנועות יגיעו מפאגי אחרי חיבור. אין הזנה ידנית ואין פעולות CRUD על מידע בנקאי.",
}: {
  title?: string;
  children?: string;
}) {
  return (
    <div className="mb-4 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-4 text-sm">
      <div className="font-medium">{title}</div>
      <p className="mt-1 text-[var(--muted)]">{children}</p>
    </div>
  );
}
