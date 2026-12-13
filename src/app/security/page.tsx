import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Security and privacy" };

export default function Security() {
  return <div className="container inner-page reading-page">
    <h1>Security and privacy</h1>
    <p>KinShield applies its safeguards to native test SOL in a separate program-owned account.</p>
    <h2>Who can act</h2>
    <p>The owner signs payment requests and settlement. The named trusted contact can approve or decline one exact request. A request binds the amount, recipient, policy version and waiting period.</p>
    <h2>Owner exit and recovery</h2>
    <p>The owner can schedule a return of a specific amount of SOL to the owner wallet. To complete it after 48 hours, that same wallet must sign. Application disconnect leaves funds in place. Loss of the owner wallet key prevents exit.</p>
    <h2>What is public</h2>
    <p>Wallet addresses, amounts, public configuration and on-chain actions can be inspected by others. Nomination and review links locate public records and do not grant spending rights. The application does not ask for seed phrases or store personal messages.</p>
    <h2>What market data can tell you</h2>
    <p>CoinGecko supplies reference prices and liquidity. With optional USD protection, KinShield signs evidence for the exact payment and Solana checks it alongside the rules you set. A new assessment can require another trusted review. The assessment key cannot move your funds.</p>
    <p>If fresh evidence is unavailable, market-aware payments wait. You can cancel or use the delayed owner return. A transfer simulation or familiar-looking ticker cannot establish another person’s intent.</p>
    <h2>Experimental environment</h2>
    <p>Use test SOL only. The program has no independent audit. SPL tokens, bank transfers, exchange withdrawals, cash and transfers from an ordinary wallet do not use this vault’s rules.</p>
    <p><Link href="/evidence">Inspect the verification evidence</Link></p>
  </div>;
}
