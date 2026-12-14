"use client";

import { ArrowUpRight, ChevronLeft, ChevronRight, CircleCheck, CircleMinus } from "lucide-react";
import { marketTime } from "../lib/market-types";
import { useEffect, useRef, useState } from "react";

export type ProofStage = {
  actor: string;
  title: string;
  detail: string;
  receipt: {
    label: string;
    explorer: string;
    signature: string;
    slot: number;
    blockTime: number | null;
    error: unknown;
    vaultBefore: number;
    vaultAfter: number;
  };
};

type Journey = {
  amount: string; referenceValue: string | null; usdLimit: string; solLimit: string;
  recipient: string; cooldownSeconds: number; priceAt: number;
};

const ownerStates = ["Review required", "Settlement blocked", "Approval recorded", "Waiting period", "Settlement confirmed", "Request cancelled"];
const contactStates = ["Review link available", "Awaiting decision", "Exact request approved", "Waiting period applies", "Owner signed settlement", "Owner closed the request"];

export function ProofReplay({ stages, journey }: { stages: ProofStage[]; journey: Journey }) {
  const section = useRef<HTMLElement>(null);
  const [index, setIndex] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const node = section.current;
    if (!node) return;
    const media = matchMedia("(prefers-reduced-motion: reduce), (max-width: 740px), (max-height: 680px)");
    let frame = 0;
    const sync = () => {
      frame = 0;
      if (media.matches) {
        node.style.removeProperty("--replay-progress");
        return;
      }
      const rect = node.getBoundingClientRect();
      const travel = Math.max(1, rect.height - (node.firstElementChild?.getBoundingClientRect().height ?? innerHeight));
      const progress = Math.max(0, Math.min(1, -rect.top / travel));
      node.style.setProperty("--replay-progress", progress.toFixed(4));
      setIndex(Math.round(progress * (stages.length - 1)));
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(sync); };
    sync();
    setReady(true);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    media.addEventListener("change", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      media.removeEventListener("change", schedule);
    };
  }, [stages.length]);

  function move(next: number) {
    const node = section.current;
    if (!node || next < 0 || next >= stages.length) return;
    if (matchMedia("(prefers-reduced-motion: reduce), (max-width: 740px), (max-height: 680px)").matches) {
      setIndex(next);
      return;
    }
    const rect = node.getBoundingClientRect();
    const travel = rect.height - (node.firstElementChild?.getBoundingClientRect().height ?? innerHeight);
    window.scrollTo({ top: scrollY + rect.top + travel * next / (stages.length - 1), behavior: "smooth" });
  }

  const stage = stages[index];
  return <section className="proof-replay" ref={section} id="protection" data-testid="proof-replay" aria-labelledby="replay-title"
    style={{ "--stage-count": stages.length } as React.CSSProperties}>
    <div className="proof-pin">
      <div className="container replay-inner">
        <header className="replay-intro">
          <p className="console-kicker">Historical Solana devnet evidence</p>
          <h2 id="replay-title">A payment Solana held for family review.</h2>
        </header>
        <div className="replay-layout">
          <div className="execution-stage">
            <div className="execution-track" aria-hidden="true"><span /></div>
            <div className="journey-phones" data-stage={index}>
              <div className="journey-phone journey-owner" aria-label="Historical owner screen">
                <small>Your protected account</small>
                <strong>{journey.amount} SOL</strong>
                <span>{journey.referenceValue} reference value</span>
                <span>USD limit {journey.usdLimit}</span>
                <span>SOL limit {journey.solLimit} SOL</span>
                <span className="tag">{ownerStates[index]}</span>
              </div>
              <span className="journey-connection" aria-hidden="true"><span /></span>
              <div className="journey-phone journey-contact" aria-label="Historical trusted contact screen">
                <small>Review a payment</small>
                <strong>{journey.amount} SOL</strong>
                <span title={journey.recipient}>Recipient {journey.recipient.slice(0, 5)}…{journey.recipient.slice(-5)}</span>
                <span>{journey.cooldownSeconds}-second test wait</span>
                <span className="tag">{contactStates[index]}</span>
              </div>
            </div>
            <div className="execution-paper" key={stage.receipt.signature}>
              <div className="execution-meta"><span>{marketTime(stage.receipt.blockTime === null ? null : stage.receipt.blockTime * 1000)}</span><span>Slot {stage.receipt.slot.toLocaleString("en-US")}</span></div>
              <strong>{stage.receipt.error ? "Protection rule enforced" : "Confirmed on Solana"}</strong>
              <span className={stage.receipt.error ? "receipt-denied" : "receipt-confirmed"}>
                {stage.receipt.error ? <CircleMinus size={18} /> : <CircleCheck size={18} />}
                {stage.receipt.error ? "Recorded rejection" : "Confirmed transaction"}
              </span>
              <details><summary>Technical details</summary>
                <p className="execution-signature">{stage.receipt.signature}</p>
                <small>{stage.receipt.label}</small>
                {stage.receipt.error != null && <small> · Program error {JSON.stringify(stage.receipt.error)}</small>}
              </details>
              <a className="source-link" href={stage.receipt.explorer}>View transaction <ArrowUpRight size={16} aria-hidden="true" /></a>
            </div>
          </div>
          <div className="replay-explanation">
            <div key={stage.title} className="replay-copy">
              <span className="console-kicker">{stage.actor}</span>
              <h3>{stage.title}</h3>
              <p>{stage.detail}</p>
              <small>{index === 3 || index === 5
                ? "The selected receipt is from another request. The screens above retain the adaptive proof values for context."
                : `CoinGecko reference observed ${marketTime(journey.priceAt * 1000)}.`}</small>
            </div>
            <div className="replay-controls" aria-label="Receipt replay controls">
              <button type="button" className="icon-button" aria-label="Previous receipt" onClick={() => move(index - 1)} disabled={!ready || index === 0}><ChevronLeft aria-hidden="true" /></button>
              <span>{index + 1} of {stages.length}</span>
              <button type="button" className="icon-button" aria-label="Next receipt" onClick={() => move(index + 1)} disabled={!ready || index === stages.length - 1}><ChevronRight aria-hidden="true" /></button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </section>;
}
