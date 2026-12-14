import assert from "node:assert/strict";
import test from "node:test";
import { contactReviewFingerprint, type ContactReviewSnapshot } from "../src/lib/contact-review.ts";

const snapshot: ContactReviewSnapshot = {
  vault: { address: "vault", version: "3", active: true, contact: "contact", knownRecipient: "known",
    paymentLimit: "100", dailyLimit: "200", cooldownSeconds: 3600, verifier: "verifier", usdLimit: "150000000" },
  payment: { address: "request", id: "9", amount: "500", recipient: "recipient", status: "Pending", version: "3",
    review: true, executeAfter: 1800003600, expires: 1800010000,
    market: { generation: "1", initialPrice: "60000000", anchor: "62000000", latest: "62000000",
      marketAt: 1800000000, issued: 1800000001, expires: 1800000075, evidence: "digest" } },
};

test("trusted-contact decision fingerprint changes with every payment and policy field", () => {
  const original = contactReviewFingerprint(snapshot);
  assert.equal(contactReviewFingerprint(structuredClone(snapshot)), original);
  const changedAmount = structuredClone(snapshot);
  changedAmount.payment!.amount = "501";
  assert.notEqual(contactReviewFingerprint(changedAmount), original);
  const changedPolicy = structuredClone(snapshot);
  changedPolicy.vault.version = "4";
  assert.notEqual(contactReviewFingerprint(changedPolicy), original);
  const changedEligibility = structuredClone(snapshot);
  changedEligibility.payment!.status = "Declined";
  assert.notEqual(contactReviewFingerprint(changedEligibility), original);
  const changedGeneration = structuredClone(snapshot);
  changedGeneration.payment!.market!.generation = "2";
  assert.notEqual(contactReviewFingerprint(changedGeneration), original);
  const changedContact = structuredClone(snapshot);
  changedContact.vault.active = false;
  assert.notEqual(contactReviewFingerprint(changedContact), original);
});
