import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, Check, Clock3, Fingerprint, LockKeyhole, Wallet } from "lucide-react";
import { Flow, FraudCounter, Walkthrough } from "../components/walkthrough";
import { SolMarketPanel } from "../components/market-panels";
import { AdaptiveShowcase } from "../components/adaptive-showcase";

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
  return <>
    <section className="hero">
      <div className="container hero-layout">
        <div className="hero-copy">
          <h1>Protect your loved ones before their money reaches a scammer.</h1>
          <p>Set your own crypto payment limits using independent CoinGecko prices. Solana can pause an unusual payment so someone you trust can review it before you send.</p>
          <div className="actions hero-actions">
            <Link href="/app" className="button">Explore KinShield <ArrowUpRight size={19} aria-hidden="true" /></Link>
            <a href="#demo" className="button button-quiet">Try the walkthrough <ArrowDown size={17} aria-hidden="true" /></a>
          </div>
          <div className="integration-line"><span>Solana authorization</span><span>CoinGecko market data</span></div>
        </div>
        <div className="hero-visual">
          <div className="portrait"><img src="/media/family.webp" width="1200" height="900" alt="An older woman and her adult daughter looking at the older woman's phone together" fetchPriority="high" /></div>
          <div className="hero-slip">
            <div className="slip-head"><span>Protected payment</span><small>Illustrative</small></div>
            <div className="slip-value">2.50 <span>SOL</span></div>
            <div className="slip-status"><span className="result-icon"><Clock3 size={17} aria-hidden="true" /></span><div><strong>Waiting for review</strong><small>New recipient, above your limit</small></div></div>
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
        <div className="section-lead"><h2>One payment. A clear path to permission.</h2>
          <p>See where a transfer can pause and who can move it forward.</p></div>
        <Flow />
      </div>
    </section>

    <section className="container section-space" id="demo">
      <div className="section-lead"><h2>Try a payment before you connect.</h2>
        <p>Change the amount, recipient or limits and see why the payment can proceed or why it needs another look.</p></div>
      <Walkthrough />
    </section>

    <AdaptiveShowcase />

    <section className="family-section">
      <div className="container details-split">
        <div>
          <h2>You decide who helps. You decide when to send.</h2>
          <p>A trusted contact can approve or decline a request you share. Their approval covers the amount and destination you chose. You still sign to send.</p>
          <Link className="source-link" href="/review">Open the trusted contact workspace <ArrowUpRight size={17} aria-hidden="true" /></Link>
        </div>
        <div className="role-comparison">
          <div><Wallet size={25} aria-hidden="true" /><strong>Account owner</strong><span>Sets rules, requests payments and signs settlement.</span></div>
          <div><Fingerprint size={25} aria-hidden="true" /><strong>Trusted contact</strong><span>Reviews one request at a time.</span></div>
          <div><LockKeyhole size={25} aria-hidden="true" /><strong>Solana program</strong><span>Checks limits, the destination, timing and signatures.</span></div>
        </div>
      </div>
    </section>

    <section className="container section-space details-split">
      <div><h2>See the asset behind the symbol.</h2>
        <p>CoinGecko puts an independent reference value beside the payment. The mint inspector checks the exact address and shows the available pool liquidity and trading activity.</p>
        <Link className="button button-quiet" href="/assets">Inspect a Solana mint <ArrowRight size={17} aria-hidden="true" /></Link>
      </div>
      <SolMarketPanel />
    </section>

    <section className="forest-section proof-section">
      <div className="container details-split">
        <div><h2>See what Solana actually enforced.</h2><p>Follow the records from a routine settlement to a rejected execution and the eventual authorized transfer.</p>
          <Link href="/evidence" className="button button-light">Inspect proof <ArrowUpRight size={18} aria-hidden="true" /></Link></div>
        <ul className="proof-ticks">
          <li><Check size={22} aria-hidden="true" /><span>Routine settlement reconciles to the recipient balance.</span></li>
          <li><Check size={22} aria-hidden="true" /><span>A reviewed payment waits for the required approval.</span></li>
          <li><Check size={22} aria-hidden="true" /><span>Cancelled requests and repeat executions stay closed.</span></li>
        </ul>
      </div>
    </section>

    <section className="container section-space faq-layout">
      <div><h2>Questions before you begin?</h2><p>KinShield is available for test SOL. The owner’s wallet remains required for settlement and for a delayed exit.</p>
        <Link className="source-link" href="/security">Security, privacy and limits <ArrowUpRight size={16} aria-hidden="true" /></Link></div>
      <div>{faqs.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div>
    </section>

    <section className="final-cta">
      <div className="container details-split"><h2>Put your own rules around the next payment.</h2>
        <Link className="button" href="/app">Open the protected account app <ArrowUpRight size={19} aria-hidden="true" /></Link></div>
    </section>
  </>;
}
