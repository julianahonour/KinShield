"use client";

import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { MarketChart } from "./history";
import { ArrowUpRight, Search, RefreshCw } from "lucide-react";
import { formatUsd, stablecoinDeviation } from "../lib/assessment";
import { HNT_MINT, TOKEN_2022, USDC_MINT, marketTime, type Asset, type AssetHistory, type Discovery, type Quote } from "../lib/market-types";
import { AssetExposure, AssetSafety } from "./asset-safety";

function useQuoteSource(enabled: boolean) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/market", { signal: AbortSignal.timeout(13_000) });
      if (!response.ok) throw new Error();
      const data = await response.json() as Quote;
      setQuote(data);
    } catch {
      setQuote(prev => prev ? { ...prev, availability: "stale" } : null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const onVisible = () => { if (!document.hidden) void refresh(); };
    const timer = setInterval(onVisible, 60_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [enabled, refresh]);
  return { quote, loading, refresh };
}

const PublicQuote = createContext<ReturnType<typeof useQuoteSource> | null>(null);

export function PublicQuoteProvider({ children }: { children: ReactNode }) {
  const quote = useQuoteSource(true);
  return <PublicQuote.Provider value={quote}>{children}</PublicQuote.Provider>;
}

export function useQuote() {
  const shared = useContext(PublicQuote);
  const local = useQuoteSource(!shared);
  return shared ?? local;
}

const compactUsd = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2,
});

export function Attribution({ quote }: { quote: Quote }) {
  return <a className="source-link" href={quote.link} target="_blank" rel="noreferrer">
    Data provided by {quote.source} <ArrowUpRight size={14} aria-hidden="true" />
  </a>;
}

export function QuoteDetail({ quote, amount }: { quote: Quote | null; amount?: bigint }) {
  return <div className="quote-detail">
    {quote?.price && quote.availability !== "unavailable" ? <>
      <strong>{formatUsd(quote.price, amount)} <span>{amount === undefined ? "per SOL" : "USD reference"}</span></strong>
      {amount !== undefined && <small>{formatUsd(quote.price)} per SOL. Test SOL has no cash value.</small>}
      <small>{quote.availability === "stale" ? "Stale reference. " : ""}Price updated {marketTime(quote.updatedAt === null ? null : quote.updatedAt * 1000)}</small>
      {quote.change24h !== null && Math.abs(Number(quote.change24h)) >= 10 && <small>CoinGecko reports a {quote.change24h}% move over 24 hours. The reference value can change.</small>}
      {quote.references && Object.keys(quote.references).length > 0 && <details>
        <summary>Other reference currencies</summary>
        {(Object.entries(quote.references)).map(([currency, value]) => <p key={currency}>
          {formatUsd(value, amount)?.slice(1)} {currency.toUpperCase()}
        </p>)}
      </details>}
      <Attribution quote={quote} />
    </> : <small>CoinGecko reference value is currently unavailable.</small>}
  </div>;
}

export function SolMarketPanel() {
  const { quote, loading, refresh } = useQuote();
  return <div className="market-sheet">
    <div className="market-sheet-heading"><span className="asset-icon">SOL</span><div><strong>Solana</strong><small>Native asset</small></div>
      <button type="button" className="icon-button" onClick={() => void refresh()} disabled={loading} aria-label="Refresh SOL quote">
        <RefreshCw size={18} aria-hidden="true" />
      </button>
    </div>
    <div role="status">{loading && !quote ? <small>Fetching the current CoinGecko price…</small> : <QuoteDetail quote={quote} />}</div>
    <div className="market-facts">
      <div><span>24-hour change</span><strong>{quote?.change24h ? `${quote.change24h}%` : "Unavailable"}</strong></div>
      <div><span>24-hour volume</span>{quote?.volume ? <details className="volume-detail">
        <summary aria-label={`Show exact 24-hour volume, ${compactUsd.format(Number(quote.volume))}`}><strong>{compactUsd.format(Number(quote.volume))}</strong></summary>
        <small>{formatUsd(quote.volume)}</small>
      </details> : <strong>Unavailable</strong>}</div>
    </div>
    <MarketChart quote={quote} />
  </div>;
}

