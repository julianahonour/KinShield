import { isMint } from "../../../lib/market";
import { USDC_MINT } from "../../../lib/market-types";

export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store" };
const MAX_U64 = (1n << 64n) - 1n;
const integer = (value: unknown): value is string => typeof value === "string" && /^\d{1,20}$/.test(value);

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const inputMint = params.get("mint") ?? "";
  const amount = params.get("amount");
  if (!isMint(inputMint) || inputMint === USDC_MINT || !integer(amount) || BigInt(amount) === 0n || BigInt(amount) > MAX_U64) {
    return Response.json({ error: "Enter a supported input mint and a positive integer amount." }, { status: 400, headers });
  }

  const query = new URLSearchParams({ inputMint, outputMint: USDC_MINT, amount, swapMode: "ExactIn", slippageBps: "100" });
  const key = process.env.JUPITER_QUOTE_API_KEY?.trim();
  try {
    const result = await fetch("https://api.jup.ag/swap/v1/quote?" + query, {
      headers: key ? { "x-api-key": key } : {},
      signal: AbortSignal.timeout(6_000),
      cache: "no-store", redirect: "error",
    });
    if (!result.ok) throw new Error("Quote unavailable");
    const quote = await result.json();
    if (quote.inputMint !== inputMint || quote.outputMint !== USDC_MINT || quote.inAmount !== amount
      || quote.swapMode !== "ExactIn" || quote.slippageBps !== 100 || !integer(quote.outAmount)
      || !integer(quote.otherAmountThreshold) || BigInt(quote.outAmount) > MAX_U64
      || BigInt(quote.otherAmountThreshold) > BigInt(quote.outAmount)
      || !Array.isArray(quote.routePlan) || !quote.routePlan.length) throw new Error("Invalid quote");
    return Response.json({
      outAmount: quote.outAmount,
      minimumOut: quote.otherAmountThreshold,
      slot: Number.isSafeInteger(quote.contextSlot) ? quote.contextSlot : null,
      retrievedAt: Date.now(),
      source: "Jupiter",
    }, { headers });
  } catch {
    return Response.json({ error: "A mainnet conversion estimate is unavailable for this amount." }, { status: 503, headers });
  }
}
