"use client";

import { useEffect, useId, useRef, useState } from "react";
import { formatUsd } from "../lib/assessment";
import { marketTime, type MarketHistory, type Quote } from "../lib/market-types";

const tickTime = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", hour: "numeric", hourCycle: "h23" });
const tickDate = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
const ranges = [1, 7, 30] as const;
type Days = typeof ranges[number];

export function MarketChart({ quote }: { quote: Quote | null }) {
  const [days, setDays] = useState<Days>(7);
  const [data, setData] = useState<MarketHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [activePoint, setActivePoint] = useState<number | null>(null);
  const [width, setWidth] = useState(320);
  const plot = useRef<HTMLDivElement>(null);
  const gradient = useId();

  useEffect(() => {
    const element = plot.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(220, Math.round(entry.contentRect.width))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const res = await fetch(`/api/market?view=history&days=${days}`, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(13_000)]),
        });
        if (!res.ok) throw Error();
        const payload = await res.json() as MarketHistory;
        if (!controller.signal.aborted) {
          setData(previous => payload.points.length < 2 && previous ? { ...previous, stale: true } : payload);
        }
      } catch {
        if (!controller.signal.aborted) setData(previous => previous ? { ...previous, stale: true } : null);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
        pending = false;
      }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 300_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [days]);

  const points = data?.points ?? [];
  const last = points.at(-1);
  const appendQuote = last && quote?.availability === "fresh" && quote.price && quote.updatedAt &&
    quote.updatedAt * 1000 > last.time;
  const series = appendQuote ? [...points, { time: quote.updatedAt! * 1000, usd: quote.price! }] : points;
  const start = series[0];
  const end = series.at(-1);
  const duration = Math.max(1, (end?.time ?? 0) - (start?.time ?? 0));
  const values = series.map(point => Number(point.usd));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const margin = Math.max((max - min) * .12, max * .001, .01);
  const low = min - margin;
  const high = max + margin;
  const height = 196;
  const top = 12;
  const bottom = 165;
  const right = width - 72;
  const left = 8;
  const x = (time: number) => left + (time - start.time) / duration * (right - left);
  const y = (usd: number) => bottom - (usd - low) / (high - low) * (bottom - top);
  const selected = series[Math.min(activePoint ?? series.length - 1, series.length - 1)];

  return <figure className="market-chart sol-history" aria-label="SOL price history">
    <figcaption>SOL price history</figcaption>
    <div className="history-ranges" role="group" aria-label="SOL chart time range">
      {ranges.map(range => <button key={range} type="button" aria-pressed={days === range} onClick={() => {
        if (days === range) return;
        setLoading(true);
        setData(null);
        setActivePoint(null);
        setDays(range);
      }}>{range} {range === 1 ? "day" : "days"}</button>)}
    </div>
    <div ref={plot} className="sol-plot">
      {start && end && series.length >= 2 ? <>
        <div className="plot-readout" aria-live="off">
          <strong>{formatUsd(selected.usd)}</strong>
          <span>{activePoint === null ? "Latest plotted price" : "Selected price"} · {marketTime(selected.time)}</span>
        </div>
        <div className="plot-canvas"><svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="SOL prices in US dollars over time"
          onPointerMove={event => {
            const bounds = event.currentTarget.getBoundingClientRect();
            const position = event.clientX - bounds.left;
            if (position < left || position > right) return;
            const time = start.time + (position - left) / (right - left) * duration;
            const next = series.findIndex(point => point.time >= time);
            if (next <= 0) setActivePoint(Math.max(0, next));
            else setActivePoint(time - series[next - 1].time < series[next].time - time ? next - 1 : next);
          }} onPointerLeave={() => setActivePoint(null)}>
          <defs><linearGradient id={gradient} x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".18" /><stop offset="100%" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
          {[0, 1, 2, 3].map(i => {
            const value = low + (high - low) * i / 3;
            return <g key={i}><line className="plot-grid" x1={left} x2={right} y1={y(value)} y2={y(value)} />
              <text x={right + 8} y={y(value)} dy=".33em">{formatUsd(String(value.toFixed(2)))}</text></g>;
          })}
          {[0, 1, 2].map(i => {
            const time = start.time + duration * i / 2;
            return <text key={i} x={x(time)} y={188} textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>
              {days === 1 ? tickTime.format(time) + ":00" : tickDate.format(time)}
            </text>;
          })}
          <polygon points={`${left},${bottom} ${series.map(point => `${x(point.time)},${y(Number(point.usd))}`).join(" ")} ${right},${bottom}`}
            fill={`url(#${gradient})`} />
          <polyline className="sol-plot-line" points={series.map(point => `${x(point.time)},${y(Number(point.usd))}`).join(" ")} />
          <circle className="plot-latest" cx={x(end.time)} cy={y(Number(end.usd))} r={4} />
          {activePoint !== null && <>
            <line className="plot-crosshair" x1={x(selected.time)} x2={x(selected.time)} y1={top} y2={bottom} />
            <line className="plot-crosshair" x1={left} x2={right} y1={y(Number(selected.usd))} y2={y(Number(selected.usd))} />
            <circle className="plot-point" cx={x(selected.time)} cy={y(Number(selected.usd))} r={4} />
          </>}
        </svg>
        {activePoint !== null && <div className="plot-tooltip" role="tooltip"
          style={{ left: Math.max(4, Math.min(right - 146, x(selected.time) + 10)), top: y(Number(selected.usd)) > 76 ? y(Number(selected.usd)) - 63 : y(Number(selected.usd)) + 10 }}>
          <strong>{formatUsd(selected.usd)}</strong><small>{marketTime(selected.time)}</small>
        </div>}</div>
        <label className="chart-scrubber">Inspect a price
          <input type="range" min={0} max={series.length - 1} value={Math.min(activePoint ?? series.length - 1, series.length - 1)}
            aria-valuetext={`${formatUsd(selected.usd)} at ${marketTime(selected.time)}`}
            onChange={event => setActivePoint(Number(event.target.value))} />
        </label>
      </> : <p role="status">{loading ? "Loading SOL price history…" : "SOL price history is unavailable."}</p>}
    </div>
    {data?.stale && <p role="status">Price history is stale. Showing the last available observations.</p>}
    <small>Chart times are in UTC. {data?.fetchedAt && <>History retrieved {marketTime(data.fetchedAt)}. </>}
      <a href={data?.link ?? "https://www.coingecko.com/en/coins/solana"}>Data provided by CoinGecko</a>
    </small>
  </figure>;
}
