import type { Metadata } from "next";
import { AssetInspector } from "../../components/market-panels";

export const metadata: Metadata = { title: "Asset inspector" };

export default function Assets() {
  return <div className="container inner-page">
    <div className="page-intro"><h1>Know what you’re sending.</h1>
      <p>Look up a Solana token by its exact mint address. See its on-chain identity, the available market information, and how much liquidity CoinGecko tracks.</p></div>
    <AssetInspector />
  </div>;
}
