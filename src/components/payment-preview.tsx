"use client";

import { ArrowUpRight, RefreshCw } from "lucide-react";
import { useState } from "react";
import { formatUsd, parseSol } from "../lib/assessment";
import { assessedValue, usdMicros } from "../lib/protection";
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
  const amount = enteredAmount(quantity);
  const limit = /^\d{1,14}(\.\d{1,2})?$/.test(ceiling.trim()) ? usdMicros(ceiling.trim()) : null;
  const price = quote?.price && quote.availability === "fresh" ? usdMicros(quote.price, true) : null;
  const value = amount !== null && price !== null ? assessedValue(price, amount) : null;
  const outcome = price === null
    ? loading ? "Loading CoinGecko price" : "Current market evidence unavailable"
    : amount === null || limit === null
      ? "Enter an amount and a USD limit"
      : price * amount > limit * 1_000_000_000n ? "Trusted review required" : "Within the routine USD limit";

  return <div className="price-console">
    <div className="console-header">
      <div><span className="console-kicker">CoinGecko reference · SOL / USD</span>
        <strong>{quote?.price ? formatUsd(quote.price) : "Unavailable"}</strong>
        <small>{quote?.updatedAt ? (quote.availability === "stale" ? "Stale · " : "") + marketTime(quote.updatedAt * 1000) : "Price timestamp unavailable"}</small>
      </div>
      <button type="button" className="icon-button" aria-label="Refresh SOL quote" disabled={loading} onClick={() => void refresh()}><RefreshCw size={18} aria-hidden="true" /></button>
    </div>
    <div className="console-fields">
      <label>Payment amount (SOL)<input value={quantity} onChange={event => setQuantity(event.target.value)} inputMode="decimal" maxLength={21} aria-invalid={quantity.length > 0 && amount === null} /></label>
      <label>Routine limit (USD)<input value={ceiling} onChange={event => setCeiling(event.target.value)} inputMode="decimal" maxLength={17} aria-invalid={ceiling.length > 0 && limit === null} /></label>
    </div>
    <div className="console-outcome" role="status">
      <strong>{outcome}</strong>
      {value && <span>{value} reference value</span>}
    </div>
    <p>This checks only the USD limit. Your protected account also applies recipient, SOL, review and waiting rules.</p>
    <div className="actions">
      {quote && <Attribution quote={quote} />}
      <Voice text="Enter a payment amount in Solana and a routine spending limit in dollars. KinShield compares the amount using the latest CoinGecko price. In your protected account, your other payment rules still apply." />
      <a href="/app" className="source-link">Open app <ArrowUpRight size={15} aria-hidden="true" /></a>
    </div>
  </div>;
}
