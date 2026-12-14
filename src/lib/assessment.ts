const SCALE = 1_000_000_000n;
const MAX_U64 = (1n << 64n) - 1n;

export function parseSol(input: string, allowZero = false) {
  const value = input.trim();
  if (!/^\d{1,11}(\.\d{1,9})?$/.test(value)) {
    throw new Error("Enter a SOL amount with up to nine digits after the decimal point.");
  }
  const [whole, decimal = ""] = value.split(".");
  const result = BigInt(whole) * SCALE + BigInt(decimal.padEnd(9, "0"));
  if ((!allowZero && result === 0n) || result > MAX_U64) {
    throw new Error("Enter a positive SOL amount within the supported range.");
  }
  return result;
}

export function formatSol(value: bigint) {
  const decimal = (value % SCALE).toString().padStart(9, "0").replace(/0+$/, "");
  return decimal ? `${value / SCALE}.${decimal}` : (value / SCALE).toString();
}

export function normalizeDecimal(raw: unknown): string | null {
  if (typeof raw !== "number" && typeof raw !== "string") return null;
  const text = String(raw);
  const parts = /^(\d{1,120})(?:\.(\d{1,120}))?(?:e([+-]?\d{1,2}))?$/i.exec(text);
  if (!parts) return null;
  const fraction = parts[2] ?? "";
  const exponent = Number(parts[3] ?? 0);
  const digits = parts[1] + fraction;
  const point = parts[1].length + exponent;
  const expanded = point <= 0
    ? `0.${"0".repeat(-point)}${digits}`
    : point >= digits.length
      ? digits.padEnd(point, "0")
      : `${digits.slice(0, point)}.${digits.slice(point)}`;
  const [whole, decimal] = expanded.split(".");
  const compact = whole.replace(/^0+(?=\d)/, "");
  const remainder = decimal?.replace(/0+$/, "");
  return remainder ? `${compact}.${remainder}` : compact;
}

export function formatUsd(price: string, amount = SCALE) {
  const decimal = normalizeDecimal(price);
  if (decimal === null || amount < 0n) return null;
  const [whole, fraction = ""] = decimal.split(".");
  const divisor = SCALE * 10n ** BigInt(fraction.length);
  const cents = (amount * BigInt(whole + fraction) * 100n + divisor / 2n) / divisor;
  return `$${(cents / 100n).toLocaleString("en-US")}.${(cents % 100n).toString().padStart(2, "0")}`;
}

export function stablecoinDeviation(price: string | null) {
  if (price === null) return null;
  const [whole, fraction = ""] = price.split(".");
  const base = 10n ** BigInt(fraction.length);
  const delta = BigInt(whole + fraction) - base;
  const absolute = delta < 0n ? -delta : delta;
  const bps = (absolute * 10_000n + base / 2n) / base;
  return {
    percent: `${bps / 100n}.${String(bps % 100n).padStart(2, "0")}%`,
    direction: delta < 0n ? "below" : delta > 0n ? "above" : "at",
    material: absolute * 100n >= base,
  };
}

export function assessPayment(input: {
  amount: bigint; known: boolean; limit: bigint; remaining: bigint; cooldownSeconds: number;
}) {
  const reasons = [];
  if (!input.known) reasons.push("The recipient is outside your known-recipient setting.");
  if (input.amount > input.limit) reasons.push("The amount is above your per-payment limit.");
  if (input.amount > input.remaining) reasons.push("The amount is above today's remaining routine allowance.");
  const review = reasons.length > 0;
  return {
    review, reasons, title: review ? "Trusted review required" : "Within your routine policy",
    explanation: review
      ? "Your trusted contact must approve this exact payment before you can send it."
      : "This recipient and amount fit the rules you selected. You can authorize the transfer yourself.",
    cooldownSeconds: review ? input.cooldownSeconds : 0,
  };
}

export function paymentState(
  status: string, review: boolean, version: bigint, currentVersion: bigint, now: number, after: number, expiry: number,
) {
  if (status === "Declined" || status === "Cancelled" || status === "Executed") return status;
  if (now >= expiry) return "Expired";
  if (version !== currentVersion) return "Policy changed";
  if (review && status === "Pending") return "Awaiting review";
  if (now < after) return "Cooling off";
  return "Ready to send";
}

export function paymentExplanation(input: {
  amount: bigint; recipient: string; known: boolean; review: boolean;
  cooldownSeconds: number; settlement: boolean;
}) {
  const recipient = input.known ? "the wallet you marked as known" : "a wallet outside your known-recipient setting";
  const waiting = input.review && input.cooldownSeconds > 0
    ? " The waiting period starts when you create the request. If it has already ended when your contact approves, no extra wait is added. A material market reassessment can start a new wait." : "";
  const authorization = input.settlement
    ? "This signature authorizes the transfer. Confirmed cryptocurrency transfers generally cannot be reversed."
    : input.review
      ? `Your trusted contact must approve this exact request.${waiting} You can cancel before settlement.`
      : "Your rules allow this payment. This signature creates a request you can cancel. You will sign separately to send.";
  return {
    summary: `You are preparing to send ${formatSol(input.amount)} test SOL to ${recipient}.`,
    destination: input.recipient,
    authorization,
  };
}
