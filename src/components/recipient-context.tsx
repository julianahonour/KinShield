"use client";

import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { marketTime } from "../lib/market-types";
import { network, rpc } from "../lib/transactions";

type Sample = { count: number; recentAt: number | null; assets: string[] };
type Result = {
  transfers: Sample | null;
  trades: Sample | null;
  holdings: { mint: string; symbol: string | null; quantity: string }[] | null;
  freshness: Record<"transfers" | "trades" | "holdings", { status: "fresh" | "stale" | "unavailable"; retrievedAt: number | null }>;
};

function MintLink({ mint, children }: { mint: string; children: React.ReactNode }) {
  return <a href={`/assets?mint=${encodeURIComponent(mint)}`} className="address">{children}</a>;
}

export function RecipientContext({ address, known }: { address: string; known: boolean }) {
  const [loading, setLoading] = useState(false);
  const [market, setMarket] = useState<Result | null | undefined>();
  const [chain, setChain] = useState<number | null | undefined>();

  async function load() {
    setLoading(true);
    const [activity, context] = await Promise.allSettled([
      rpc.getSignaturesForAddress(new PublicKey(address), { limit: 10 }),
      fetch(`/api/market?view=recipient&wallet=${encodeURIComponent(address)}`, { signal: AbortSignal.timeout(14_000) })
        .then(response => response.ok ? response.json() : null),
    ]);
    setChain(activity.status === "fulfilled" ? activity.value.length : null);
    setMarket(context.status === "fulfilled" ? context.value : null);
    setLoading(false);
  }

  return <details>
    <summary>Check who you’re sending to</summary>
    <p>{known ? "Your protection rules recognize this address as your known recipient." : "Your protection rules treat this address as an unfamiliar recipient."}</p>
    <p>Check the public wallet activity available from Solana and CoinGecko. Private labels stay in your browser.</p>
    <button type="button" className="button button-quiet" onClick={() => void load()} disabled={loading}>{loading ? "Checking public activity…" : "Check public activity"}</button>
    {chain !== undefined && <p role="status">{chain === null ? "Solana activity unavailable." :
      `Solana ${network === "local" ? "local validator" : "devnet"} returned ${chain} recent records in a 10-record lookup.`}</p>}
    {market !== undefined && <div>
      <h3>CoinGecko mainnet sample</h3>
      {(["transfers", "trades"] as const).map(kind => {
        const sample = market?.[kind];
        return <div key={kind}>
          <p>CoinGecko sample {market?.freshness[kind].status === "unavailable" ? "unavailable" : `${market?.freshness[kind].status}; retrieved ${marketTime(market?.freshness[kind].retrievedAt ?? null)}`}.</p>
          <p>{sample ? `CoinGecko returned ${sample.count} matching ${kind} in its sample.${sample.recentAt ? ` Latest observed at ${marketTime(sample.recentAt)}.` : ""}`
            : `CoinGecko ${kind} unavailable.`}</p>
          {!!sample?.assets.length && <ul>{sample.assets.map(mint => <li key={mint}><MintLink mint={mint}>Inspect {mint.slice(0, 8)}…{mint.slice(-5)}</MintLink></li>)}</ul>}
        </div>;
      })}
      {market?.holdings ? <><p>Holdings sample {market.freshness.holdings.status}; retrieved {marketTime(market.freshness.holdings.retrievedAt)}.</p><p>{market.holdings.length ? "Reported SPL holdings from the sample" : "No identifiable SPL holdings in this sample."}</p>
        <ul>{market.holdings.map(row => <li key={row.mint}>
          {row.quantity} <MintLink mint={row.mint}>{row.symbol ?? row.mint.slice(0, 8)}</MintLink>
        </li>)}</ul></> : <p>CoinGecko holdings unavailable.</p>}
    </div>}
    <p>These results cover a limited sample. They cannot identify the recipient or establish the safety of a payment.</p>
  </details>;
}
