"use client";

import type { SolanaSignMessageFeature } from "@solana/wallet-standard-features";
import { useState } from "react";
import type { Observation } from "../../scripts/monitor-access";
import { marketTime } from "../lib/market-types";
import { assessedValue } from "../lib/protection";
import { programId } from "../lib/transactions";
import type { Session } from "./wallet";

const findings = {
  watching: "No material price change observed.",
  "material-change": "The price change merits reassessment.",
  "market-unavailable": "A sufficiently fresh market price is unavailable.",
  "policy-changed": "The request no longer matches the current policy.",
};

export function MonitorObservations({ session, request, amount }: { session: Session; request: string; amount: bigint }) {
  const feature = (session.wallet.features as Partial<SolanaSignMessageFeature>)["solana:signMessage"];
  const [result, setResult] = useState<{ current: Observation | null; events: Observation[]; monitoring?: { detail: string; lastRunAt: number | null } } | null>(null);
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(false);

  async function call(body: unknown) {
    const response = await fetch("/api/monitor", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) throw new Error(response.status === 403
      ? "This wallet no longer has access to this pending request." : "Background monitoring is unavailable.");
    return response.json();
  }

  async function load() {
    if (!feature || !programId) return;
    setLoading(true);
    setNotice("");
    setResult(null);
    try {
      const wallet = session.pubkey.toBase58();
      const { nonce, message } = await call({ action: "challenge", wallet, request });
      const parts = typeof message === "string" ? message.split("\n") : [];
      const now = Math.floor(Date.now() / 1000);
      if (parts.length !== 9 || parts[0] !== "KinShield monitor observation access v1" ||
        parts[1] !== location.origin || parts[2] !== "Solana devnet" || parts[3] !== programId.toBase58() ||
        parts[4] !== request || parts[5] !== wallet || parts[6] !== nonce || !/^[a-f0-9]{48}$/.test(nonce) ||
        !/^\d{10}$/.test(parts[7]) || Number(parts[7]) <= now || Number(parts[7]) > now + 100 ||
        parts[8] !== "Read only. This request cannot approve, settle, or withdraw funds.") {
        throw new Error("The observation access message did not match this request.");
      }
      const [signed] = await feature.signMessage({ account: session.account, message: new TextEncoder().encode(message) });
      const signature = Array.from(signed.signature, byte => byte.toString(16).padStart(2, "0")).join("");
      setResult(await call({ action: "read", nonce, signature }));
    } catch (error) {
      const approved = ["This wallet no longer has access to this pending request.", "Background monitoring is unavailable.",
        "The observation access message did not match this request."];
      setNotice(error instanceof Error && approved.includes(error.message) ? error.message : "The wallet message could not be verified.");
    } finally {
      setLoading(false);
    }
  }

  const alerts = result?.events.filter(event => event.status !== "watching" || event.assessmentExpired).reverse() ?? [];
  return <section>
    <h3>Background observations</h3>
    <p>Use your wallet to read historical updates for this request. Observations leave the recorded payment and its authorization unchanged.</p>
    {feature ? <button type="button" className="button button-quiet" onClick={() => void load()} disabled={loading}>
      {loading ? "Checking access…" : "Check updates"}
    </button> : <small>This wallet does not support signing a read-only access message.</small>}
    {notice && <p role="status">{notice}</p>}
    {result?.monitoring && <p role="status">{result.monitoring.detail} {result.monitoring.lastRunAt && <>Last scan {marketTime(result.monitoring.lastRunAt * 1000)}.</>}</p>}
    {result && !result.current && <p role="status">The worker has no current observation for this request.</p>}
    {result?.current && <div role="status">
      <p>{findings[result.current.status]} Last checked {marketTime(result.current.checkedAt * 1000)}.</p>
      {result.current.marketAt && <p>{result.current.source} · {marketTime(result.current.marketAt * 1000)}
        {result.current.status !== "market-unavailable" && result.current.priceUsdMicros && <> · {assessedValue(BigInt(result.current.priceUsdMicros), amount)} reference value</>}</p>}
      {result.current.assessmentExpired && <p>The recorded assessment has expired. Settlement requires fresh evidence.</p>}
      {!!alerts.length && <details><summary>Recent monitoring alerts</summary><ul>
        {alerts.map(event =>
          <li key={event.checkedAt}>{marketTime(event.checkedAt * 1000)} · {findings[event.status]} {event.assessmentExpired && "Recorded assessment expired."}</li>)}
      </ul></details>}
    </div>}
  </section>;
}
