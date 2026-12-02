import { describe, expect, it } from "vitest";
import { normalizeIsraeliAccount, searchBanks } from "@/lib/payments/israeli-bank";

describe("israeli bank account", () => {
  it("completes a bank by name or code", () => {
    expect(searchBanks("פועל").map((bank) => bank.code)).toEqual(["12"]);
    expect(searchBanks("52").map((bank) => bank.code)).toEqual(["52"]);
    expect(searchBanks("פאגי").map((bank) => bank.code)).toEqual(["52"]);
  });

  it("accepts a known bank, a branch and a numeric account", () => {
    const result = normalizeIsraeliAccount({ bank: "הפועלים", branch: "12", account: "123456" });
    expect(result).toMatchObject({ label: "12 · בנק הפועלים", branch: "012", account: "123456" });
  });

  it("rejects a bank that is not in the list and non-numeric branch or account", () => {
    expect(normalizeIsraeliAccount({ bank: "בנק", branch: "800", account: "123456" })).toEqual({
      error: "בחרו בנק מהרשימה, לפי שם או קוד",
    });
    expect(normalizeIsraeliAccount({ bank: "12", branch: "סניף", account: "123456" })).toEqual({
      error: "מספר הסניף הוא עד 3 ספרות, למשל 800",
    });
    expect(normalizeIsraeliAccount({ bank: "12", branch: "800", account: "מספר חשבון" })).toEqual({
      error: "מספר החשבון הוא 4 עד 10 ספרות",
    });
  });
});
