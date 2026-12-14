"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Clock3, KeyRound, Route, ScanSearch, UsersRound } from "lucide-react";
import { assessPayment, formatSol, parseSol } from "../lib/assessment";
import { Voice } from "./voice";

const stage = [
  { icon: KeyRound, title: "Set your own safety limits", text: "Choose how much you can send without needing an additional review." },
  { icon: ScanSearch, title: "Know what you're sending", text: "KinShield checks the current market value and explains important information about your payment." },
  { icon: UsersRound, title: "Ask someone you trust", text: "If a payment falls outside your limits or other rules, your trusted contact can review the exact request." },
  { icon: Route, title: "Stay in control", text: "Once your safety conditions are met, you decide whether to complete or cancel the payment." },
];

export function Flow() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let handle = 0;
    const update = () => {
      const { top, height } = root.getBoundingClientRect();
      const progress = Math.max(0, Math.min(1, (window.innerHeight * 0.87 - top) / (height + window.innerHeight * 0.15)));
      root.style.setProperty("--payment-progress", String(progress));
    };
    const scroll = () => {
      cancelAnimationFrame(handle);
      handle = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", scroll);
    return () => {
      cancelAnimationFrame(handle);
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", scroll);
    };
  }, []);

  return <div ref={ref} className="payment-flow" data-testid="payment-flow">
    <div className="flow-line" aria-hidden="true"><div className="flow-fill" /></div>
    <ol>
      {stage.map(({ icon: Icon, title, text }) => <li key={title}>
        <span className="flow-icon"><Icon size={26} aria-hidden="true" /></span>
        <h3>{title}</h3><p>{text}</p>
      </li>)}
    </ol>
  </div>;
}

export function FraudCounter() {
  const ref = useRef<HTMLSpanElement>(null);
  const [count, setCount] = useState("3");
  useEffect(() => {
    const node = ref.current;
    if (!node || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const render = (time: number) => {
        const progress = Math.min(1, (time - start) / 950);
        setCount(progress === 1 ? "3" : (3 * (1 - (1 - progress) ** 4)).toFixed(1));
        if (progress < 1) frame = requestAnimationFrame(render);
      };
      frame = requestAnimationFrame(render);
    }, { threshold: 0.5 });
    observer.observe(node);
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  return <span className="fraud-number"><span ref={ref} aria-hidden="true" className="count-visual" data-count={`$${count} billion`} /><span className="screen-reader">$3 billion</span></span>;
}

export function Walkthrough() {
  const [amount, setAmount] = useState("2.5");
  const [limit, setLimit] = useState("1");
  const [recipient, setRecipient] = useState("new");
  const [wait, setWait] = useState("120");
  const [step, setStep] = useState<"decision" | "approved" | "complete" | "declined">("decision");

  let evaluated: ReturnType<typeof assessPayment> | null = null;
  let value = "";
  try {
    const threshold = parseSol(limit);
    const lamports = parseSol(amount);
    value = formatSol(lamports);
    evaluated = assessPayment({
      amount: lamports, known: recipient === "known", limit: threshold,
      remaining: threshold * 2n, cooldownSeconds: Number(wait),
    });
  } catch { /* Invalid or incomplete illustrative input stays visible in the form. */ }

  return <div className="walk-grid">
    <div className="walk-settings">
      <h3>Set the payment details</h3>
      <div className="field-pair">
        <label>Payment amount (SOL)<input inputMode="decimal" value={amount} onChange={event => { setAmount(event.target.value); setStep("decision"); }} /></label>
        <label>Payment limit (SOL)<input inputMode="decimal" value={limit} onChange={event => { setLimit(event.target.value); setStep("decision"); }} /></label>
      </div>
      <div className="field-pair">
        <label>Recipient<select aria-label="Recipient" value={recipient} onChange={event => { setRecipient(event.target.value); setStep("decision"); }}>
          <option value="new">New recipient</option><option value="known">Known recipient</option>
        </select></label>
        <label>Cooling-off period<select aria-label="Cooling-off period" value={wait} onChange={event => { setWait(event.target.value); setStep("decision"); }}>
          <option value="0">None</option><option value="120">2 minutes</option><option value="3600">1 hour</option>
        </select></label>
      </div>
      <div className="walk-note"><Clock3 size={18} aria-hidden="true" /><span>Illustrative scenario. No wallet or funds are involved.</span></div>
    </div>
    <div className="walk-outcome" data-review={evaluated?.review ?? false}>
      <div className="outcome-head"><span>Payment review</span><span className="tag">Simulation</span></div>
      <div key={evaluated?.title ?? "invalid"} className="outcome-body">
        <p className="review-amount">{value || "—"} <span>SOL</span></p>
        <div className="result-heading" aria-live="polite">
          <span className="result-icon">{evaluated?.review && step === "decision" ? <Clock3 size={19} aria-hidden="true" /> : <Check size={19} aria-hidden="true" />}</span>
          <strong>{!evaluated ? "Check the payment amount and limit" : step === "approved" ?
            evaluated.cooldownSeconds ? "Approved. Waiting period active." : "Approved. Ready to send." :
            step === "complete" ? "Payment settled in simulation" :
            step === "declined" ? "Payment declined in simulation" : evaluated.title}</strong>
        </div>
        {evaluated && <>
          <p>{evaluated.explanation}</p>
          {evaluated.reasons.length > 0 && <ul>{evaluated.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}
          <div className="actions walkthrough-actions">
            {step === "decision" && evaluated.review && <>
              <button className="button" type="button" onClick={() => setStep("approved")}>Simulate approval</button>
              <button className="button button-quiet" type="button" onClick={() => setStep("declined")}>Simulate decline</button>
            </>}
            {((step === "decision" && !evaluated.review) || step === "approved") &&
              <button className="button" type="button" onClick={() => setStep("complete")}>
                {step === "approved" && evaluated.cooldownSeconds ? "Simulate waiting and settlement" : "Simulate settlement"} <ArrowRight size={16} aria-hidden="true" />
              </button>}
            {step !== "decision" && <button className="text-button" onClick={() => setStep("decision")}>Reset scenario</button>}
          </div>
          <Voice text={`${evaluated.explanation} ${evaluated.reasons.join(" ")}`} />
        </>}
      </div>
    </div>
  </div>;
}
