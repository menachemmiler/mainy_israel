import { FibiClient } from "../client";
import { parseActionCode, sortMultiCurrency } from "../parsers/transaction-codes";
import type { AccountTransactionsQuery, AccountTransactionsResult, FibiTransaction } from "../types";

function asArray(raw: unknown): FibiTransaction[] {
  if (Array.isArray(raw)) return raw as FibiTransaction[];
  if (raw && typeof raw === "object") {
    const rec = raw as Record<string, unknown>;
    for (const key of ["transactions", "accountTransactions", "items", "data"]) {
      if (Array.isArray(rec[key])) return rec[key] as FibiTransaction[];
    }
    for (const value of Object.values(rec)) {
      if (Array.isArray(value)) return value as FibiTransaction[];
    }
  }
  return [];
}

function textOf(value: unknown): string | undefined {
  if (value == null || value === "") return undefined;
  return String(value);
}

/** Spec «קבלת תנועות»: path holds branch and account, dates stay yyyy-mm-dd. */
export function accountTransactionsPath(branch: string, account: string) {
  return `/accountTransactions/branch/${encodeURIComponent(branch)}/account/${encodeURIComponent(account)}`;
}

function normalizeTransaction(tx: FibiTransaction): FibiTransaction {
  const code = textOf(tx.code1) ?? textOf(tx.actionCode);
  const description =
    textOf(tx.actionFullDescriptionHeb) ?? textOf(tx.actionDescriptionHeb) ?? textOf(tx.description);
  return {
    ...tx,
    actionCode: code,
    description,
    reference: textOf(tx.referenceNumber) ?? textOf(tx.reference),
  };
}

function balanceFromRows(
  rows: FibiTransaction[],
  field: "openingBalance" | "closingBalance",
  flag: "openingSwitch" | "closingSwitch",
) {
  const withValue = rows.filter((row) => row[field] != null && row[field] !== "");
  const flagged = withValue.filter((row) => textOf(row[flag]) === "1");
  const source = flagged.length ? flagged : withValue;
  const chosen = field === "openingBalance" ? source[0] : source[source.length - 1];
  return chosen ? textOf(chosen[field]) : undefined;
}

/** Banker catalog example: DD.MM.YYYY and NIS. */
export function toFibiDate(value: string): string {
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(value)) return value;
  const iso = value.slice(0, 10);
  const [year, month, day] = iso.split("-");
  if (year && month && day) return `${day}.${month}.${year}`;
  return value;
}

export function toFibiCurrency(currency?: string): string | undefined {
  if (!currency) return undefined;
  return currency === "ILS" ? "NIS" : currency;
}

export async function getAccountTransactions(
  client: FibiClient,
  accessToken: string,
  query: AccountTransactionsQuery,
): Promise<AccountTransactionsResult> {
  const raw = await client.request<unknown>({
    method: "GET",
    path: accountTransactionsPath(query.branch, query.account),
    accessToken,
    query: {
      fromDate: query.fromDate.slice(0, 10),
      toDate: query.toDate.slice(0, 10),
      accountType: query.accountType,
      currencyIso: query.currencyIso,
    },
  });

  const transactions = sortMultiCurrency(
    asArray(raw).map((tx) => {
      const normalized = normalizeTransaction(tx);
      const parsed = parseActionCode(normalized.actionCode ?? normalized.actionType);
      return {
        ...normalized,
        actionCode: parsed.code,
        description: normalized.description ?? parsed.labelHe,
        _parsed: parsed,
      };
    }),
  );

  const rec = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    transactions,
    openingBalance: textOf(rec.openingBalance) ?? balanceFromRows(transactions, "openingBalance", "openingSwitch"),
    closingBalance: textOf(rec.closingBalance) ?? balanceFromRows(transactions, "closingBalance", "closingSwitch"),
    currency: query.currencyIso ?? (typeof rec.currency === "string" ? rec.currency : undefined),
    raw,
  };
}
