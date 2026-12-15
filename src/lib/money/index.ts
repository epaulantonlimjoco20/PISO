/** Exact integer centavos throughout the financial domain; no persisted floating point. */
const INPUT = /^(0|[1-9]\d{0,12})(?:\.(\d{1,2}))?$/;

export function parseCentavos(input: string): bigint {
  const match = INPUT.exec(input.trim());
  if (!match) throw new Error("Enter a non-negative amount with up to 2 decimal places, without commas.");
  return BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0"));
}

export function formatPeso(centavos: bigint): string {
  const negative = centavos < 0n;
  const absolute = negative ? -centavos : centavos;
  const pesos = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 0 }).format(absolute / 100n);
  return `${negative ? "−" : ""}₱${pesos}.${(absolute % 100n).toString().padStart(2, "0")}`;
}

export function divideCentavos(amount: bigint, days: number): bigint {
  if (!Number.isSafeInteger(days) || days <= 0) throw new Error("Budget days must be a positive integer.");
  const divisor = BigInt(days);
  const quotient = amount / divisor;
  // Floor negatives too: a fractional shortfall must not be understated.
  return amount < 0n && amount % divisor !== 0n ? quotient - 1n : quotient;
}

export const MAX_MONEY = 9_223_372_036_854_775_807n;
export const MAX_INPUT_CENTAVOS = 999_999_999_999_999n;
export const parsePesoAmount = parseCentavos;
export const formatPesoAmount = formatPeso;
export function formatCentavos(value: bigint): string {
  const absolute = value < 0n ? -value : value;
  return `${value < 0n ? "-" : ""}${absolute / 100n}.${String(absolute % 100n).padStart(2, "0")}`;
}
export function validateMoneyAmount(value: unknown, positive = true): bigint {
  if (typeof value !== "string") throw new Error("Enter a peso amount as text.");
  const amount = parseCentavos(value);
  if (positive && amount === 0n) throw new Error("Enter an amount greater than zero.");
  return amount;
}
export function addMoney(left: bigint, right: bigint): bigint {
  const result = left + right;
  if (result > MAX_MONEY || result < -MAX_MONEY) throw new Error("This amount exceeds the supported balance limit.");
  return result;
}
export function subtractMoney(left: bigint, right: bigint): bigint { return addMoney(left, -right); }
