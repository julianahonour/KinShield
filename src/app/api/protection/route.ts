import { createHash } from "node:crypto";
import { Buffer } from "node:buffer";
import { Ed25519Program, Keypair, PublicKey } from "@solana/web3.js";
import { paymentAddress, readPayment, readVault } from "../../../lib/chain";
import { ASSESSMENT_QUOTE_PATH, object, protectionQuote } from "../../../lib/market";
import { assessmentBytes, usdMicros, type AssessmentBinding, type MarketEvidence } from "../../../lib/protection";
import { network, programId, rpc } from "../../../lib/transactions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
const domain = network === "local" ? 1 : 2;
const reply = (body: unknown, status = 200) => Response.json(body, { headers, status });
let active = 0;
let windowStart = 0;
let count = 0;

function signer() {
  try {
    const secret = process.env.KINSHIELD_ASSESSMENT_SIGNER;
    if (!secret) return null;
    return Keypair.fromSecretKey(Buffer.from(secret, "base64"));
  } catch {
    return null;
  }
}

export function GET() {
  const verifier = signer()?.publicKey.toBase58() ?? null;
  return reply({ verifier, network });
}

function pubkey(value: unknown) {
  if (typeof value !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) throw Error("Invalid public address.");
  return new PublicKey(value);
}

function integer(value: unknown) {
  if (typeof value !== "string" || !/^(0|[1-9]\d{0,19})$/.test(value)) throw Error("Invalid integer.");
  const result = BigInt(value);
  if (result >= 1n << 64n) throw Error("Out-of-range integer.");
  return result;
}

export async function POST(request: Request) {
  const program = programId;
  const key = signer();
  if (!program || !key) return reply({ error: "Market assessment service is unavailable." }, 503);
  const origin = request.headers.get("origin");
  const localHost = request.headers.get("host");
  const loopbackOrigin = network === "local" && localHost && /^(localhost|127\.0\.0\.1)(:\d{1,5})?$/.test(localHost)
    ? `http://${localHost}` : null;
  if (origin && origin !== new URL(request.url).origin && origin !== loopbackOrigin) {
    return reply({ error: "Unexpected request origin." }, 403);
  }
  const length = Number(request.headers.get("content-length"));
  if (!request.headers.get("content-type")?.startsWith("application/json") || length > 1024) {
    return reply({ error: "Invalid assessment request." }, 400);
  }
  const minute = Math.floor(Date.now() / 60_000);
  if (windowStart !== minute) { windowStart = minute; count = 0; }
  if (active >= 6 || count >= 45) return reply({ error: "Assessment request limit reached." }, 429);
  count++;
  active++;
  try {
    let address: PublicKey;
    let paymentKey: PublicKey;
    let draft: { id: bigint; amount: bigint; recipient: PublicKey } | null;
    try {
      const reader = request.body?.getReader();
      if (!reader) throw Error("Missing body.");
      const chunks: Uint8Array[] = [];
      let size = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > 1024) { await reader.cancel(); throw Error("Request too large."); }
        chunks.push(value);
      }
      const body = object(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      address = pubkey(body.vault);
      paymentKey = pubkey(body.request);
      draft = body.id === undefined ? null : { id: integer(body.id), amount: integer(body.amount), recipient: pubkey(body.recipient) };
    } catch {
      return reply({ error: "Invalid assessment request." }, 400);
    }
    const [account, requestAccount] = await rpc.getMultipleAccountsInfo([address, paymentKey]);
    if (!account) return reply({ error: "Protected account not found." }, 409);
    const vault = readVault(account, program, address);
    if (!vault.market || vault.market.network !== domain || !vault.market.verifier.equals(key.publicKey)) {
      return reply({ error: "The configured verifier does not match the active policy." }, 409);
    }
    const base = { network: domain, program, vault: address, request: paymentKey, owner: vault.owner, version: vault.version } as const;
    let binding: AssessmentBinding;
    const now = Math.floor(Date.now() / 1000);
    if (draft) {
      if (requestAccount || draft.id !== vault.nextId || draft.amount === 0n
        || !paymentAddress(program, address, draft.id).equals(paymentKey)) {
        return reply({ error: "The request changed." }, 409);
      }
      binding = { ...base, generation: 0n, amount: draft.amount, recipient: draft.recipient };
    } else {
      if (!requestAccount) return reply({ error: "Payment request not found." }, 409);
      const payment = readPayment(requestAccount, program, paymentKey);
      if (!payment.market || !payment.vault.equals(address) || payment.version !== vault.version
        || !["Pending", "Approved"].includes(payment.status) || payment.expires <= now) {
        return reply({ error: "Payment is closed or its policy changed." }, 409);
      }
      binding = { ...base, generation: payment.market.generation, amount: payment.amount, recipient: payment.recipient };
    }
    const quote = await protectionQuote();
    const price = usdMicros(quote.price, true);
    const issued = Math.floor(Date.now() / 1000);
    const expires = Math.min(issued + 75, quote.marketAt + vault.market.maxAge);
    if (!price || quote.marketAt <= 0 || quote.marketAt > issued || expires <= issued + 5) {
      return reply({ error: "A fresh market price is unavailable." }, 503);
    }
    const evidence = createHash("sha256")
      .update(JSON.stringify(["CoinGecko", ASSESSMENT_QUOTE_PATH, quote.price, quote.marketAt])).digest("hex");
    const value: MarketEvidence = { price: String(price), marketAt: quote.marketAt, issued, expires, evidence };
    const proof = Ed25519Program.createInstructionWithPrivateKey({
      privateKey: key.secretKey, message: assessmentBytes(binding, value),
    });
    return reply({ ...value, verifier: key.publicKey.toBase58(), signature: proof.data.subarray(48, 112).toString("base64") });
  } catch {
    return reply({ error: "Fresh market evidence is unavailable." }, 503);
  } finally {
    active--;
  }
}
