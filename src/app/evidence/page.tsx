import type { Metadata } from "next";
import { ArrowUpRight, Download } from "lucide-react";
import { formatSol } from "../../lib/assessment";
import devnet, { type DevnetEvidence } from "../../lib/devnet-evidence";
import local from "../../../evidence/local-validator.json";
import runtime from "../../../evidence/local-runtime.json";
import analyst from "../../../evidence/coingecko-adaptive-capabilities.json";
import adaptive from "../../../evidence/devnet-adaptive.json";
import deployment from "../../../evidence/devnet-deployment.json";
import { marketTime } from "../../lib/market-types";

export const metadata: Metadata = { title: "Evidence and receipts" };

const cases = [
  { name: "Routine payment", label: "Settle routine payment", detail: "A known recipient received the amount within the configured limits." },
  { name: "Missing approval", label: "Reject execution without trusted approval", detail: "Solana rejected settlement. The protected balance stayed the same." },
  { name: "Cooling-off period", label: "Reject settlement before cooling-off", detail: "The contact had approved. Solana rejected the owner’s attempt because the waiting period was still active." },
  { name: "Reviewed payment", label: "Settle after approval and cooling-off", detail: "The owner signed after the contact approved and the waiting period elapsed." },
  { name: "Unfamiliar recipient declined", label: "Reject settlement after decline", detail: "An unfamiliar recipient needed review even below the amount limit. A signed decline kept the funds in the vault." },
  { name: "Cancelled payment", label: "Reject settlement after cancellation", detail: "A cancelled request remained closed when settlement was attempted." },
  { name: "Contact boundary", label: "Reject settlement signed by contact", detail: "The contact could record a decision. The owner’s signature was required to send." },
  { name: "Contact withdrawal rejected", label: "Reject contact withdrawal", detail: "An attempt to schedule a withdrawal using the trusted contact’s wallet was rejected." },
  { name: "Repeated payment rejected", label: "Reject double execution", detail: "Solana rejected a second settlement of an executed request." },
] as const;

const receiptTitles: Record<string, string> = {
  "Missing market evidence is a recorded rejection": "Payment blocked: market check missing",
  "Settle routine payment using live CoinGecko evidence": "Payment sent within the owner’s rules",
  "Open a payment above the USD limit within the SOL limit": "Payment exceeds the owner’s financial limit",
  "Direct settlement without contact approval is a recorded rejection": "Payment blocked: trusted approval missing",
  "Approve the exact market generation": "Trusted contact approves the payment",
  "Settle exact payment after approval and cooling-off": "Approved payment successfully sent",
  "Cancel the request as owner": "Owner cancels the payment",
  "Cancelled request cannot settle": "Payment blocked after cancellation",
};
const paymentTitle = (label: string) => receiptTitles[label] ?? label;

