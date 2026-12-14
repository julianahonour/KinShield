"use client";

import { useState } from "react";
import { formatUsd } from "../lib/assessment";
import { USDC_MINT, marketTime, type Asset, type AssetEvidence } from "../lib/market-types";
import { dollarMicros, mintUnits } from "../lib/conversion-value";
import { usdMicros, usdText } from "../lib/protection";

function share(value: bigint, base: bigint) {
  const hundredths = value * 10_000n / base;
  return hundredths < 1n ? "under 0.01%" : `${hundredths / 100n}.${String(hundredths % 100n).padStart(2, "0")}%`;
}

function usdcUnits(value: string) {
  const units = BigInt(value);
  return `${(units / 1_000_000n).toLocaleString("en-US")}.${String(units % 1_000_000n).padStart(6, "0")}`;
}

type Conversion = { outAmount: string; minimumOut: string; retrievedAt: number; slot: number | null };

export function AssetExposure({ asset }: { asset: Asset }) {
  const [input, setInput] = useState("");
  const [conversion, setConversion] = useState<{ amount: string; result: Conversion | null; usdc: Asset["quote"] | null }>();
  const [loading, setLoading] = useState(false);
  const units = asset.mint.status === "confirmed" && asset.mint.decimals !== null
    ? mintUnits(input, asset.mint.decimals) : null;
  const currentConversion = conversion?.amount === units ? conversion : null;

  async function estimate() {
    if (!units) return;
    setLoading(true);
    setConversion(undefined);
    try {
      const [response, usdc] = await Promise.all([
        fetch(`/api/conversion?mint=${encodeURIComponent(asset.address)}&amount=${units}`, { signal: AbortSignal.timeout(8_000) }),
        fetch(`/api/market?mint=${USDC_MINT}`, { signal: AbortSignal.timeout(8000) })
          .then(res => res.ok ? res.json() : null).catch(() => null) as Promise<Asset | null>,
      ]);
      if (!response.ok) throw new Error("Quote unavailable");
      setConversion({ amount: units, result: await response.json(), usdc: usdc?.address === USDC_MINT ? usdc.quote : null });
    } catch {
      setConversion({ amount: units, result: null, usdc: null });
    } finally {
      setLoading(false);
    }
  }
  let value: string | null = null;
  let relative: string | null = null;
  let concentration: string | null = null;
  try {
    const reserve = asset.reserve && usdMicros(asset.reserve, true);
    const top = asset.pools[0]?.reserve && usdMicros(asset.pools[0].reserve, true);
    if (reserve && top && top <= reserve) concentration = share(top, reserve);
    if (asset.quote.price && units && asset.mint.decimals !== null) {
      const reference = dollarMicros(units, asset.mint.decimals, asset.quote.price);
      if (reference !== null) {
        value = formatUsd(usdText(reference));
        if (reserve) relative = share(reference, reserve);
      }
    }
  } catch { /* Invalid drafts have no assessment. */ }

  const output = currentConversion?.result;
  const usdc = currentConversion?.usdc;
  const reference = units && asset.mint.decimals !== null && asset.quote.price && asset.quote.availability === "observed"
    ? dollarMicros(units, asset.mint.decimals, asset.quote.price) : null;
  const comparable = output && usdc?.price && usdc.availability === "observed" && usdc.fetchedAt !== null && asset.quote.fetchedAt !== null
    && Math.abs(output.retrievedAt - usdc.fetchedAt) <= 120_000 && Math.abs(output.retrievedAt - asset.quote.fetchedAt) <= 120_000;
  const estimatedUsd = comparable ? dollarMicros(output.outAmount, 6, usdc.price!) : null;
  const minimumUsd = comparable ? dollarMicros(output.minimumOut, 6, usdc.price!) : null;
  const gap = reference !== null && estimatedUsd !== null ? estimatedUsd - reference : null;

  return <section className="paper-panel">
    <h2>Know what your tokens are really worth.</h2>
    <p>CoinGecko’s displayed value estimates what the tokens are worth. An available Jupiter estimate shows what a conversion could return. The actual proceeds can differ.</p>
    <label>Amount to inspect<input inputMode="decimal" maxLength={22} value={input} onChange={event => setInput(event.target.value)} /></label>
    <div role="status">
      <p>{value ? <><strong>{value}</strong> reference market value.</> : "Enter a token quantity to check its reference value."}</p>
      {relative && <p>That value equals {relative} of tracked reserves. A pool’s total reserves do not tell you what you could receive by selling this amount.</p>}
    </div>
    {concentration && <p>The largest listed pool holds {concentration} of the reserves CoinGecko tracks for this mint.</p>}
    <p>This mint is for market inspection only.</p>
    {asset.address !== USDC_MINT && asset.mint.status === "confirmed" && <div className="conversion-check">
      <button type="button" className="button button-quiet" disabled={!units || loading} onClick={() => void estimate()}>
        {loading ? "Checking conversion routes…" : "Estimate conversion to USDC"}
      </button>
      <div role="status">{currentConversion && (currentConversion.result ? <>
        <p><strong>{usdcUnits(currentConversion.result.outAmount)} USDC</strong> estimated output.
          Route minimum at 1% slippage tolerance is {usdcUnits(currentConversion.result.minimumOut)} USDC.</p>
        <p><small>Retrieved {marketTime(currentConversion.result.retrievedAt)}.
          {currentConversion.result.slot !== null && ` Mainnet slot ${currentConversion.result.slot}.`}
          {" "}<a href="https://developers.jup.ag/docs/api-reference/swap/v1/quote">Route estimate from Jupiter</a></small></p>
        {estimatedUsd !== null && minimumUsd !== null && gap !== null && usdc ? <p>
          At the {usdc.source} USDC reference, the estimated output is {formatUsd(usdText(estimatedUsd))} and the route minimum is {formatUsd(usdText(minimumUsd))}.
          {gap !== 0n && <> The estimate is {formatUsd(usdText(gap < 0n ? -gap : gap))} {gap < 0n ? "below" : "above"} the asset reference value.</>}
          {" "}USDC price retrieved {marketTime(usdc.fetchedAt)}.
        </p> : <p>A current USD comparison needs both token references retrieved within two minutes of the quote.</p>}
        <p>Routes and prices can change. This lookup does not place a swap.</p>
      </> : <p>A mainnet conversion estimate is unavailable for this amount.</p>)}</div>
    </div>}
    <a className="source-link" href={asset.quote.link}>Data provided by {asset.quote.source}</a>
  </section>;
}

