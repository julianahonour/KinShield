import { ArrowDown, ArrowRight, ArrowUpRight, Check, Fingerprint, LockKeyhole, Wallet } from "lucide-react";
import { Flow, FraudCounter } from "../components/walkthrough";
import { PublicQuoteProvider, SolMarketPanel } from "../components/market-panels";
import { EvidenceRail, TechnologyMarquee } from "../components/public-evidence";
import { PaymentPreview } from "../components/payment-preview";
import { ProofReplay, type ProofStage } from "../components/protection-replay";
import { formatSol, formatUsd } from "../lib/assessment";
import adaptive from "../../evidence/devnet-adaptive.json";
import { usdText } from "../lib/protection";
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

const journeyAmount = BigInt(settled.receipt.vaultBefore) - BigInt(settled.receipt.vaultAfter);
const openingQuote = adaptive.quotes[2];
const journey = {
  amount: formatSol(journeyAmount),
  referenceValue: formatUsd(usdText(BigInt(openingQuote.price)), journeyAmount),
  usdLimit: `$${usdText(BigInt(adaptive.policy.routineLimitUsdMicros))}`,
  solLimit: formatSol(BigInt(adaptive.policy.paymentLimitLamports)),
  recipient: adaptive.accounts.recipient,
  cooldownSeconds: adaptive.policy.cooldownSeconds,
  priceAt: openingQuote.marketAt,
};

const faqs = [
  ["What does KinShield protect?", "KinShield applies the rules you choose to test SOL in a KinShield vault. Your connected wallet and traditional accounts are separate."],
  ["Can my trusted contact move my money?", "Your contact can approve or decline a specific request. You sign settlement. The contact cannot withdraw or redirect the transfer."],
  ["Does KinShield detect every scam?", "KinShield checks your payment rules and shows independent context. A trusted review gives you a chance to check the story and recipient before you decide."],
  ["What if a payment needs review?", "Send the review link to your contact. They can approve or decline the exact recipient and amount. After approval and the waiting period, you decide whether to send."],
  ["Can I change my settings or exit?", "You can schedule a policy change or an exact return of SOL to your owner wallet. Both take 48 hours to become available. You can cancel a pending payment at any time before settlement."],
  ["What if my contact is unavailable?", "Wait for them, cancel the payment, or schedule a policy change or owner exit. Those account controls use your own signature."],
  ["Does this cover banks or exchange withdrawals?", "Protection applies to supported transfers from the KinShield account. Bank accounts, cash, exchange withdrawals and ordinary wallet transfers stay outside the vault rules."],
  ["Which assets and networks can I use?", "Protected payments support native test SOL. The asset inspector reads mainnet mint information independently. Test funds have no cash value."],
] as const;

