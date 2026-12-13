"use client";

import { useState } from "react";
import { formatUsd, parseSol } from "../lib/assessment";
import { marketTime, type Asset, type AssetEvidence } from "../lib/market-types";
import { usdMicros } from "../lib/protection";

function share(value: bigint, base: bigint) {
  const hundredths = value * 10_000n / base;
  return hundredths < 1n ? "under 0.01%" : `${hundredths / 100n}.${String(hundredths % 100n).padStart(2, "0")}%`;
}

export function AssetExposure({ asset }: { asset: Asset }) {
  const [input, setInput] = useState("");
  let value: string | null = null;
  let relative: string | null = null;
  let concentration: string | null = null;
  try {
    const reserve = asset.reserve && usdMicros(asset.reserve, true);
    const top = asset.pools[0]?.reserve && usdMicros(asset.pools[0].reserve, true);
    if (reserve && top && top <= reserve) concentration = share(top, reserve);
    if (asset.quote.price && input.trim()) {
      const amount = parseSol(input);
      value = formatUsd(asset.quote.price, amount);
      const price = usdMicros(asset.quote.price, true);
      if (reserve && price) relative = share(amount * price, reserve * 1_000_000_000n);
    }
  } catch { /* Invalid drafts have no assessment. */ }

  return <section className="paper-panel">
    <h2>Value and liquidity</h2>
    <label>Amount to inspect<input inputMode="decimal" maxLength={22} value={input} onChange={event => setInput(event.target.value)} /></label>
    <div role="status">
      <p>{value ? <><strong>{value}</strong> reference market value.</> : "Enter a token quantity to check its reference value."}</p>
      {relative && <p>That value equals {relative} of tracked reserves. A pool’s total reserves do not tell you what you could receive by selling this amount.</p>}
    </div>
    {concentration && <p>The largest listed pool holds {concentration} of the reserves CoinGecko tracks for this mint.</p>}
    <p>Executable conversion estimate unavailable. This mint is for market inspection only.</p>
    <a className="source-link" href={asset.quote.link}>Data provided by {asset.quote.source}</a>
  </section>;
}

export function AssetSafety({ address }: { address: string }) {
  const [evidence, setEvidence] = useState<AssetEvidence | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  async function load() {
    setLoading(true);
    setError(false);
    try {
      const response = await fetch(`/api/market?view=evidence&mint=${encodeURIComponent(address)}`, { signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw Error();
      setEvidence(await response.json());
    } catch { setError(true); } finally { setLoading(false); }
  }
  const first = evidence?.holderHistory[0];
  const last = evidence?.holderHistory.at(-1);
  return <section className="paper-panel">
    <h2>Who holds it, and who trades it?</h2>
    <p>See how much supply the largest reported addresses hold and whether trades are recent.</p>
    <button className="button button-quiet" type="button" disabled={loading} onClick={() => void load()}>{loading ? "Checking sources…" : "Load holder and trade evidence"}</button>
    {error && <p role="alert">Holder and trade evidence is temporarily unavailable.</p>}
    {evidence && <>
      {evidence.metadataConflict && <p role="status">The address in CoinGecko metadata differs from this mint. Check the exact address before proceeding.</p>}
      {evidence.coinId && <p>CoinGecko asset ID <strong>{evidence.coinId}</strong>.</p>}
      <h3>Share of supply by address</h3>
      {evidence.holders.length ? <ol className="holder-list">{evidence.holders.map(row => <li key={row.address}>
        <a href={`https://explorer.solana.com/address/${row.address}`} target="_blank" rel="noreferrer">{row.label || `Address ${row.rank}`} <span className="address">{row.address.slice(0, 6)}…{row.address.slice(-4)}</span></a>
        <meter min={0} max={100} value={Number(row.percentage)} aria-label={`Address ${row.rank} supply share`} />
        <strong>{row.percentage}%</strong>
      </li>)}</ol> : <p>Holder concentration unavailable.</p>}
      <p>Addresses may represent pools, exchanges, burn accounts or private wallets. CoinGecko’s labels cover only some addresses.</p>
      {evidence.holdersAt && <p>CoinGecko’s holder snapshot was updated at {marketTime(Date.parse(evidence.holdersAt))}.</p>}
      {first && last && <p>Reported holder count moved from {first.count.toLocaleString()} to {last.count.toLocaleString()}, from {marketTime(first.time)} to {marketTime(last.time)}.</p>}
      <h3>Latest sampled trades</h3>
      {evidence.trades.length ? <ul className="lined-list">{evidence.trades.map((trade, index) => <li key={index}>
        <div><strong>{trade.kind === "buy" ? "Buy" : "Sell"}</strong><small>{marketTime(trade.time)}</small></div>
        <span>{trade.usd ? formatUsd(trade.usd) : "Value unavailable"}</span>
      </li>)}</ul> : <p>No recent trades were available in this sample.</p>}
      <a className="source-link" href="https://www.coingecko.com/en/api">Data provided by CoinGecko</a>
    </>}
  </section>;
}
