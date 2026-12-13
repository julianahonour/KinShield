export function GET() {
  return Response.json({
    service: "kinshield",
    network: process.env.NEXT_PUBLIC_KINSHIELD_NETWORK === "local" ? "local" : "devnet",
    programConfigured: Boolean(process.env.NEXT_PUBLIC_KINSHIELD_PROGRAM_ID),
    marketMode: process.env.COINGECKO_PRO_API_KEY ? "pro" : process.env.COINGECKO_DEMO_API_KEY ? "demo" : "public",
  }, { headers: { "Cache-Control": "no-store" } });
}