export function AssetSafety({ address, decimals }: { address: string; decimals: number | null }) {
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
  const [holderPoint, setHolderPoint] = useState(0);
  const first = evidence?.holderHistory[0];
  const last = evidence?.holderHistory.at(-1);
  const sampledShare = evidence?.holders.reduce((sum, holder) => sum + Number(holder.percentage), 0) ?? 0;
  return <section className="paper-panel">
    <h2>Who holds it, and who trades it?</h2>
    <p>See how much of the reported supply is held by a small number of addresses and whether trades are recent.</p>
    <button className="button button-quiet" type="button" disabled={loading} onClick={() => void load()}>{loading ? "Checking sources…" : "Load holder and trade evidence"}</button>
    {error && <p role="alert">Holder and trade evidence is temporarily unavailable.</p>}
    {evidence && <>
      {evidence.metadataConflict && <p role="status">The address in CoinGecko metadata differs from this mint. Check the exact address before proceeding.</p>}
      {evidence.coinId && <p>CoinGecko asset ID <strong>{evidence.coinId}</strong>.</p>}
      {evidence.metadata && <p>Provider metadata {evidence.metadata.name ?? "name unavailable"}, {evidence.metadata.symbol ?? "symbol unavailable"}. Precision {evidence.metadata.decimals ?? "unavailable"}.</p>}
      {evidence.metadata?.decimals != null && decimals !== null && evidence.metadata.decimals !== decimals &&
        <p role="status">CoinGecko precision differs from the Solana mint. The on-chain precision is {decimals}.</p>}
      {evidence.metadata?.warnings.map(warning => <p key={warning}>{warning}</p>)}
      <small>Sources are checked separately; a fresh timestamp for one does not refresh the others. Coverage varies by source.</small>
      <dl className="data-grid" aria-label="Evidence retrieval times">
        {([['Metadata', evidence.freshness.metadata], ['Holder sample', evidence.freshness.holders],
          ['Holder-count history', evidence.freshness.holderHistory], ['Recent trades', evidence.freshness.trades]] as const).map(([label, item]) =>
          <div key={label}><dt>{label}</dt><dd>{item.status === "unavailable" ? "Unavailable" : `${item.status === "stale" ? "Stale · " : "Retrieved "}${marketTime(item.retrievedAt)}`}</dd></div>)}
      </dl>
      <h3>Share of supply by address</h3>
      {evidence.holders.length ? <ol className="holder-list">{evidence.holders.map(row => <li key={row.address}>
        <a href={`https://explorer.solana.com/address/${row.address}`} target="_blank" rel="noreferrer">{row.label || `Address ${row.rank}`} <span className="address">{row.address.slice(0, 6)}…{row.address.slice(-4)}</span></a>
        <meter min={0} max={100} value={Number(row.percentage)} aria-label={`Address ${row.rank} supply share`} />
        <strong>{row.percentage}%</strong>
      </li>)}</ol> : <p>Holder concentration unavailable.</p>}
      {sampledShare > 0 && sampledShare <= 100 && <p>The {evidence.holders.length} sampled addresses together account for {sampledShare.toFixed(2)}% of reported supply.</p>}
      <p>Addresses may represent pools, exchanges, burn accounts or private wallets. CoinGecko’s labels cover only some addresses.</p>
      {evidence.holdersAt && <p>CoinGecko’s holder snapshot was updated at {marketTime(Date.parse(evidence.holdersAt))}.</p>}
      {first && last && <p>Reported holder count moved from {first.count.toLocaleString()} to {last.count.toLocaleString()}, from {marketTime(first.time)} to {marketTime(last.time)}.</p>}
      {evidence.holderHistory.length > 1 && <HolderHistory history={evidence.holderHistory} selected={holderPoint} select={setHolderPoint} />}
      <h3>Latest sampled trades</h3>
      {!!evidence.trades.length && <p>CoinGecko returned {evidence.trades.filter(trade => trade.kind === "buy").length} buys and {evidence.trades.filter(trade => trade.kind === "sell").length} sells in this sample. It does not cover all trades.</p>}
      {evidence.trades.length ? <ul className="lined-list">{evidence.trades.map((trade, index) => <li key={index}>
        <div><strong>{trade.kind === "buy" ? "Buy" : "Sell"}</strong><small>{marketTime(trade.time)}</small></div>
        <span>{trade.usd ? formatUsd(trade.usd) : "Value unavailable"}</span>
      </li>)}</ul> : <p>No recent trades were available in this sample.</p>}
      <a className="source-link" href="https://www.coingecko.com/en/api">Data provided by CoinGecko</a>
    </>}
  </section>;
}


