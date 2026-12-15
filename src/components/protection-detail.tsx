import { MonitorObservations } from "./monitor-observations";
import type { Session } from "./wallet";
import type { MarketRules, Payment } from "../lib/chain";
import { marketTime, type Quote } from "../lib/market-types";
import { assessedValue, materialChange, usdMicros, usdText } from "../lib/protection";

export function MarketSettings({ rules }: { rules: MarketRules | null }) {
  if (!rules) return <p>Market-aware safeguards are off.</p>;
  return <dl className="data-grid">
    <div><dt>Routine reference limit</dt><dd>${usdText(rules.usdLimit)} USD</dd></div>
    <div><dt>Material change</dt><dd>{rules.changeBps / 100}%</dd></div>
    <div><dt>Maximum quote age</dt><dd>{rules.maxAge} seconds</dd></div>
    <div><dt>Assessment verifier</dt><dd className="address">{rules.verifier.toBase58()}</dd></div>
  </dl>;
}

export function SignedAssessment({ price, amount, marketAt }: { price: bigint; amount: bigint; marketAt: number }) {
  return <p><strong>{assessedValue(price, amount)}</strong> reference value. Data by{" "}
    <a href="https://www.coingecko.com/en/coins/solana" target="_blank" rel="noreferrer">CoinGecko</a>, {marketTime(marketAt * 1000)}.</p>;
}

export function MarketTimeline({ payment, now, rules, reference, session }: {
  payment: Payment; now: number; rules?: MarketRules | null; reference?: Quote | null; session?: Session;
}) {
  const market = payment.market;
  if (!market) return null;
  const active = payment.status === "Pending" || payment.status === "Approved";
  const price = active && reference?.availability === "fresh" && reference.price ? usdMicros(reference.price, true) : null;
  const change = rules && price && materialChange(rules, market, price, payment.amount);
  return <details className="market-timeline">
    <summary>Protection continues while your payment waits</summary>
    <dl className="data-grid">
      <div><dt>At request</dt><dd>{assessedValue(market.initialPrice, payment.amount)} <small>{marketTime(market.initialMarketAt * 1000)}</small></dd></div>
      <div><dt>Latest recorded assessment</dt><dd>{assessedValue(market.latest, payment.amount)} <small>{marketTime(market.marketAt * 1000)}</small></dd></div>
      <div><dt>Review generation</dt><dd>{(market.generation + 1n).toString()} {market.generation > 0n && "after a material change"}</dd></div>
      <div><dt>Evidence validity</dt><dd>{now >= market.expires ? "Fresh assessment required" : `Until ${marketTime(market.expires * 1000)}`}</dd></div>
    </dl>
    {change && <p role="status">The reference value changed enough to need a new assessment. Record the updated assessment before relying on the current review. A new review and waiting period may apply.</p>}
    <p>CoinGecko supplies the price. KinShield signs the assessment. Solana records the result and decides whether the payment needs review.</p>
    <p className="address">Latest evidence digest {market.evidence}</p>
    {active && session && <MonitorObservations key={payment.account.toBase58() + session.pubkey.toBase58()} session={session} request={payment.account.toBase58()} amount={payment.amount} />}
  </details>;
}
