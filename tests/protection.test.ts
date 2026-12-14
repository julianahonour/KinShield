import assert from "node:assert/strict";
import { test } from "node:test";
import { PublicKey } from "@solana/web3.js";
import { parseAssessmentQuote } from "../src/lib/market.ts";
import { assessmentBytes, exceedsReferenceLimit, materialChange, usdMicros, validateHostedVerifier } from "../src/lib/protection.ts";
import type { MarketRules, MarketState } from "../src/lib/chain.ts";

test("CoinGecko protected quotes preserve decimals before fixed-point conversion", () => {
  const record = parseAssessmentQuote('{"solana":{"usd":57.99000100000000001,"last_updated_at":1800000000}}');
  assert.equal(record.price, "57.99000100000000001");
  assert.equal(usdMicros(record.price, true), 57_990_002n);
  assert.equal(usdMicros(record.price), null);
  assert.throws(() => parseAssessmentQuote('{"solana":{"usd":45,"last_updated_at":null}}'));
  assert.throws(() => parseAssessmentQuote('{"solana":{"last_updated_at":1800000000}}'));
});

test("limit equality stays routine, while upward crossings or significant moves require review", () => {
  const rules: MarketRules = { verifier: PublicKey.default, network: 1, usdLimit: 150_000_000n, maxAge: 120, changeBps: 1000 };
  const state: MarketState = {
    generation: 0n, initialPrice: 145_000_000n, anchor: 145_000_000n,
    latest: 145_000_000n, marketAt: 1, issued: 1, expires: 2, evidence: "", initialMarketAt: 1,
  };
  const sol = 1_000_000_000n;
  assert.equal(exceedsReferenceLimit(rules, 150_000_000n, sol), false);
  assert.equal(exceedsReferenceLimit(rules, 150_000_000n, sol + 1n), true);
  assert.equal(materialChange(rules, state, 150_000_000n, sol), false);
  assert.equal(materialChange(rules, state, 150_000_001n, sol), true);
  assert.equal(materialChange(rules, state, 130_500_000n, sol), true);
  assert.equal(materialChange(rules, state, 130_500_001n, sol), false);
});

test("attestation serialization has the documented domain, lengths and little-endian fields", () => {
  const key = (value: number) => new PublicKey(new Uint8Array(32).fill(value));
  const bytes = assessmentBytes({ network: 2, program: key(1), vault: key(2), request: key(3),
    owner: key(4), recipient: key(5), version: 256n, generation: 7n, amount: 16_000_000n },
  { price: "57800000", marketAt: 1, issued: 2, expires: 3, evidence: "ab".repeat(32) });
  assert.equal(bytes.length, 267);
  assert.equal(bytes.toString("ascii", 0, 16), "KINSHIELD-MKT-01");
  assert.deepEqual([...bytes.subarray(16, 20)], [2, 0, 1, 1]);
  assert.equal(bytes.readBigUInt64LE(179), 256n);
  assert.equal(bytes.readBigUInt64LE(187), 7n);
  assert.equal(bytes.readBigUInt64LE(195), 16_000_000n);
  assert.equal(bytes.readBigUInt64LE(203), 57_800_000n);
  assert.equal(bytes.subarray(235).toString("hex"), "ab".repeat(32));
});

test("USD protection only accepts the hosted verifier for the selected network", () => {
  const hosted = PublicKey.default.toBase58();
  assert.equal(validateHostedVerifier(hosted, hosted, "devnet", "devnet").toBase58(), hosted);
  assert.throws(() => validateHostedVerifier(hosted, null, "devnet", "devnet"), /signer is not configured/);
  assert.throws(() => validateHostedVerifier("not-a-key", hosted, "devnet", "devnet"), /valid assessment verifier/);
  assert.throws(() => validateHostedVerifier(hosted, hosted, "mainnet", "devnet"), /different Solana network/);
  assert.throws(() => validateHostedVerifier(new PublicKey(new Uint8Array(32).fill(2)).toBase58(), hosted, "devnet", "devnet"), /does not match the hosted service/);
});
