import { discoverPools, inspectMint, isMint, marketHistory, solQuote, tokenHistory } from "../../../lib/market.ts";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const mint = query.get("mint");
  const view = query.get("view");
  if (mint !== null && !isMint(mint)) {
    return Response.json({ error: "Enter a complete Solana mint address." }, {
      status: 400, headers: { "Cache-Control": "no-store" },
    });
  }

  try {
    let data;
    if (mint !== null) data = view === "history" ? await tokenHistory(mint) : await inspectMint(mint);
    else if (view === "history") data = await marketHistory();
    else if (view === "discovery") data = await discoverPools();
    else data = await solQuote();
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Market information is temporarily unavailable." }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}
