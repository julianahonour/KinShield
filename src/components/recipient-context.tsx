"use client";

import { useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { marketTime } from "../lib/market-types";
import { network, rpc } from "../lib/transactions";

type Result = { available: boolean; count: number; recentAt: number | null };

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
    <summary>Recipient context</summary>
    <p>{known ? "This address matches the known recipient selected in the account policy." : "This address is unfamiliar under the account policy."}</p>
    <p>A lookup sends this address to Solana RPC and CoinGecko. Private labels stay in your browser.</p>
    <button type="button" className="button button-quiet" onClick={() => void load()} disabled={loading}>{loading ? "Checking public activity…" : "Check public activity"}</button>
    {chain !== undefined && <p role="status">{chain === null ? "Solana activity unavailable." :
      `Solana ${network === "local" ? "local validator" : "devnet"} returned ${chain} recent records in a 10-record lookup.`}</p>}
    {market !== undefined && <p>{market?.available
      ? `CoinGecko returned ${market.count} mainnet transfers in its sample.${market.recentAt ? ` Latest at ${marketTime(market.recentAt)}.` : ""}`
      : "CoinGecko mainnet transfer information is unavailable."}</p>}
    <p>These results cover a limited sample. They cannot identify the recipient or establish the safety of a payment.</p>
  </details>;
}
