import { discoverPools, inspectAssetEvidence, inspectMint, isMint, marketHistory, recipientMarketContext, solQuote, tokenHistory } from "../../../lib/market.ts";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const mint = query.get("mint");
  const view = query.get("view");
  const wallet = query.get("wallet");
  if (mint !== null && !isMint(mint)) {
    return Response.json({ error: "Enter a complete Solana mint address." }, {
      status: 400, headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    let data;
    if (mint !== null) {
      if (view === "history") data = await tokenHistory(mint);
      else if (view === "evidence") data = await inspectAssetEvidence(mint);
      else data = await inspectMint(mint);
    } else if (view === "recipient" && wallet !== null) {
      if (!isMint(wallet)) return Response.json({ error: "Enter a complete Solana address." }, { status: 400 });
      data = await recipientMarketContext(wallet);
    } else if (view === "history") {
      const days = query.get("days") ?? "7";
      if (days !== "1" && days !== "7" && days !== "30") return Response.json({}, { status: 400 });
      data = await marketHistory(Number(days) as 1 | 7 | 30);
    }
    else if (view === "discovery") {
      const scope = query.get("scope");
      if (scope !== null && scope !== "recent" && scope !== "established") return Response.json({}, { status: 400 });
      data = await discoverPools(scope ?? undefined);
    }
    else data = await solQuote();
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Market information is temporarily unavailable." }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}
