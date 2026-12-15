import { monitorHealth } from "../../../../scripts/monitor-db.ts";
import { Keypair } from "@solana/web3.js";
import { solQuote } from "../../../lib/market.ts";
import { network, programId, rpc, verifyNetwork } from "../../../lib/transactions.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Check = { status: "healthy" | "degraded" | "unavailable" | "unconfigured" | "configured-unverified"; checkedAt: number; detail?: string; lastObservationAt?: number | null };
let last: { until: number; body: object } | null = null;
let pending: Promise<object> | null = null;

function bounded<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

function configuredSigner(): boolean {
  try {
    const value = process.env.KINSHIELD_ASSESSMENT_SIGNER;
    return Boolean(value && Keypair.fromSecretKey(Buffer.from(value, "base64")).publicKey);
  } catch { return false; }
}

async function snapshot(): Promise<object> {
  if (last && last.until > Date.now()) return last.body;
  if (pending) return pending;
  pending = (async () => {
    const checkedAt = Date.now();
    const rpcCheck: Promise<Check> = !programId
      ? Promise.resolve({ status: "unconfigured", checkedAt, detail: "Program address is not configured." })
      : bounded(verifyNetwork(programId), 4_500).then(() => ({ status: "healthy", checkedAt } as Check))
        .catch(() => ({ status: "unavailable", checkedAt, detail: "The configured devnet RPC or program could not be verified." }));
    const marketCheck: Promise<Check> = !process.env.COINGECKO_PRO_API_KEY?.trim()
      ? Promise.resolve({ status: "unconfigured", checkedAt, detail: "CoinGecko Pro is required to sign fresh protected-payment assessments." })
      : bounded(solQuote(), 5_500).then(quote => {
        if (quote.availability === "fresh") return { status: "healthy", checkedAt: quote.fetchedAt ?? checkedAt, detail: "A fresh CoinGecko Pro price is available." } as Check;
        if (quote.availability === "stale") return { status: "degraded", checkedAt: quote.fetchedAt ?? checkedAt, detail: "Only a stale reference price is available; it cannot authorize settlement." } as Check;
        return { status: "unavailable", checkedAt, detail: "CoinGecko Pro price is unavailable." } as Check;
      }).catch(() => ({ status: "unavailable", checkedAt, detail: "CoinGecko Pro could not be checked." }));
    const [solana, market] = await Promise.all([rpcCheck, marketCheck]);
    const signerReady = configuredSigner();
    const signer: Check = { status: signerReady ? "healthy" : "unconfigured", checkedAt,
      detail: signerReady ? "Assessment signer secret is configured; account-level verifier matching is checked for each assessment." : "Assessment signer is not configured." };
    const gatewayUrl = process.env.KINSHIELD_MONITOR_GATEWAY_URL;
    const gatewaySecret = process.env.KINSHIELD_MONITOR_GATEWAY_SECRET;
    let monitoring: Check;
    if (process.env.DATABASE_URL) {
      try { monitoring = { checkedAt, ...await bounded(monitorHealth(), 6500) }; }
      catch { monitoring = { status: "unavailable", checkedAt, detail: "Scheduled observations could not be checked." }; }
    } else if (!gatewayUrl || !gatewaySecret || !gatewayUrl.startsWith("https://")) {
      monitoring = { status: "unconfigured", checkedAt, detail: "Hosted observation gateway is not configured." };
    } else {
      try {
        const response = await bounded(fetch(new URL("health", gatewayUrl.replace(/\/?$/, "/")), {
          headers: { Authorization: "Bearer " + gatewaySecret }, cache: "no-store", redirect: "error",
          signal: AbortSignal.timeout(2_500),
        }), 3_000);
        const result = await response.json().catch(() => ({})) as { ready?: boolean; lastObservationAt?: unknown };
        monitoring = response.ok && result.ready === true
          ? { status: "healthy", checkedAt, lastObservationAt: typeof result.lastObservationAt === "number" ? result.lastObservationAt : null,
            detail: typeof result.lastObservationAt === "number" ? "The authenticated observer is responding and has recorded observations." : "The authenticated observer is responding; no pending request observation is currently recorded." }
          : { status: "unavailable", checkedAt, detail: "The configured observation gateway did not report a healthy worker." };
      } catch {
        monitoring = { status: "unavailable", checkedAt, detail: "The configured observation worker could not be reached." };
      }
    }
    const checks = [solana, market, signer, monitoring];
    const status = checks.some(item => item.status === "unavailable") ? "degraded"
      : checks.some(item => item.status !== "healthy") ? "degraded" : "healthy";
    const body = { service: "kinshield", network, status, checkedAt, services: { solana, coinGecko: market, assessmentSigner: signer, monitoring } };
    last = { until: Date.now() + 30_000, body };
    return body;
  })().finally(() => { pending = null; });
  return pending;
}

export async function GET() {
  const body = await snapshot();
  return Response.json(body, { headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