function HolderHistory({ history, selected, select }: {
  history: AssetEvidence["holderHistory"]; selected: number; select: (index: number) => void;
}) {
  const counts = history.map(row => row.count);
  const low = Math.min(...counts);
  const high = Math.max(...counts);
  const start = history[0].time;
  const duration = history.at(-1)!.time - start || 1;
  const x = (row: typeof history[number]) => 4 + 392 * (row.time - start) / duration;
  const y = (row: typeof history[number]) => 88 - 80 * (row.count - low) / (high - low || 1);
  const row = history[Math.min(selected, history.length - 1)];
  return <figure className="market-chart">
    <figcaption>Reported holder count over time</figcaption>
    <svg className="market-line" viewBox="0 0 400 94" role="img" aria-label="CoinGecko historical holder counts">
      <polyline points={history.map(point => `${x(point)},${y(point)}`).join(" ")} stroke="currentColor" fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <circle cx={x(row)} cy={y(row)} r={4} fill="currentColor" />
    </svg>
    <label>Inspect a holder-count observation<input type="range" min={0} max={history.length - 1} value={Math.min(selected, history.length - 1)} onChange={event => select(Number(event.target.value))} /></label>
    <p>{row.count.toLocaleString()} reported holders at {marketTime(row.time)}. These points describe holder count. The address-level concentration above is a separate snapshot.</p>
  </figure>;
}
