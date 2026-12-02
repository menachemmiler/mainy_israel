import { ApiError } from "@/lib/api/http";

const ROLES = new Set(["donor", "vendor", "staff"]);

export function cleanRoles(roles: string[]) {
  for (const role of roles) {
    if (!ROLES.has(role)) throw new ApiError(400, "תפקיד לא מוכר");
  }
  return roles;
}

export function cleanRole(role: string | undefined) {
  if (role === undefined) return undefined;
  const value = role.trim();
  if (!value) return null;
  if (!ROLES.has(value)) throw new ApiError(400, "תפקיד לא מוכר");
  return value;
}

/** Empty string clears the id. Undefined leaves it unchanged. */
export function cleanNationalId(value: string | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.includes("*")) throw new ApiError(400, "תעודת הזהות המוצגת ממוסכת ואי אפשר לשמור אותה");
  const digits = trimmed.replace(/\D/g, "");
  const compact = trimmed.replace(/[\s-]/g, "");
  if (digits.length < 5 || digits.length > 9 || digits !== compact) {
    throw new ApiError(400, "תעודת זהות צריכה להיות 5 עד 9 ספרות");
  }
  return digits;
}

/** Empty string clears the channel. Undefined leaves it unchanged. */
export function cleanChannel(
  value: string | undefined,
): { type: "email" | "mobile"; value: string } | null | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.includes("@")) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      throw new ApiError(400, "כתובת המייל אינה תקינה");
    }
    return { type: "email", value: trimmed };
  }
  const numeric = trimmed.replace(/\D/g, "");
  if (numeric.length < 7 || numeric.length > 15) {
    throw new ApiError(400, "מספר הטלפון אינו תקין");
  }
  return { type: "mobile", value: numeric };
}
