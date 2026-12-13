"use client";

import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { marketTime } from "../lib/market-types";
import type { ProofStage } from "./protection-replay";

function EvidenceCount({ value }: { value: number }) {
  const node = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (!node.current || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      function tick(now: number) {
        const ratio = Math.min(1, (now - start) / 800);
        setShown(Math.round(value * (1 - (1 - ratio) ** 3)));
        if (ratio < 1) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    });
    observer.observe(node.current);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [value]);
  return <strong className="evidence-count"><span aria-hidden="true" ref={node}>{shown}</span><span className="screen-reader">{value}</span></strong>;
}

export function EvidenceRail({ receipts, receiptCount, rejectionCount }: {
  receipts: ProofStage["receipt"][]; receiptCount: number; rejectionCount: number;
}) {
  const rail = useRef<HTMLUListElement>(null);
  const [paused, setPaused] = useState(true);
  useEffect(() => {
    if (paused) return;
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const track = rail.current;
    if (!track) return;
    const timer = setInterval(() => {
      if (motion.matches || document.hidden || track.matches(":hover, :focus-within")) return;
      advance(1);
    }, 3500);
    return () => clearInterval(timer);
  }, [paused]);

  function advance(direction: number) {
    const track = rail.current;
    if (!track) return;
    const end = track.scrollWidth - track.clientWidth;
    const stride = (track.firstElementChild?.getBoundingClientRect().width ?? track.clientWidth) + 16;
    const target = direction === 1 && track.scrollLeft >= end - 2 ? 0
      : direction === -1 && track.scrollLeft < 2 ? end : track.scrollLeft + stride * direction;
    track.scrollTo({ left: target, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }

  return <section className="forest-section evidence-carousel" aria-labelledby="evidence-carousel-title">
    <div className="container">
      <div className="evidence-carousel-heading">
        <div><h2 id="evidence-carousel-title">Protection you can verify.</h2><p>Historical Solana devnet records from dedicated test accounts.</p></div>
        <div className="evidence-metrics">
          <div><EvidenceCount value={receiptCount} /><span>Recorded transactions</span></div>
          <div><EvidenceCount value={rejectionCount} /><span>Recorded rejections</span></div>
        </div>
      </div>
      <ul className="receipt-rail" ref={rail}>
        {receipts.map(receipt => <li key={receipt.signature}>
          <small>{receipt.error ? "Recorded rejection" : "Confirmed"} · {marketTime(receipt.blockTime === null ? null : receipt.blockTime * 1000)}</small>
          <strong>{receipt.label}</strong>
          <code>{receipt.signature}</code>
          <a className="source-link" href={receipt.explorer}>Open Solana devnet receipt <ArrowUpRight size={16} aria-hidden="true" /></a>
        </li>)}
      </ul>
      <div className="actions evidence-carousel-actions">
        <button type="button" className="button button-light" aria-label="Previous evidence record" onClick={() => advance(-1)}><ChevronLeft size={20} aria-hidden="true" /></button>
        <button type="button" className="button button-light" aria-label="Next evidence record" onClick={() => advance(1)}><ChevronRight size={20} aria-hidden="true" /></button>
        <button type="button" className="button button-light" onClick={() => setPaused(!paused)}>{paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}{paused ? "Play evidence carousel" : "Pause evidence carousel"}</button>
        <a className="button button-light" href="/evidence">Browse all evidence <ArrowUpRight size={16} aria-hidden="true" /></a>
      </div>
    </div>
  </section>;
}

const technologies = [
  ["CoinGecko", "Independent market and token data"],
  ["Solana", "Payment authorization and settlement"],
  ["Jupiter", "Read-only conversion estimates"],
];

export function TechnologyMarquee() {
  const [paused, setPaused] = useState(false);
  return <section className="technology-marquee" aria-label="Technologies used" data-paused={paused}>
    <div className="container technology-controls"><button className="button button-quiet" type="button" onClick={() => setPaused(!paused)}>
      {paused ? "Resume technology movement" : "Pause technology movement"}
    </button></div>
    <div className="technology-track">
      {[0, 1].map(copy => <ul key={copy} aria-hidden={copy === 1}>
        {technologies.map(([name, use]) => <li key={name}><strong>{name}</strong><span>{use}</span></li>)}
      </ul>)}
    </div>
  </section>;
}