export default function Home() {
  return <PublicQuoteProvider>
    <section className="hero">
      <div className="container hero-layout">
        <div className="hero-copy">
          <h1>Protect your loved ones before their money reaches a scammer.</h1>
          <p>Set your own crypto payment limits using independent CoinGecko prices. Solana can pause an unusual payment so someone you trust can review it before you send.</p>
          <div className="actions hero-actions">
            <a href="/app" className="button">Explore KinShield <ArrowUpRight size={19} aria-hidden="true" /></a>
            <a href="#protection" className="button button-quiet">Try the walkthrough <ArrowDown size={17} aria-hidden="true" /></a>
          </div>
          <div className="integration-line"><span>Experimental Solana devnet vault. Test SOL only.</span></div>
        </div>
        <div className="hero-visual">
          <div className="portrait"><img src="/media/family.webp" width="1200" height="900" alt="An older woman and her adult daughter looking at the older woman's phone together" fetchPriority="high" /></div>
          <div className="hero-slip">
            <div className="slip-head"><span>Protected payment</span><small>Devnet receipt</small></div>
            <div className="slip-value">{journey.amount} <span>SOL</span></div>
            <small className="receipt-hero-value">{journey.referenceValue} CoinGecko reference at request</small>
            <div className="slip-status"><span className="result-icon"><Check size={17} aria-hidden="true" /></span><div><strong>Settled after review</strong><small><a href={settled.receipt.explorer}>View the Solana transaction</a></small></div></div>
          </div>
        </div>
      </div>
    </section>

    <section className="container problem-section" aria-labelledby="problem-heading">
      <div>
        <h2 id="problem-heading">A valid payment can still be part of a scam.</h2>
        <p>A wallet can show exactly where the money goes. It can’t tell whether the person asking you to send it is really your adviser, your bank, or someone you know.</p>
      </div>
      <div className="fraud-stat">
        <FraudCounter />
        <p>Reported fraud losses among U.S. adults aged 60 and older in 2025, across payment methods.</p>
        <a className="source-link" href="https://www.ftc.gov/reports/protecting-older-consumers-2025-2026-report-federal-trade-commission">FTC report <ArrowUpRight size={15} aria-hidden="true" /></a>
      </div>
    </section>

    <section className="forest-section" id="how">
      <div className="container">
        <div className="section-lead"><h2>Your money. Your rules. Someone you trust.</h2>
          <p>Give yourself extra time and support when a crypto payment doesn't look right.</p></div>
        <Flow />
      </div>
    </section>

    <ProofReplay stages={[reviewed, blocked, approved, waiting, settled, cancelled]} journey={journey} />

    <section className="container section-space details-split" id="assessment" aria-labelledby="check-payment">
      <div><h2 id="check-payment">Check a payment.</h2>
        <p>Enter a SOL amount and a USD limit. See whether the amount crosses your limit at the current CoinGecko price. This is a read-only check.</p>
      </div>
      <PaymentPreview />
    </section>

    <section className="family-section">
      <div className="container details-split">
        <div>
          <h2>You decide who helps. You decide when to send.</h2>
          <p>A trusted contact can approve or decline a request you share. Their approval covers the amount and destination you chose. You still sign to send.</p>
          <a className="source-link" href="/review">Open the trusted contact workspace <ArrowUpRight size={17} aria-hidden="true" /></a>
        </div>
        <div className="role-comparison">
          <div><Wallet size={25} aria-hidden="true" /><strong>Account owner</strong><span>Sets rules, requests payments and signs settlement.</span></div>
          <div><Fingerprint size={25} aria-hidden="true" /><strong>Trusted contact</strong><span>Reviews one request at a time.</span></div>
          <div><LockKeyhole size={25} aria-hidden="true" /><strong>Solana program</strong><span>Checks limits, the destination, timing and signatures.</span></div>
        </div>
      </div>
    </section>

    <section className="container section-space details-split" id="intelligence">
      <div><h2>See the asset behind the symbol.</h2>
        <p>CoinGecko puts an independent reference value beside the payment. The mint inspector checks the exact address and shows the available pool liquidity and trading activity.</p>
        <a className="button button-quiet" href="/assets">Inspect a Solana mint <ArrowRight size={17} aria-hidden="true" /></a>
      </div>
      <SolMarketPanel />
    </section>

    <section className="forest-section proof-section">
      <div className="container details-split">
        <div><h2>See what Solana actually enforced.</h2><p>Follow the records from a routine settlement to a rejected execution and the eventual authorized transfer.</p>
          <a href="/evidence" className="button button-light">Inspect proof <ArrowUpRight size={18} aria-hidden="true" /></a></div>
        <ul className="proof-ticks">
          <li><Check size={22} aria-hidden="true" /><span>Routine settlement reconciles to the recipient balance.</span></li>
          <li><Check size={22} aria-hidden="true" /><span>A reviewed payment waits for the required approval.</span></li>
          <li><Check size={22} aria-hidden="true" /><span>Cancelled requests and repeat executions stay closed.</span></li>
        </ul>
      </div>
    </section>

    <EvidenceRail receipts={[reviewed, blocked, approved, waiting, settled, cancelled].map(({receipt}) => receipt)}
      receiptCount={original.reports.length + adaptive.reports.length}
      rejectionCount={[...original.reports, ...adaptive.reports].filter(receipt => receipt.error !== null).length} />
    <TechnologyMarquee />

    <section className="container section-space faq-layout">
      <div><h2>Questions before you begin?</h2><p>KinShield is available for test SOL. The owner’s wallet remains required for settlement and for a delayed exit.</p>
        <a className="source-link" href="/security">Security, privacy and limits <ArrowUpRight size={16} aria-hidden="true" /></a></div>
      <div>{faqs.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
    </section>

    <section className="final-cta">
      <div className="container details-split"><h2>Put your own rules around the next payment.</h2>
        <a className="button" href="/app">Open the protected account app <ArrowUpRight size={19} aria-hidden="true" /></a></div>
    </section>
  </PublicQuoteProvider>;
}
