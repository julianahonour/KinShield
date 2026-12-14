"use client";

import { ArrowUpRight, RefreshCw } from "lucide-react";
import { useState } from "react";
import { formatUsd, parseSol } from "../lib/assessment";
import { assessedValue, usdMicros, usdText } from "../lib/protection";
import { marketTime } from "../lib/market-types";
import { Attribution, useQuote } from "./market-panels";
import { Voice } from "./voice";

function enteredAmount(value: string) {
  try { return parseSol(value); }
  catch { return null; }
}

export function PaymentPreview() {
  const { quote, loading, refresh } = useQuote();
  const [quantity, setQuantity] = useState("");
  const [ceiling, setCeiling] = useState("");
  const [recipient, setRecipient] = useState("");
  const [tokenLimit, setTokenLimit] = useState("");
  const amount = enteredAmount(quantity);
  const limit = /^\d{1,14}(\.\d{1,2})?$/.test(ceiling.trim()) ? usdMicros(ceiling.trim()) : null;
  const price = quote?.price && quote.availability === "fresh" ? usdMicros(quote.price, true) : null;
  const value = amount !== null && price !== null ? assessedValue(price, amount) : null;
  const compared = price !== null && amount !== null && limit !== null ? price * amount - limit * 1_000_000_000n : null;
  const difference = compared === null ? null : formatUsd(usdText(((compared < 0n ? -compared : compared) + 500_000_000n) / 1_000_000_000n));
  const ratio = price !== null && amount !== null && limit !== null ? price * amount * 100n / (limit * 1_000_000_000n) : 0n;
  const meterFill = Number(ratio > 150n ? 150n : ratio) / 150;
  const solLimit = enteredAmount(tokenLimit);
  const exceedsSolLimit = solLimit !== null && amount !== null && amount > solLimit;
  const stale = Boolean(quote?.price && quote.availability === "stale");
  const needsReview = compared !== null && (compared > 0n || exceedsSolLimit || recipient === "new");
  const outcome = price === null
    ? loading ? "Fetching the current CoinGecko price…" : stale ? "An updated assessment is needed" : "Current market information is unavailable"
    : amount === null || limit === null
      ? "Enter an amount and your spending limit"
      : needsReview ? "Additional review required" : "Within your spending limit";

  return <div className="price-console">
    <div className="console-header">
      <div><span className="console-kicker">CoinGecko reference · SOL / USD</span>
        <strong>{quote?.price ? formatUsd(quote.price) : loading ? "Fetching price…" : "Price unavailable"}</strong>
        {quote?.updatedAt != null && <small>{stale ? "Last observed " : "Observed "}{marketTime(quote.updatedAt * 1000)}</small>}
        {!loading && !quote?.price && <small>Try refreshing for a current price.</small>}
      </div>
      <button type="button" className="icon-button" aria-label="Refresh SOL quote" disabled={loading} onClick={() => void refresh()}><RefreshCw size={18} aria-hidden="true" /></button>
    </div>
    <div className="console-fields">
      <label>Payment amount (SOL)<input value={quantity} onChange={event => setQuantity(event.target.value)} inputMode="decimal" maxLength={21} aria-invalid={quantity.length > 0 && amount === null} /></label>
      <label>Your spending limit ($)<input value={ceiling} onChange={event => setCeiling(event.target.value)} inputMode="decimal" maxLength={17} aria-invalid={ceiling.length > 0 && limit === null} /></label>
    </div>
    <details className="preview-conditions">
      <summary>Check additional payment conditions</summary>
      <div className="console-fields">
        <label>Is this your configured known recipient?<select value={recipient} onChange={event => setRecipient(event.target.value)}>
          <option value="">Choose if applicable</option><option value="known">Yes, known under my rules</option><option value="new">No, unfamiliar</option>
        </select></label>
        <label>Optional SOL spending limit<input value={tokenLimit} onChange={event => setTokenLimit(event.target.value)} inputMode="decimal" maxLength={21} aria-invalid={tokenLimit.length > 0 && solLimit === null} /></label>
      </div>
    </details>
    <div className="console-outcome" role="status">
      <strong>{outcome}</strong>
      {value && <span>{value} reference value</span>}
      {recipient === "new" && <small>An unfamiliar recipient also needs a trusted contact’s review.</small>}
      {compared !== null && compared > 0n && <small>Payment exceeds your configured dollar limit.</small>}
      {exceedsSolLimit && <small>This amount also exceeds your entered SOL limit.</small>}
    </div>
    {compared !== null && <div className="payment-threshold">
      <div className="payment-threshold-bar" aria-hidden="true"><i className={compared > 0n ? "threshold-above" : ""} style={{ transform: `scaleX(${meterFill})` }} /><span /></div>
      <small>{compared === 0n ? "At your spending limit." : `${difference} ${compared > 0n ? "above" : "below"} your spending limit.`}</small>
    </div>}
    <p>This check uses the limits you enter. Your protected account also applies its saved rules, including any waiting period.</p>
    <div className="actions">
      {quote && <Attribution quote={quote} />}
      <Voice text="Enter a payment amount in Solana and a routine spending limit in dollars. KinShield compares the amount using the latest CoinGecko price. In your protected account, your other payment rules still apply." />
      <a href="/app" className="source-link">Open app <ArrowUpRight size={15} aria-hidden="true" /></a>
    </div>
  </div>;
}
