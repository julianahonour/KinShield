import { Buffer } from "buffer";
import { Ed25519Program, PublicKey } from "@solana/web3.js";
import { formatUsd, normalizeDecimal } from "./assessment.ts";
import type { MarketRules, MarketState } from "./chain.ts";

const LAMPORTS = 1_000_000_000n;
const MICROS = 1_000_000n;
const MAX_U64 = (1n << 64n) - 1n;

export function usdMicros(value: string, roundUp = false) {
  const decimal = normalizeDecimal(value);
  if (!decimal) return null;
  const [whole, cents = ""] = decimal.split(".");
  const fraction = cents.padEnd(6, "0");
  if (!roundUp && fraction.length > 6) return null;
  const result = BigInt(whole) * MICROS + BigInt(fraction.slice(0, 6))
    + (/[1-9]/.test(fraction.slice(6)) ? 1n : 0n);
  return result > 0n && result <= MAX_U64 ? result : null;
}

export function usdText(micros: bigint) {
  const fraction = String(micros % MICROS).padStart(6, "0").replace(/0+$/, "");
  return String(micros / MICROS) + (fraction ? "." + fraction : "");
}

export function assessedValue(price: bigint, amount: bigint) {
  return formatUsd(usdText(price), amount);
}

export function exceedsReferenceLimit(rules: MarketRules, price: bigint, amount: bigint) {
  return price * amount > rules.usdLimit * LAMPORTS;
}

export function materialChange(rules: MarketRules, state: MarketState, price: bigint, amount: bigint) {
  const difference = price > state.anchor ? price - state.anchor : state.anchor - price;
  return (!exceedsReferenceLimit(rules, state.anchor, amount) && exceedsReferenceLimit(rules, price, amount))
    || difference * 10_000n >= state.anchor * BigInt(rules.changeBps);
}

export type AssessmentBinding = {
  network: 1 | 2;
  program: PublicKey;
  vault: PublicKey;
  request: PublicKey;
  owner: PublicKey;
  recipient: PublicKey;
  version: bigint;
  generation: bigint;
  amount: bigint;
};

export type MarketEvidence = {
  price: string;
  marketAt: number;
  issued: number;
  expires: number;
  evidence: string;
};

/** Refuse to create USD protection unless its on-chain verifier is this deployment's signer. */
export function validateHostedVerifier(
  selected: string,
  hosted: string | null,
  serviceNetwork: string,
  expectedNetwork: string,
): PublicKey {
  if (!hosted) throw new Error("The hosted market assessment signer is not configured. USD protection cannot be enabled right now.");
  if (serviceNetwork !== expectedNetwork) throw new Error("The hosted assessment service is configured for a different Solana network. Check the selected network before enabling USD protection.");
  let configured: PublicKey;
  try { configured = new PublicKey(selected); }
  catch { throw new Error("Enter a valid assessment verifier address, or use the hosted verifier shown here."); }
  let expected: PublicKey;
  try { expected = new PublicKey(hosted); }
  catch { throw new Error("The hosted assessment service returned an invalid verifier address. USD protection is unavailable."); }
  if (!configured.equals(expected)) {
    throw new Error(`This account's assessment verifier does not match the hosted service. Enter ${hosted} to schedule a compatible policy change; the current verifier remains active until that change is authorized and its delay ends.`);
  }
  return configured;
}


export function assessmentBytes(binding: AssessmentBinding, evidence: MarketEvidence) {
  const bytes = Buffer.alloc(267);
  bytes.write("KINSHIELD-MKT-01", "ascii");
  bytes.set([binding.network, 0, 1], 16);
  [binding.program, binding.vault, binding.request, binding.owner, binding.recipient]
    .forEach((key, index) => bytes.set(key.toBytes(), 19 + index * 32));
  bytes.writeBigUInt64LE(binding.version, 179);
  bytes.writeBigUInt64LE(binding.generation, 187);
  bytes.writeBigUInt64LE(binding.amount, 195);
  bytes.writeBigUInt64LE(BigInt(evidence.price), 203);
  bytes.writeBigInt64LE(BigInt(evidence.marketAt), 211);
  bytes.writeBigInt64LE(BigInt(evidence.issued), 219);
  bytes.writeBigInt64LE(BigInt(evidence.expires), 227);
  if (!/^[a-f0-9]{64}$/.test(evidence.evidence)) throw new Error("Invalid market evidence digest.");
  bytes.set(Buffer.from(evidence.evidence, "hex"), 235);
  return bytes;
}

export async function fetchAssessment(
  binding: AssessmentBinding, verifier: PublicKey, draft?: { id: bigint },
) {
  const response = await fetch("/api/protection", {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(15_000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      vault: binding.vault.toBase58(), request: binding.request.toBase58(),
      ...(draft && { id: String(draft.id), recipient: binding.recipient.toBase58(), amount: String(binding.amount) }),
    }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: unknown };
    const message = typeof body.error === "string" ? body.error : "";
    if (response.status === 409 && /verifier/i.test(message)) {
      throw new Error("This protected account's verifier does not match the hosted assessment service. The owner must schedule a compatible policy change; the current policy remains in effect during its delay.");
    }
    if (response.status === 409) throw new Error("The request or policy changed. Refresh before using market evidence.");
    if (response.status === 429) throw new Error("The market assessment service is busy. Try again shortly; the payment remains protected until fresh evidence is available.");
    throw new Error("Fresh CoinGecko assessment is unavailable. No market-aware settlement is allowed without fresh evidence. You can cancel or use the scheduled owner return.");
  }
  const payload: MarketEvidence & { signature: string; verifier: string } = await response.json();
  if (payload.verifier !== verifier.toBase58()) throw new Error("The assessment signer does not match your active policy.");
  return {
    price: BigInt(payload.price),
    marketAt: payload.marketAt,
    exceeds: (rules: MarketRules) => exceedsReferenceLimit(rules, BigInt(payload.price), binding.amount),
    instruction: Ed25519Program.createInstructionWithPublicKey({
      publicKey: verifier.toBytes(),
      message: assessmentBytes(binding, payload),
      signature: Buffer.from(payload.signature, "base64"),
    }),
  };
}
