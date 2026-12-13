import { ArrowDown, ArrowUpRight, Check, CircleMinus } from "lucide-react";
import { PaymentPreview } from "../components/payment-preview";
import { ProofReplay, type ProofStage } from "../components/protection-replay";
import { SolMarketPanel } from "../components/market-panels";
import adaptive from "../../evidence/devnet-adaptive.json";
import original from "../../evidence/devnet.json";

function stage(reports: typeof adaptive.reports | typeof original.reports, label: string, actor: string, title: string, detail: string): ProofStage {
  const receipt = reports.find(item => item.label === label);
  if (!receipt) throw new Error("A public replay receipt is missing.");
  return { actor, title, detail, receipt };
}

const reviewed = stage(adaptive.reports, "Open a payment above the USD limit within the SOL limit", "Owner · request", "The owner opens a protected payment.", "The request binds the exact recipient and amount. The payment fits the SOL limit but crosses the owner's USD ceiling at the CoinGecko reference price.");
const blocked = stage(adaptive.reports, "Direct settlement without contact approval is a recorded rejection", "Solana · policy", "The program rejects early settlement.", "The owner attempts settlement before contact approval. The transaction is recorded as a rejection and the vault balance stays the same.");
const approved = stage(adaptive.reports, "Approve the exact market generation", "Trusted contact · review", "The contact approves the exact request.", "The approval applies to this recipient, amount and market assessment generation. Only the owner can authorize the transfer.");
const waiting = stage(original.reports, "Reject settlement before cooling-off", "Solana · cooling-off", "A separate receipt proves the waiting rule.", "In the original SOL protection run, the program rejected settlement after approval while the cooling-off period was still active.");
const settled = stage(adaptive.reports, "Settle exact payment after approval and cooling-off", "Owner · settlement", "The exact payment settles after reassessment.", "CoinGecko supplied fresh evidence for the final check. The program enforced that evidence, approval, the completed wait and the owner's signature.");
const cancelled = stage(adaptive.reports, "Cancel the request as owner", "Owner · cancellation", "The owner cancels a second request.", "The owner revokes a different reviewed payment before it settles. A later execution of that request was rejected.");

export default function Home() {
  return <div className="product-site">
    <section className="opening" aria-labelledby="kinshield-title">
      <div className="container opening-inner">
        <p className="console-kicker">Market-aware financial protection for families</p>
        <h1 id="kinshield-title">Protect your loved ones before their money reaches a scammer.</h1>
        <div className="opening-lower">
          <p>Set personal payment rules with independent CoinGecko prices. Solana holds unusual transfers for someone you trust to review before you sign to send.</p>
          <div className="actions"><a className="button" href="/app">Launch app <ArrowUpRight size={19} aria-hidden="true" /></a>
            <a className="button button-quiet" href="#assessment">Check a payment <ArrowDown size={16} aria-hidden="true" /></a></div>
        </div>
        <div className="opening-ledger">
          <div className="ledger-heading"><strong>Protected payment record</strong><span>Historical · Solana devnet</span></div>
          <div className="ledger-rows">
            {[reviewed, blocked, approved, settled].map((item, index) => <a href={item.receipt.explorer} key={item.receipt.signature} style={{ "--entry": index } as React.CSSProperties}>
              <span className={item.receipt.error ? "receipt-denied" : "receipt-confirmed"}>{item.receipt.error ? <CircleMinus size={19} aria-hidden="true" /> : <Check size={19} aria-hidden="true" />}</span>
              <span><strong>{item.receipt.label}</strong><small>{item.actor}</small></span>
              <ArrowUpRight size={17} aria-hidden="true" />
            </a>)}
          </div>
        </div>
      </div>
    </section>

    <ProofReplay stages={[reviewed, blocked, approved, waiting, settled, cancelled]} />

    <section id="assessment" className="container product-section product-split" aria-labelledby="check-payment">
      <div className="section-copy">
        <p className="console-kicker">Protection engine</p>
        <h2 id="check-payment">Check a payment.</h2>
        <p>Compare any SOL amount with a USD limit using the current CoinGecko price. This is a read-only check.</p>
      </div>
      <PaymentPreview />
    </section>

    <section id="intelligence" className="intelligence-zone">
      <div className="container product-section product-split">
        <div className="section-copy">
          <p className="console-kicker">Asset intelligence</p>
          <h2>Look past the ticker.</h2>
          <p>Two tokens can share a name. Check the exact Solana mint, available trading liquidity and who controls the supply before you commit.</p>
          <a className="button button-quiet" href="/assets">Inspect a Solana mint <ArrowUpRight size={17} aria-hidden="true" /></a>
        </div>
        <SolMarketPanel />
      </div>
    </section>

    <section className="container product-section family-product">
      <div className="section-copy"><p className="console-kicker">Account permissions</p><h2>Your contact reviews. You decide when to send.</h2></div>
      <div className="role-desks">
        <article>
          <h3>Protected account owner</h3>
          <p>Set SOL and USD limits, check a payment, and approve the final signature. Cancel a request or schedule the return of protected SOL to your own wallet.</p>
          <a className="source-link" href="/app">Open the owner workspace <ArrowUpRight size={17} aria-hidden="true" /></a>
        </article>
        <article>
          <h3>Trusted contact</h3>
          <p>Review the recipient, exact amount and market evidence from a separate wallet. Approve or decline the request shared with you.</p>
          <a className="source-link" href="/review">Open the review workspace <ArrowUpRight size={17} aria-hidden="true" /></a>
        </article>
      </div>
    </section>

    <section className="editorial-foot">
      <div className="container product-section product-split">
        <div className="section-copy"><p className="console-kicker">Why payment protection matters</p><h2>A valid transfer can still be part of a scam.</h2>
          <p>Reported U.S. fraud losses among adults 60 and older were about $3 billion in 2025 across payment methods.</p>
          <a className="source-link" href="https://www.ftc.gov/reports/protecting-older-consumers-2025-2026-report-federal-trade-commission">Read the FTC report <ArrowUpRight size={16} aria-hidden="true" /></a>
        </div>
        <div className="editorial-links">
          <p>KinShield protects supported payments from its own experimental vault. It currently uses test SOL on Solana devnet.</p>
          <a className="source-link" href="/evidence">Inspect proof <ArrowUpRight size={17} aria-hidden="true" /></a>
          <a className="source-link" href="/security">Security, privacy and recovery <ArrowUpRight size={17} aria-hidden="true" /></a>
        </div>
      </div>
    </section>
  </div>;
}
