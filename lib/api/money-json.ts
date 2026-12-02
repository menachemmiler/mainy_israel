import type { Decimal } from "@prisma/client/runtime/library";

export function moneyJson(value: Decimal | null | undefined) {
  return value == null ? null : value.toFixed();
}
