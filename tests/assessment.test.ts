import assert from "node:assert/strict";
import test from "node:test";
import { assessPayment, formatSol, formatUsd, normalizeDecimal, parseSol, paymentState, stablecoinDeviation } from "../src/lib/assessment.ts";

test("SOL amounts preserve lamports and reject unsupported precision and overflow", () => {
  assert.equal(parseSol("0.000000001"), 1n);
  assert.equal(formatSol(7020000009n), "7.020000009");
  assert.equal(parseSol("18446744073.709551615"), 18446744073709551615n);
  for (const invalid of ["0", "1.0000000001", "1e3", "1,000", "-2", "18446744073.709551616"]) {
    assert.throws(() => parseSol(invalid));
  }
});

test("USD reference rounds half-up with integer arithmetic", () => {
  assert.equal(formatUsd("0.015", 1_000_000_000n), "$0.02");
  assert.equal(formatUsd("12.34", parseSol("450")), "$5,553.00");
  assert.equal(normalizeDecimal(1e-10), "0.0000000001");
  assert.equal(normalizeDecimal("unknown"), null);
  assert.deepEqual(stablecoinDeviation("0.98"), { percent: "2.00%", direction: "below", material: true });
});

test("known recipient and both limits determine who reviews", () => {
  const base = { known: true, amount: 5n, limit: 5n, remaining: 5n, cooldownSeconds: 30 };
  assert.equal(assessPayment(base).review, false);
  assert.equal(assessPayment({ ...base, known: false }).reasons.length, 1);
  assert.equal(assessPayment({ ...base, amount: 6n }).reasons.length, 2);
  assert.equal(assessPayment({ ...base, remaining: 4n }).cooldownSeconds, 30);
});

test("closed, expired and superseded states take precedence over cooling-off", () => {
  assert.equal(paymentState("Executed", true, 1n, 2n, 10, 8, 9), "Executed");
  assert.equal(paymentState("Approved", true, 1n, 1n, 10, 8, 9), "Expired");
  assert.equal(paymentState("Approved", true, 1n, 2n, 7, 8, 9), "Policy changed");
  assert.equal(paymentState("Pending", true, 1n, 1n, 7, 8, 9), "Awaiting review");
  assert.equal(paymentState("Approved", true, 1n, 1n, 7, 8, 9), "Cooling off");
  assert.equal(paymentState("Approved", true, 1n, 1n, 8, 8, 9), "Ready to send");
});
