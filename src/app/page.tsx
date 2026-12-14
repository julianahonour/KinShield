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

const reviewed = stage(adaptive.reports, "Open a payment above the USD limit within the SOL limit", "Owner · request", "Payment exceeds the owner’s financial limit", "The payment fits the SOL limit. At the CoinGecko price, it crosses the owner’s dollar limit and needs review.");
const blocked = stage(adaptive.reports, "Direct settlement without contact approval is a recorded rejection", "Solana · policy", "Payment blocked: trusted approval missing", "The owner tries to send before the contact approves. Solana records the rejection and the protected balance stays the same.");
const approved = stage(adaptive.reports, "Approve the exact market generation", "Trusted contact · review", "Trusted contact approves the payment", "The approval applies to this recipient, amount and market assessment. Only the owner can send the payment.");
const waiting = stage(original.reports, "Reject settlement before cooling-off", "Solana · cooling-off", "Payment blocked: waiting period not over", "In a separate test, the contact had approved the payment. Solana still blocked sending while the waiting period was active.");
const settled = stage(adaptive.reports, "Settle exact payment after approval and cooling-off", "Owner · settlement", "Approved payment successfully sent", "Before the owner signed to send, Solana checked the fresh CoinGecko-based assessment, the approval and the completed wait.");
const cancelled = stage(adaptive.reports, "Cancel the request as owner", "Owner · cancellation", "Owner cancels a separate payment", "The owner cancels a different request before sending. Solana blocks a later attempt to send that payment.");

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
  ["What is KinShield?", "KinShield is a protected crypto account on Solana that lets you set payment safeguards and appoint someone you trust to review unusual payments before you send."],
  ["Who is KinShield for?", "Individuals and families who want additional financial protection while keeping control of their own money."],
  ["Do I need a crypto wallet?", "You can use the public calculator, token checker and recorded examples without a wallet. Creating and using a protected account requires a compatible Solana wallet."],
  ["Can my trusted contact take my money?", "Your trusted contact can approve or decline an applicable request. You authorize the payment from your own wallet. Your contact cannot withdraw your protected funds."],
  ["What happens if my payment exceeds my spending limit?", "Your protection rules can require additional review before the payment is ready to send. Your recipient rules and any required waiting period still apply."],
  ["When does a waiting period begin?", "It begins when a reviewed payment is created. If your trusted contact approves after the wait has ended, there is no extra wait. A material market reassessment can restart the wait. The owner still signs the payment after all current checks pass."],
  ["Can I cancel a payment?", "Use your owner wallet to cancel a pending request before it is sent. A completed transfer is final."],
  ["Can I return my money to my own wallet?", "Schedule a specific amount from your protected balance. After 48 hours, use your owner wallet to complete the return. You can cancel it before completion."],
  ["Does KinShield protect all my cryptocurrency?", "The safeguards apply to supported funds held in your KinShield account. Other wallets, exchanges and traditional financial accounts are outside the account’s protection."],
  ["Which assets can I protect?", "Native SOL is the supported payment asset. You can check market information for eligible tokens such as USDC and HNT. The protected account holds test SOL only."],
  ["Is KinShield live on mainnet?", "KinShield runs on Solana devnet and uses test SOL only."],
  ["Can KinShield guarantee that I will never be scammed?", "KinShield provides information and a chance to pause and review unusual payments. It cannot guarantee fraud prevention."],
] as const;

