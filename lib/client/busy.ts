"use client";

import { useState } from "react";

export async function apiJson(res: Response) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data.error === "string" ? data.error : "הפעולה נכשלה");
  }
  return data;
}

export function useBusy() {
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  async function busy<T>(fn: () => Promise<T>, success = "נשמר"): Promise<T | undefined> {
    setPending(true);
    setError("");
    setNotice("");
    try {
      const result = await fn();
      setNotice(success);
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : "הפעולה נכשלה");
      return undefined;
    } finally {
      setPending(false);
    }
  }

  return { pending, notice, error, busy, setError, setNotice };
}
