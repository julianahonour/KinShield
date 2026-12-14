import { normalizeDecimal } from "./assessment.ts";

export function mintUnits(input: string, decimals: number) {
  const match = /^(\d{1,20})(?:\.(\d{1,20}))?$/.exec(input.trim());
  if (!match || !Number.isInteger(decimals) || decimals < 0 || decimals > 20 || (match[2]?.length ?? 0) > decimals) return null;
  const value = BigInt(match[1] + (match[2] ?? "").padEnd(decimals, "0"));
  return value > 0n && value < (1n << 64n) ? value.toString() : null;
}

export function dollarMicros(units: string, decimals: number, price: string) {
  const normalized = normalizeDecimal(price);
  if (!normalized) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const divisor = 10n ** BigInt(decimals + fraction.length);
  return (BigInt(units) * BigInt(whole + fraction) * 1_000_000n + divisor / 2n) / divisor;
}
