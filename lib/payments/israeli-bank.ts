export type IsraeliBank = { code: string; name: string };

/** קודי בנק פעילים להעברה, לפי בנק ישראל. */
export const ISRAELI_BANKS: IsraeliBank[] = [
  { code: "04", name: "בנק יהב" },
  { code: "09", name: "בנק הדואר" },
  { code: "10", name: "בנק לאומי" },
  { code: "11", name: "בנק דיסקונט" },
  { code: "12", name: "בנק הפועלים" },
  { code: "14", name: "בנק אוצר החייל" },
  { code: "17", name: "בנק מרכנתיל דיסקונט" },
  { code: "18", name: "וואן זירו" },
  { code: "20", name: "בנק מזרחי טפחות" },
  { code: "22", name: "סיטיבנק" },
  { code: "23", name: "HSBC" },
  { code: "31", name: "הבנק הבינלאומי" },
  { code: "39", name: "SBI" },
  { code: "46", name: "בנק מסד" },
  { code: "52", name: "בנק פאג״י" },
  { code: "54", name: "בנק ירושלים" },
];

function fold(value: string) {
  return value.replace(/["'״׳]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

export function bankLabel(bank: IsraeliBank) {
  return `${bank.code} · ${bank.name}`;
}

export function searchBanks(query: string) {
  const q = fold(query);
  if (!q) return ISRAELI_BANKS;
  return ISRAELI_BANKS.filter((bank) => {
    const name = fold(bank.name);
    const label = fold(bankLabel(bank));
    return bank.code.startsWith(q) || name.includes(q) || label.includes(q);
  });
}

export function resolveBank(query: string): IsraeliBank | null {
  const q = fold(query);
  if (!q) return null;
  const byCode = ISRAELI_BANKS.find((bank) => bank.code === q || fold(bankLabel(bank)) === q);
  if (byCode) return byCode;
  const byName = ISRAELI_BANKS.filter((bank) => fold(bank.name) === q);
  if (byName.length === 1) return byName[0];
  const matches = searchBanks(query);
  return matches.length === 1 ? matches[0] : null;
}

export type NormalizedAccount = {
  bank: IsraeliBank;
  label: string;
  branch: string;
  account: string;
};

export function normalizeIsraeliAccount(input: {
  bank: string;
  branch: string;
  account: string;
}): NormalizedAccount | { error: string } {
  const bank = resolveBank(input.bank);
  if (!bank) return { error: "בחרו בנק מהרשימה, לפי שם או קוד" };

  const branchDigits = input.branch.replace(/\D/g, "");
  if (!/^\d{1,3}$/.test(branchDigits) || Number(branchDigits) === 0) {
    return { error: "מספר הסניף הוא עד 3 ספרות, למשל 800" };
  }

  const account = input.account.replace(/\D/g, "");
  if (!/^\d{4,10}$/.test(account) || /^0+$/.test(account)) {
    return { error: "מספר החשבון הוא 4 עד 10 ספרות" };
  }

  return {
    bank,
    label: bankLabel(bank),
    branch: branchDigits.padStart(3, "0"),
    account,
  };
}