function TokenHistory({ address }: { address: string }) {
  const [data, setData] = useState<AssetHistory | null>(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const response = await fetch(`/api/market?view=history&mint=${encodeURIComponent(address)}`, { signal: AbortSignal.timeout(18_000) });
      if (!response.ok) throw new Error();
      setData(await response.json());
    } catch {
      setData({ pool: null, points: [], fetchedAt: null, source: "CoinGecko" });
    } finally { setLoading(false); }
  }

  const price = (value: string) => formatUsd(value) === "$0.00" && value !== "0" ? "$" + value : formatUsd(value);
  const [hour, setHour] = useState(0);
  const first = data?.points[0];
  const last = data?.points.at(-1);
  const selected = data?.points[Math.min(hour, data.points.length - 1)];
  const missing = first && last && data ? ((last.time - first.time) / 3600_000) + 1 - data.points.length : 0;
  const move = first && last ? (Number(last.usd) / Number(first.usd) - 1) * 100 : 0;
  return <details>
    <summary>Recent price history from the top pool</summary>
    <button type="button" className="button button-quiet" disabled={loading} onClick={() => void load()}>{loading ? "Loading price history…" : "Load hourly history"}</button>
    {data && (!first || !last ? <p role="status">Hourly history is currently unavailable.</p> : <>
      <p>{data.points.length} completed hourly observations from one pool. Recorded prices moved from {price(first.usd)} to {price(last.usd)}.</p>
      {missing > 0 && <p>{missing} hourly intervals in this range have no reported observations.</p>}
      {Math.abs(move) >= 10 && <p>Closing prices moved {Math.abs(move).toFixed(1)}% {move > 0 ? "up" : "down"} across this observed window.</p>}
      {selected && <>
        <label>Inspect a completed hour<input type="range" min={0} max={data.points.length - 1} value={Math.min(hour, data.points.length - 1)}
          onChange={event => setHour(Number(event.target.value))} /></label>
        <dl className="data-grid" aria-label={marketTime(selected.time)}>
          <div><dt>Open</dt><dd>{price(selected.open)}</dd></div><div><dt>Close</dt><dd>{price(selected.usd)}</dd></div>
          <div><dt>High</dt><dd>{price(selected.high)}</dd></div><div><dt>Low</dt><dd>{price(selected.low)}</dd></div>
          <div><dt>Reported volume</dt><dd>{formatUsd(selected.volume)}</dd></div><div><dt>Hour beginning</dt><dd>{marketTime(selected.time)}</dd></div>
        </dl>
      </>}
      <p><small>{marketTime(first.time)} to {marketTime(last.time)}. Source {data.source}. Retrieved {marketTime(data.fetchedAt)}.</small></p>
      <p className="address"><small>Pool {data.pool}</small></p>
    </>)}
  </details>;
}

