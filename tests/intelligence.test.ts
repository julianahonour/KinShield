import assert from "node:assert/strict";
import test from "node:test";
import { dollarMicros, mintUnits } from "../src/lib/conversion-value.ts";
import { normalizePoolHistory, screenedPoolPath } from "../src/lib/market.ts";

test("pool candles require the exact mint, preserve gaps and exclude the open hour", () => {
  const value = { meta: { base: { address: "other" }, quote: { address: "mint" } }, data: { attributes: { ohlcv_list: [
    [10800, 4, 6, 3, 5, 10], [7200, 2, 5, 1, 4, 60], [0, 1, 4, 1, 2, 20], [0, 0, 2, 3, 4, 0], [1800, 1, 2, 1, 2, 1],
  ] } } };
  assert.deepEqual(normalizePoolHistory(value, "mint", 12000 * 1000), [
    { time: 0, open: "1", high: "4", low: "1", usd: "2", volume: "20" },
    { time: 7200_000, open: "2", high: "5", low: "1", usd: "4", volume: "60" },
  ]);
  assert.deepEqual(normalizePoolHistory(value, "other-mint", 12000 * 1000), []);
});

test("Solana discovery uses bounded presets for reserve, volume, activity and age", () => {
  const recent = new URL(screenedPoolPath("recent"), "https://example.test").searchParams;
  assert.equal(recent.get("networks"), "solana");
  assert.equal(recent.get("reserve_in_usd_min"), "10000");
  assert.equal(recent.get("h24_volume_usd_min"), "1000");
  assert.equal(recent.get("tx_count_duration"), "24h");
  assert.equal(recent.get("pool_created_hour_max"), "168");
  assert.match(screenedPoolPath("established"), /pool_created_hour_min=168/);
  assert.equal(recent.get("checks"), null);
});

test("conversion comparison uses exact token precision and observed USDC USD reference", () => {
  assert.equal(mintUnits("0.00000001", 8), "1");
  assert.equal(mintUnits("0.00000001", 6), null);
  assert.equal(mintUnits("18446744073709551616", 0), null);
  assert.equal(dollarMicros("1000000", 6, "0.99"), 990000n);
  assert.equal(dollarMicros("2950000", 6, "1.02"), 3009000n);
});

test("recipient context binds activity to the queried wallet and holdings to Solana", async () => {
  const { normalizeRecipientMarket } = await import("../src/lib/market.ts");
  const wallet = "u6PJ8DtQuPFnfmwHbGFULQ4u4EgjDiyYKjVEsynXq2w";
  const mint = "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux";
  const block_timestamp = "2026-12-12T12:00:00Z";
  const result = normalizeRecipientMarket(wallet, [
    { attributes: { block_timestamp, to_address: wallet, token_address: mint } },
    { attributes: { block_timestamp, to_address: mint, token_address: mint } },
  ], [{ attributes: { block_timestamp, tx_from_address: wallet, from_token_address: mint } }],
  { attributes: { wallet_address: wallet, balances: [
    { network: "solana", address: mint, symbol: "HNT", balance: "1.02" },
    { network: "base", address: mint, balance: "3" },
  ] } });
  assert.deepEqual(result.transfers, { count: 1, recentAt: Date.parse(block_timestamp), assets: [mint] });
  assert.equal(result.trades?.count, 1);
  assert.deepEqual(result.holdings, [{ mint, symbol: "HNT", quantity: "1.02" }]);
  assert.deepEqual(normalizeRecipientMarket(wallet, [], null, { attributes: { wallet_address: mint, balances: [] } }), {
    transfers: { count: 0, recentAt: null, assets: [] }, trades: null, holdings: null,
  });
});
