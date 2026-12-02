"use client";

import { useEffect, useState } from "react";

export type OrgDivision = { id: string; code: string; nameHe: string };

export function useDivisions() {
  const [divisions, setDivisions] = useState<OrgDivision[]>([]);

  useEffect(() => {
    fetch("/api/lookups")
      .then((r) => r.json())
      .then((d) => setDivisions(d.divisions ?? []))
      .catch(() => setDivisions([]));
  }, []);

  return divisions;
}

export function ScreenDivisionFilter({
  value,
  onChange,
  divisions,
}: {
  value: string;
  onChange: (id: string) => void;
  divisions?: OrgDivision[];
}) {
  const loaded = useDivisions();
  const options = divisions ?? loaded;
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-[var(--muted)]">סינון לפי אגף</span>
      <select
        className="rounded-xl border border-[var(--line)] bg-white px-2 py-1.5"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label="סינון לפי אגף במסך זה"
      >
        <option value="">כל האגפים</option>
        {options.map((d) => (
          <option key={d.id} value={d.id}>
            {d.nameHe}
          </option>
        ))}
      </select>
    </label>
  );
}