export function AssetInspector() {
  const [ready, setReady] = useState(false);
  const [mint, setMint] = useState("");
  const [data, setData] = useState<Asset | null>(null);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [discovery, setDiscovery] = useState<Discovery | null>(null);
  const [discovering, setDiscovering] = useState(false);
  const [scope, setScope] = useState("");
  const [discoveryNotice, setDiscoveryNotice] = useState("");
  useEffect(() => {
    const address = new URLSearchParams(window.location.search).get("mint");
    if (address && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) setMint(address);
    setReady(true);
  }, []);

  async function inspect(address: string) {
    setMint(address);
    setData(null);
    setNotice("");
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address.trim())) {
      setNotice("Enter a complete Solana token address.");
      return;
    }
    setPending(true);
    try {
      const response = await fetch(`/api/market?mint=${encodeURIComponent(address.trim())}`, {
        signal: AbortSignal.timeout(13_000),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Asset data is unavailable. Try again shortly.");
      setData(payload);
    } catch (error) {
      setNotice(error instanceof Error && !/fetch|signal/i.test(error.message)
        ? error.message : "Asset data is unavailable. Try again shortly.");
    } finally {
      setPending(false);
    }
  }

  async function discover() {
    setDiscovering(true);
    setDiscoveryNotice("");
    setDiscovery(null);
    try {
      const response = await fetch("/api/market?view=discovery" + (scope ? "&scope=" + scope : ""), { signal: AbortSignal.timeout(13_000) });
      if (!response.ok) throw new Error();
      const result = await response.json() as Discovery;
      setDiscovery(result);
      if (!result.pools.length) setDiscoveryNotice("New pool information is unavailable.");
    } catch {
      setDiscoveryNotice("New pool information is unavailable.");
    } finally { setDiscovering(false); }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void inspect(mint);
  }

  const stable = data?.address === USDC_MINT ? stablecoinDeviation(data.quote.price) : null;
  return <>
    <form className="paper-panel asset-form" onSubmit={submit}>
      <label htmlFor="mint">Solana token address</label>
      <div className="input-row">
        <input id="mint" disabled={!ready} value={mint} onChange={event => setMint(event.target.value)} maxLength={50} required spellCheck={false} autoComplete="off" placeholder="Paste the exact token address" />
        <button className="button" disabled={!ready || pending}><Search size={18} aria-hidden="true" />Check token</button>
      </div>
      <div className="actions">
        <button className="outline-chip" type="button" disabled={!ready || pending} onClick={() => void inspect(USDC_MINT)}>Inspect USDC</button>
        <button className="outline-chip" type="button" disabled={!ready || pending} onClick={() => void inspect(HNT_MINT)}>Inspect Helium</button>
      </div>
      <p className="feedback" role="status">{pending ? "Checking Solana and market sources…" : ""}</p>
      {notice && <p className="feedback feedback-error" role="alert">{notice}</p>}
    </form>
    <details className="discovery-panel">
      <summary>Discover recently tracked Solana pools</summary>
      <p>New listings can have limited liquidity. Choose a token to see its available market information.</p>
      <label>Pool coverage<select value={scope} onChange={event => { setScope(event.target.value); setDiscovery(null); }} disabled={discovering}>
        <option value="">New pools</option><option value="recent">Active pools up to 7 days old</option><option value="established">Active pools at least 7 days old</option>
      </select></label>
      {scope && <p>CoinGecko filters for at least $10,000 in reserves, $1,000 in 24-hour volume and 10 trades in 24 hours. Listings matched by these filters still need exact-mint inspection.</p>}
      <button className="button button-quiet" onClick={() => void discover()} disabled={!ready || discovering}>{discovering ? "Loading pools…" : scope ? "Find matching pools" : "Load recently added pools"}</button>
      {discoveryNotice && <p role="status">{discoveryNotice}</p>}
      {!!discovery?.pools.length && <>
        <ul className="lined-list">{discovery.pools.map(pool => <li key={pool.address}>
          <div><strong>{pool.name}</strong><small>{pool.reserve ? formatUsd(pool.reserve) : "Unavailable"} tracked reserves</small>{pool.volume && <small>{formatUsd(pool.volume)} volume in 24 hours</small>}{pool.created && Number.isFinite(Date.parse(pool.created)) && <small>Created {marketTime(Date.parse(pool.created))}</small>}</div>
          <button className="text-button" disabled={pending} onClick={() => void inspect(pool.mint)}>Check token</button>
        </li>)}</ul>
        <p>Retrieved {marketTime(discovery.fetchedAt)}. <a href={discovery.source === "CoinGecko" ? "https://www.coingecko.com/en/api" : "https://www.geckoterminal.com/"}>Data provided by {discovery.source}</a></p>
      </>}
    </details>
    {data && <div className="asset-result">
      <section className="paper-panel">
        <span className="tag">{data.identity}</span>
        <h2>{data.name ?? "Unidentified asset"}{data.symbol && ` (${data.symbol})`}</h2>
        <p className="address">{data.address}</p>
        <p>Read-only inspection. The protected account currently supports native SOL.</p>
        <dl className="data-grid">
          <div><dt>USD reference per token</dt><dd>{data.quote.price ? (formatUsd(data.quote.price) === "$0.00" && data.quote.price !== "0" ? "$" + data.quote.price : formatUsd(data.quote.price)) : "Unavailable"}</dd></div>
          <div><dt>Tracked reserves</dt><dd>{data.reserve ? formatUsd(data.reserve) : "Unavailable"}</dd></div>
          <div><dt>Trading volume, 24 hours</dt><dd>{data.quote.volume ? formatUsd(data.quote.volume) : "Unavailable"}</dd></div>
          <div><dt>Reported market cap</dt><dd>{data.cap ? formatUsd(data.cap) : "Unavailable"}</dd></div>
        </dl>
        <p>{data.quote.availability === "stale" ? "Stale cache. " : ""}Retrieved {marketTime(data.quote.fetchedAt)}. The token endpoint does not report an individual price timestamp.</p>
        {stable && <p>Stablecoin reference {stable.direction === "at" ? "at $1" : `${stable.percent} ${stable.direction} $1`}.{stable.material && " The observed difference is at least 1%."}</p>}
        <Attribution quote={data.quote} />
        {data.concerns.length > 0 && <div className="assessment"><h3>What to check</h3><ul>{data.concerns.map(concern => <li key={concern}>{concern}</li>)}</ul></div>}
      </section>
      <section className="paper-panel">
        <h2>Token details on Solana</h2>
        <p>{data.mint.status === "confirmed" ? `Confirmed on Solana mainnet at slot ${data.mint.slot}.` :
          data.mint.status === "not-found" ? "No account exists at this address." :
          data.mint.status === "unsupported" ? "This is not an initialized SPL token mint." : "Solana mint data is temporarily unavailable."}</p>
        {data.mint.status === "confirmed" && <dl className="data-grid">
          <div><dt>Token program</dt><dd className="address">{data.mint.program === TOKEN_2022 ? "Token-2022" : "SPL Token"}<br />{data.mint.program}</dd></div>
          <div><dt>Decimals</dt><dd>{data.mint.decimals ?? "Unavailable"}</dd></div>
          <div><dt>Who can create more tokens (mint authority)</dt><dd className="address">{data.mint.mintAuthority ?? "None"}</dd></div>
          <div><dt>Who can freeze token accounts (freeze authority)</dt><dd className="address">{data.mint.freezeAuthority ?? "None"}</dd></div>
          {data.mint.extensions.length > 0 && <div><dt>Reported extensions</dt><dd>{data.mint.extensions.join(", ")}</dd></div>}
        </dl>}
        <a className="source-link" href={`https://explorer.solana.com/address/${data.address}`} target="_blank" rel="noreferrer">View mainnet mint <ArrowUpRight size={15} aria-hidden="true" /></a>
      </section>
      <section className="paper-panel asset-pools">
        <h2>Trading pools and liquidity</h2>
        <p>Pool liquidity helps indicate how easily a token may be bought or sold. Actual prices and available routes can change.</p>
        {data.pools.length ? <ul className="lined-list">{data.pools.map(pool => <li key={pool.address}>
          <div><strong>{pool.name}</strong><small className="address">{pool.address}</small>
            {pool.created && Number.isFinite(Date.parse(pool.created)) && <small>Pool created {marketTime(Date.parse(pool.created))}</small>}</div>
          <div><strong>{pool.reserve ? formatUsd(pool.reserve) : "Unavailable"}</strong><small>Pool reserves</small>{pool.volume && <small>{formatUsd(pool.volume)} volume, 24 hours</small>}</div>
        </li>)}</ul> : <p>Pool information is unavailable for this mint.</p>}
        <Attribution quote={data.quote} />
        <TokenHistory address={data.address} key={data.address} />
      </section>
      <AssetExposure key={`exposure-${data.address}`} asset={data} />
      <AssetSafety key={`safety-${data.address}`} address={data.address} decimals={data.mint.decimals} />
    </div>}
  </>;
}