export default function Evidence() {
  const devnetEvidence = devnet as DevnetEvidence | null;
  const receipts = devnetEvidence ?? local;
  return <div className="container inner-page">
    <div className="page-intro"><h1>Evidence and receipts</h1>
      <p>These real Solana test-network records show when KinShield’s rules let a payment go through or stopped it.</p></div>
    <section className="paper-panel">
      <span className="tag">Solana devnet</span>
      <h2>Payments checked against market value</h2>
      <p>CoinGecko supplied the reference data. KinShield signed the assessments. Solana checked the evidence, amount, policy and authorization.</p>
      <dl className="data-grid">
        <div><dt>Program</dt><dd className="address">{deployment.program}</dd></div>
        <div><dt>Deployment slot</dt><dd>{deployment.slot}</dd></div>
      </dl>
      <a className="source-link" href={deployment.explorer} target="_blank" rel="noreferrer">View finalized deployment <ArrowUpRight size={16} aria-hidden="true" /></a>
      <ul className="lined-list">{adaptive.reports.filter(record => /settle|rejection|cancel|generation|above the USD limit/i.test(record.label)).map(record =>
        <li key={record.signature}><div><strong>{paymentTitle(record.label)}</strong>
          <small>{record.error ? "Recorded rejection" : "Confirmed on Solana devnet"}</small>
          <details><summary>Technical details</summary>
            <small>{record.label}</small>
            <small>Slot {record.slot} · {marketTime(record.blockTime === null ? null : record.blockTime * 1000)}</small>
            <small>Protected balance {formatSol(BigInt(record.vaultBefore))} → {formatSol(BigInt(record.vaultAfter))} SOL</small>
            <code className="address">{record.signature}</code>
            {record.error && <small>Program error {JSON.stringify(record.error)}</small>}
          </details></div>
          <a className="source-link" href={record.explorer} target="_blank" rel="noreferrer">View receipt <ArrowUpRight size={16} aria-hidden="true" /></a>
        </li>)}</ul>
      <a className="source-link" href="/proof/devnet-adaptive.json"><Download size={17} aria-hidden="true" />Download market-aware receipts</a>
    </section>
    <section className="paper-panel">
      <span className="tag">{devnetEvidence ? "Solana devnet" : "Local Solana validator"}</span>
      <h2>Confirmed transaction cases</h2>
      <dl className="data-grid">
        <div><dt>Program address</dt><dd className="address">{receipts.program}</dd></div>
        <div><dt>Dedicated protected account</dt><dd className="address">{receipts.vault}</dd></div>
      </dl>
      <p>{devnetEvidence ? "Explorer receipts are hosted on Solana devnet." : "Local confirmations can be reproduced from source. Local signatures do not appear on the public explorer."}</p>
      <div className="proof-records">{cases.map(item => {
        const result = receipts.reports.find(row => row.label === item.label);
        if (!result) return null;
        return <details key={item.name}><summary>{item.name} <span className="tag">{result.error ? "Rejected" : "Confirmed"}</span></summary>
          <p>{item.detail}</p>
          <dl className="data-grid">
            <div><dt>Slot</dt><dd>{result.slot}</dd></div>
            <div><dt>Block time</dt><dd>{marketTime(result.blockTime === null ? null : result.blockTime * 1000)}</dd></div>
            <div><dt>Vault balance before</dt><dd>{formatSol(BigInt(result.vaultBefore))} SOL</dd></div>
            <div><dt>Vault balance after</dt><dd>{formatSol(BigInt(result.vaultAfter))} SOL</dd></div>
          </dl>
          <p className="address">{result.signature}</p>
          {"explorer" in result && result.explorer && <a className="source-link" href={result.explorer} target="_blank" rel="noreferrer">Check Solana Explorer <ArrowUpRight size={16} aria-hidden="true" /></a>}
        </details>;
      })}</div>
      <a className="source-link" href={devnetEvidence ? "/proof/devnet.json" : "/proof/local-validator.json"}><Download size={17} aria-hidden="true" />Download validator receipts</a>
    </section>
    <div className="app-grid activity-panel">
      <section className="paper-panel">
        <h2>Local clock and privilege tests</h2>
        <p>{runtime.instructionsVerified} signed runtime operations covered delayed policy changes, owner exit, amount limits, expiry, repeated execution and the contact’s privilege boundary. The test controls the runtime clock for multi-day cases.</p>
        <a className="source-link" href="/proof/local-runtime.json"><Download size={17} aria-hidden="true" />Download runtime evidence</a>
      </section>
      <section className="paper-panel">
        <h2>CoinGecko Analyst checks</h2>
        <p>{analyst.checks.filter(row => row.httpStatus === 200).length} successful authenticated checks. The dated record includes SOL price, exact USDC and HNT mints, Solana pool discovery and historical observations.</p>
        <a className="source-link" href="/proof/coingecko-adaptive-capabilities.json"><Download size={17} aria-hidden="true" />Download market evidence</a>
      </section>
    </div>
  </div>;
}
