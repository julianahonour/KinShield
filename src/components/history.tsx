"use client";

import { useEffect, useState } from "react";
import { formatUsd } from "../lib/assessment";
import { marketTime, type MarketHistory } from "../lib/market-types";

export function MarketChart() {
  const [data, setData] = useState<MarketHistory | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    fetch("/api/market?view=history", { signal: AbortSignal.timeout(13_000) })
      .then(response => { if (!response.ok) throw new Error(); return response.json(); })
      .then(payload => { if (active) setData(payload); })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const start = data?.points[0];
  const last = data?.points.at(-1);
  if (!data || !start || !last || data.points.length < 2) return <p className="market-chart">{loading ? "Loading seven-day price history…" : "Seven-day price history is unavailable."}</p>;
  const values = data.points.map(point => Number(point.usd));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = max - min || 1;
  const timespan = last.time - start.time || 1;
  const points = data.points.map((point, index) => `${4 + (point.time - start.time) / timespan * 392},${88 - (values[index] - min) / spread * 80}`).join(" ");
  return <figure className="market-chart" aria-label="Seven-day SOL price history">
    <figcaption>Seven-day SOL price history</figcaption>
    <svg viewBox="0 0 400 94" preserveAspectRatio="none" className="market-line" role="img" aria-label={`SOL moved from ${formatUsd(start.usd)} to ${formatUsd(last.usd)} over the period shown`}>
      <polyline points={points} pathLength="1" fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
    <div><small>{formatUsd(start.usd)} starting price</small><small>{formatUsd(last.usd)} latest price</small></div>
    <small>History retrieved {marketTime(data.fetchedAt)}. <a href={data.link}>Data provided by CoinGecko</a></small>
  </figure>;
}
