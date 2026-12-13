"use client";

import { ArrowUpRight, ChevronLeft, ChevronRight, CircleCheck, CircleMinus } from "lucide-react";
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
    error: unknown;
    vaultBefore: number;
    vaultAfter: number;
  };
};

export function ProofReplay({ stages }: { stages: ProofStage[] }) {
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
            <div className="execution-paper" key={stage.receipt.signature}>
              <div className="execution-meta"><span>Solana devnet</span><span>Slot {stage.receipt.slot.toLocaleString("en-US")}</span></div>
              <strong>{stage.receipt.label}</strong>
              <span className={stage.receipt.error ? "receipt-denied" : "receipt-confirmed"}>
                {stage.receipt.error ? <CircleMinus size={18} /> : <CircleCheck size={18} />}
                {stage.receipt.error ? "Recorded rejection" : "Confirmed transaction"}
              </span>
              <p className="execution-signature">{stage.receipt.signature}</p>
              <a className="source-link" href={stage.receipt.explorer}>View transaction <ArrowUpRight size={16} aria-hidden="true" /></a>
            </div>
          </div>
          <div className="replay-explanation">
            <div key={stage.title} className="replay-copy">
              <span className="console-kicker">{stage.actor}</span>
              <h3>{stage.title}</h3>
              <p>{stage.detail}</p>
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
