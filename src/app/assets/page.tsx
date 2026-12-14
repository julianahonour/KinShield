import type { Metadata } from "next";
import { AssetInspector } from "../../components/market-panels";

export const metadata: Metadata = { title: "Asset inspector" };

export default function Assets() {
  return <div className="container inner-page">
    <div className="page-intro"><h1>Check a token before trusting it.</h1>
      <p>Fake tokens can use the same name and symbol as familiar cryptocurrencies. Check a token’s exact address and available market information before committing your money. The address identifies the token. Market information can help you assess it, and safety is never guaranteed.</p></div>
    <AssetInspector />
  </div>;
}
