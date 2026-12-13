"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Clock3, ShieldCheck } from "lucide-react";
import { formatSol, formatUsd, parseSol } from "../lib/assessment";
import { usdMicros } from "../lib/protection";

export function AdaptiveShowcase() {
  const [quantity, setQuantity] = useState("1");
  const [limit, setLimit] = useState("150");
  const [price, setPrice] = useState(120);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  let value = 0n;
  let ceiling = 0n;
  let tokenAmount = 0n;
  let valid = true;
  try {
    tokenAmount = parseSol(quantity);
    ceiling = usdMicros(limit) ?? 0n;
    value = tokenAmount * BigInt(price) * 1_000_000n;
    valid = ceiling > 0n;
  } catch { valid = false; }
  const review = valid && value > ceiling * 1_000_000_000n;
  const footage = valid ? Math.min(100, Number(value * 66n / (ceiling * 1_000_000_000n))) : 0;

  return <section className="adaptive-section" aria-labelledby="adaptive-heading">
    <div className="container adaptive-layout">
      <div className="section-lead">
        <h2 id="adaptive-heading">The amount stays the same. The rules can change.</h2>
        <p>See how the same SOL payment can move from routine to trusted review as its reference value crosses your personal USD limit.</p>
        <p><strong>Illustrative example.</strong> Adjust the numbers without connecting a wallet.</p>
      </div>
      <div className="adaptive-demo form-stack">
        <div className="field-pair">
          <label>Payment (SOL)<input inputMode="decimal" disabled={!ready} value={quantity} onChange={event => setQuantity(event.target.value)} maxLength={22} /></label>
          <label>Routine limit (USD)<input inputMode="decimal" disabled={!ready} value={limit} onChange={event => setLimit(event.target.value)} maxLength={19} /></label>
        </div>
        <label className="adaptive-price">Reference price per SOL <output>${price}</output>
          <input type="range" min={50} max={250} disabled={!ready} value={price} onChange={event => setPrice(Number(event.target.value))} />
        </label>
        <div className="adaptive-meter" aria-hidden="true">
          <div className={review ? "adaptive-fill adaptive-fill-review" : "adaptive-fill"} style={{ transform: `scaleX(${footage / 100})` }} />
          <span />
        </div>
        <div className="adaptive-result" role="status">
          {review ? <Clock3 aria-hidden="true" /> : <ShieldCheck aria-hidden="true" />}
          <div><strong>{valid ? review ? "Trusted review required" : "Within the routine USD limit" : "Enter a valid payment and limit"}</strong>
            {valid && <small>{formatSol(tokenAmount)} SOL <ArrowRight size={13} aria-hidden="true" /> {formatUsd(String(price), tokenAmount)} reference value</small>}</div>
        </div>
        <small>The example assumes the payment meets the owner’s SOL and recipient rules.</small>
      </div>
    </div>
  </section>;
}
