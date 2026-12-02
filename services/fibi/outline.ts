const MAX_STRING = 120;
const MAX_KEYS = 30;
const MAX_DEPTH = 4;

/** Short shape of a bank payload: values stay, long secrets become a length note. */
export function outlineBankPayload(value: unknown, depth = 0): unknown {
  if (value == null) return null;
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") {
    if (value.length > MAX_STRING) return `מחרוזת באורך ${value.length}`;
    return value;
  }
  if (Array.isArray(value)) {
    return {
      count: value.length,
      first: value.length > 0 && depth < MAX_DEPTH ? outlineBankPayload(value[0], depth + 1) : null,
    };
  }
  if (typeof value === "object") {
    if (depth >= MAX_DEPTH) return "אובייקט";
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>).slice(0, MAX_KEYS)) {
      out[key] = outlineBankPayload(child, depth + 1);
    }
    return out;
  }
  return String(value);
}