export default function Home() {
  return <PublicQuoteProvider>
    <section className="hero">
      <div className="container hero-layout">
        <div className="hero-copy">
          <h1>Protect your loved ones before their money reaches a scammer.</h1>
          <p>KinShield is a protected crypto account on Solana that lets you set spending limits and have unusual payments reviewed by someone you trust before you send.</p>
          <p className="hero-audience">For individuals and families who want an extra layer of financial protection without giving up control of their money.</p>
          <div className="actions hero-actions">
            <a href="/app" className="button">Try the protected account <ArrowUpRight size={19} aria-hidden="true" /></a>
            <a href="#protection" className="button button-quiet">See how a payment is reviewed <ArrowDown size={17} aria-hidden="true" /></a>
          </div>
          <div className="integration-line"><span>Solana devnet · Test SOL only</span></div>
          <p className="hero-technology">Independent market intelligence from CoinGecko. Payment safeguards enforced on Solana.</p>
        </div>
        <div className="hero-visual">
          <div className="portrait"><img src="/media/family.webp" width="1200" height="900" alt="An older woman and her adult daughter looking at the older woman's phone together" fetchPriority="high" /></div>
          <div className="hero-slip">
            <div className="slip-head"><span>Protected payment</span><small>Devnet receipt</small></div>
            <div className="slip-value">{journey.amount} <span>SOL</span></div>
            <small className="receipt-hero-value">{journey.referenceValue} CoinGecko reference at request</small>
            <small className="hero-receipt-caption">A real test-network payment reviewed before it was sent.</small>
            <div className="slip-status"><span className="result-icon"><Check size={17} aria-hidden="true" /></span><div><strong>Sent after trusted review</strong><small><a href={settled.receipt.explorer}>View the Solana transaction</a></small></div></div>
          </div>
        </div>
      </div>
    </section>

    <section className="container problem-section" aria-labelledby="problem-heading">
      <div>
        <h2 id="problem-heading">A valid payment can still be part of a scam.</h2>
        <p>For example, someone pretending to be a financial adviser asks your parent to send cryptocurrency. The transaction may be valid even though the person making the request is dishonest.</p>
        <p>KinShield creates an opportunity to review the payment before protected funds are sent.</p>
      </div>
      <div className="fraud-stat">
        <FraudCounter />
        <p>Reported fraud losses among Americans aged 60 and above in 2025, across payment methods including cryptocurrency.</p>
        <a className="source-link" href="https://www.ftc.gov/reports/protecting-older-consumers-2025-2026-report-federal-trade-commission">FTC report <ArrowUpRight size={15} aria-hidden="true" /></a>
      </div>
    </section>

    <section className="forest-section" id="how">
      <div className="container">
        <div className="section-lead"><h2>Your money. Your rules. Someone you trust.</h2>
          <p>Give yourself extra time and support when a crypto payment doesn't look right.</p></div>
        <Flow />
        <p className="flow-example"><strong>Spending limit example.</strong> If you set a $50 limit and prepare a $200 payment, KinShield can require your trusted contact’s approval before you can send it. Recipient rules and any waiting period still apply.</p>
      </div>
    </section>

    <ProofReplay stages={[reviewed, blocked, approved, waiting, settled, cancelled]} journey={journey} />

    <section className="container section-space details-split" id="assessment" aria-labelledby="check-payment">
      <div><h2 id="check-payment">Check a payment.</h2>
        <p>Enter a payment amount and your personal spending limit to see whether additional review may be required. This preview uses the current CoinGecko price and never sends money.</p>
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
          <div><Wallet size={25} aria-hidden="true" /><strong>Account owner</strong><span>Sets the rules and decides when to send.</span></div>
          <div><Fingerprint size={25} aria-hidden="true" /><strong>Trusted contact</strong><span>Reviews one request at a time.</span></div>
          <div><LockKeyhole size={25} aria-hidden="true" /><strong>Solana program</strong><span>Checks limits, the destination, timing and signatures.</span></div>
        </div>
      </div>
    </section>

    <section className="container section-space details-split" id="intelligence">
      <div><h2>Check a token before trusting it.</h2>
        <p>Fake tokens can copy familiar names and symbols. Check the exact token address, CoinGecko’s reference price, and the available market activity.</p>
        <a className="button button-quiet" href="/assets">Check a token <ArrowRight size={17} aria-hidden="true" /></a>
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

    <EvidenceRail receipts={[reviewed, blocked, approved, waiting, settled, cancelled]}
      receiptCount={original.reports.length + adaptive.reports.length}
      rejectionCount={[...original.reports, ...adaptive.reports].filter(receipt => receipt.error !== null).length} />
    <TechnologyMarquee />

    <section className="container section-space faq-layout">
      <div><h2>Questions before you begin?</h2><p>You can explore the examples without a wallet. Sending test SOL or returning funds requires the owner’s wallet.</p>
        <a className="source-link" href="/security">Security, privacy and limits <ArrowUpRight size={16} aria-hidden="true" /></a></div>
      <div>{faqs.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
    </section>

    <section className="final-cta">
      <div className="container details-split"><div><h2>Get started in four steps.</h2>
        <ol className="start-steps"><li>Create your protected account with a compatible Solana wallet.</li>
          <li>Choose your trusted contact and set your payment safeguards.</li>
          <li>Ask your contact to accept, then add test SOL.</li>
          <li>Prepare a payment and follow any required review.</li></ol></div>
        <a className="button" href="/app">Create your protected account <ArrowUpRight size={19} aria-hidden="true" /></a></div>
    </section>
  </PublicQuoteProvider>;
}
