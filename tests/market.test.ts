import assert from "node:assert/strict";
import test from "node:test";
import { isMint, normalizeAsset, normalizeMint, normalizeSolQuote, sourceFreshness } from "../src/lib/market.ts";
import { HNT_MINT, TOKEN_PROGRAM, USDC_MINT } from "../src/lib/market-types.ts";

const now = 1800000000000;
const rpc = {
  result: {
    context: { slot: 100 },
    value: { owner: TOKEN_PROGRAM, data: {
      parsed: { type: "mint", info: { decimals: 6, isInitialized: true, mintAuthority: null, freezeAuthority: USDC_MINT } },
    } },
  },
};

test("mint validation decodes a full Solana address", () => {
  assert(isMint(HNT_MINT));
  assert(isMint(USDC_MINT));
  assert(!isMint("USDC"));
  assert(!isMint("Z".repeat(44)));
});

test("availability uses source timestamp for native SOL and never assumes a missing price", () => {
  assert.equal(normalizeSolQuote({ solana: { usd: 10.25, last_updated_at: now / 1000 } }, now, now).availability, "fresh");
  assert.equal(normalizeSolQuote({ solana: { usd: 10.25, last_updated_at: now / 1000 - 301 } }, now, now).availability, "stale");
  assert.equal(normalizeSolQuote({ solana: { usd: null } }, now, now).price, null);
});

test("source freshness is reported per provider retrieval and rejects future timestamps", () => {
  assert.deepEqual(sourceFreshness(null, now), { status: "unavailable", retrievedAt: null });
  assert.deepEqual(sourceFreshness(now - 89_000, now), { status: "fresh", retrievedAt: now - 89_000 });
  assert.deepEqual(sourceFreshness(now - 91_000, now), { status: "stale", retrievedAt: now - 91_000 });
  assert.equal(sourceFreshness(now + 31_000, now).status, "stale");
});

test("mint program, initialization and provider identity are checked separately", () => {
  const mint = normalizeMint(rpc);
  assert.equal(mint.status, "confirmed");
  assert.equal(mint.freezeAuthority, USDC_MINT);
  assert.equal(normalizeMint({ result: { value: null } }).status, "not-found");
  assert.equal(normalizeMint({ result: { value: { owner: USDC_MINT } } }).status, "unsupported");
  const canonical = normalizeAsset(USDC_MINT, {
    fetchedAt: now, value: { data: { attributes: { address: USDC_MINT, symbol: "USDC", decimals: 6, price_usd: "0.9999" } } },
  }, {}, mint, "CoinGecko", now);
  assert.equal(canonical.identity, "Canonical mint");
  assert.equal(canonical.quote.availability, "observed");
  assert.equal(canonical.quote.updatedAt, null);
  const conflict = normalizeAsset(USDC_MINT, {
    fetchedAt: now, value: { data: { attributes: { address: HNT_MINT, price_usd: "10" } } },
  }, {}, mint, "CoinGecko", now);
  assert.equal(conflict.identity, "Conflicting data");
  assert.equal(conflict.quote.price, null);
  const reusedTicker = normalizeAsset("So11111111111111111111111111111111111111112", {
    fetchedAt: now, value: { data: { attributes: {
      address: "So11111111111111111111111111111111111111112", symbol: "USDC", decimals: 6,
      price_usd: "1", total_reserve_in_usd: "25",
    } } },
  }, {}, mint, "CoinGecko", now);
  assert(reusedTicker.concerns.some(reason => reason.includes("familiar symbol")));
  assert(reusedTicker.concerns.some(reason => reason.includes("under $10,000")));
});
