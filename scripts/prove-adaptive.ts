import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { Ed25519Program, Keypair, PublicKey, SystemProgram, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { FailedTransactionMetadata, LiteSVM } from "litesvm";
import bs58 from "bs58";
import { instruction, paymentAddress, readPayment, readVault, vaultAddress, type Action, type MarketRules } from "../src/lib/chain.ts";
import { assessmentBytes, type AssessmentBinding } from "../src/lib/protection.ts";

const binary = process.env.KINSHIELD_PROGRAM_BINARY ?? "program/target/deploy/kinshield.so";
const digest = (value: string | Buffer) => createHash("sha256").update(value).digest();
const program = new PublicKey(digest("KinShield local validator program v1"));
const vm = new LiteSVM();
vm.addProgramFromFile(program, binary);
const [owner, contact, recipient, unknown, verifier, impostor, otherOwner] = Array.from({ length: 7 }, () => Keypair.generate());
const vault = vaultAddress(program, owner.publicKey);
const otherVault = vaultAddress(program, otherOwner.publicKey);
const sol = 1_000_000_000n;
const usd = 1_000_000n;
const epoch = 1_800_000_000;
let second = 0;
const records: unknown[] = [];

function clock(after: number) {
  second = after;
  const header = vm.getClock();
  header.unixTimestamp = BigInt(epoch + second);
  vm.setClock(header);
}

for (const wallet of [owner, contact, recipient, unknown, verifier, impostor, otherOwner]) {
  assert(!(vm.airdrop(wallet.publicKey, sol * 100n) instanceof FailedTransactionMetadata));
}
clock(0);

const policy = { contact: contact.publicKey, knownRecipient: recipient.publicKey, paymentLimit: sol, dailyLimit: 8n * sol, cooldownSeconds: 30 };
const market: MarketRules = { verifier: verifier.publicKey, network: 1, usdLimit: 150n * usd, maxAge: 120, changeBps: 1000 };
const amount = sol;
const address = (id: bigint) => paymentAddress(program, vault, id);
const balance = (key: PublicKey) => vm.getBalance(key) ?? 0n;
const info = (key: PublicKey) => {
  const account = vm.getAccount(key);
  assert(account);
  return { ...account, data: Buffer.from(account.data), lamports: Number(account.lamports) };
};
const view = (id: bigint) => readPayment(info(address(id)), program, address(id));
const marketState = (id: bigint) => {
  const state = view(id).market;
  assert(state);
  return state;
};

function sign(id: bigint, price: bigint, alteration: Partial<AssessmentBinding> = {}, signer = verifier, at = second, expires = second + 60) {
  const binding: AssessmentBinding = {
    network: 1, program, vault, request: address(id), owner: owner.publicKey, recipient: recipient.publicKey,
    version: 1n, generation: 0n, amount, ...alteration,
  };
  const message = assessmentBytes(binding, {
    price: String(price * usd), marketAt: epoch + at, issued: epoch + at, expires: epoch + expires,
    evidence: digest(`controlled fixture ${price} at ${at}`).toString("hex"),
  });
  return Ed25519Program.createInstructionWithPrivateKey({ privateKey: signer.secretKey, message });
}

function run(label: string, actor: Keypair, operation: TransactionInstruction, expected?: number | "signature", proof?: TransactionInstruction) {
  vm.expireBlockhash();
  const before = [balance(vault), balance(recipient.publicKey), balance(unknown.publicKey)];
  const tx = new Transaction({ feePayer: actor.publicKey, recentBlockhash: vm.latestBlockhash() })
    .add(...(proof ? [proof, operation] : [operation]));
  tx.sign(actor);
  const result = vm.sendTransaction(tx);
  const failed = result instanceof FailedTransactionMetadata;
  const log = (failed ? result.meta() : result).logs();
  const after = [balance(vault), balance(recipient.publicKey), balance(unknown.publicKey)];
  if (expected === undefined) {
    assert(!failed, `${label}: ${failed && result.toString()} ${log.join("\n")}`);
  } else {
    assert(failed, label);
    if (expected !== "signature") {
      assert(log.some(message => message.includes(`custom program error: 0x${expected.toString(16)}`)), `${label}: ${log.join("\n")}`);
    }
    assert.deepEqual(after, before, label);
  }
  assert(tx.signature);
  records.push({
    label, signature: bs58.encode(tx.signature), clockUnix: epoch + second, expected: expected ?? null,
    vaultBefore: String(before[0]), vaultAfter: String(after[0]), recipientBefore: String(before[1]),
    recipientAfter: String(after[1]), result: failed ? "rejected" : "executed",
  });
}

const apply = (label: string, actor: Keypair, action: Action, expected?: number | "signature", proof?: TransactionInstruction) =>
  run(label, actor, instruction(program, actor.publicKey, vault, action), expected, proof);
const request = (id: bigint, to = recipient.publicKey, proof = true) =>
  ({ kind: "request", id, amount, recipient: to, version: 1n, market: proof } as const);
const execute = (id: bigint, proof = true, to = recipient.publicKey) =>
  ({ kind: "execute", request: address(id), recipient: to, market: proof } as const);
const record = (id: bigint) => ({ kind: "recordMarket", request: address(id) } as const);
const review = (id: bigint, generation: bigint, approve = true) =>
  ({ kind: "reviewMarket", request: address(id), generation, approve } as const);

apply("Initialize with an owner-pinned assessment verifier", owner, { kind: "initializeMarket", policy, market });
apply("Trusted contact explicitly accepts", contact, { kind: "accept", version: 1n });
run("Fund market-aware vault", owner, SystemProgram.transfer({ fromPubkey: owner.publicKey, toPubkey: vault, lamports: 12n * sol }));
apply("Legacy request without assessment is rejected", owner, request(0n, recipient.publicKey, false), 6013);
apply("Incorrect signer cannot assess payment", owner, request(0n), 6013, sign(0n, 120n, {}, impostor));
apply("Assessment for another network is rejected", owner, request(0n), 6013, sign(0n, 120n, { network: 2 }));
apply("Assessment for another program is rejected", owner, request(0n), 6013, sign(0n, 120n, { program: otherOwner.publicKey }));
apply("Assessment for another owner is rejected", owner, request(0n), 6013, sign(0n, 120n, { owner: otherOwner.publicKey }));
apply("Assessment cannot be reused across vaults", owner, request(0n), 6013, sign(0n, 120n, { vault: otherVault }));
apply("Assessment cannot be reused across requests", owner, request(0n), 6013, sign(0n, 120n, { request: address(1n) }));
apply("Assessed amount is bound exactly", owner, request(0n), 6013, sign(0n, 120n, { amount: amount - 1n }));
apply("Assessed recipient is bound exactly", owner, request(0n), 6013, sign(0n, 120n, { recipient: unknown.publicKey }));
apply("An obsolete policy version is rejected", owner, request(0n), 6013, sign(0n, 120n, { version: 0n }));
const wrongAsset = Buffer.from(sign(0n, 120n).data.subarray(112));
wrongAsset[17] = 1;
apply("Reject authenticated evidence for an unsupported asset", owner, request(0n), 6013,
  Ed25519Program.createInstructionWithPrivateKey({ privateKey: verifier.secretKey, message: wrongAsset }));
const damaged = sign(0n, 120n);
damaged.data[48] ^= 1;
apply("Corrupt signature is rejected", owner, request(0n), "signature", damaged);

apply("Create routine payment below the USD limit", owner, request(0n), undefined, sign(0n, 120n));
assert.equal(view(0n).review, false);
apply("Legacy settlement cannot bypass market policy", owner, execute(0n, false), 6013);
apply("Unrelated verifier cannot settle", verifier, execute(0n), 6001, sign(0n, 120n));
const starting = balance(recipient.publicKey);
apply("Settle routine payment with authenticated market evidence", owner, execute(0n), undefined, sign(0n, 120n));
assert.equal(balance(recipient.publicKey) - starting, amount);
apply("Executed market request cannot settle again", owner, execute(0n), 6007, sign(0n, 120n));

clock(1);
apply("USD threshold escalates a familiar payment within the SOL limit", owner, request(1n), undefined, sign(1n, 151n));
assert.equal(view(1n).review, true);
apply("Owner cannot settle an escalated payment directly", owner, execute(1n), 6004, sign(1n, 151n));
apply("Review must bind the current market generation", contact, { kind: "approve", request: address(1n) }, 6014);
apply("Initial trusted review binds generation zero", contact, review(1n, 0n));
apply("Escalated payment cannot bypass cooling-off", owner, execute(1n), 6005, sign(1n, 151n));
clock(31);
apply("Timestamp-only refresh preserves valid approval", owner, record(1n), undefined, sign(1n, 151n));
assert.equal(marketState(1n).generation, 0n);
assert.equal(view(1n).status, "Approved");
clock(40);
apply("Settlement with material movement requires recorded reassessment", owner, execute(1n), 6014, sign(1n, 122n));
apply("A signed material reassessment starts a new review and cooling period", owner, record(1n), undefined, sign(1n, 122n));
assert(view(1n).review && view(1n).status === "Pending" && marketState(1n).generation === 1n);
apply("A stale signed review intent cannot approve the new generation", contact, review(1n, 0n), 6014);
apply("A superseded signed assessment cannot settle", owner, execute(1n), 6013, sign(1n, 151n));
apply("A favorable quote cannot remove mandatory review", owner, execute(1n), 6004, sign(1n, 122n, { generation: 1n }));
apply("Contact records a renewed review for the exact generation", contact, review(1n, 1n));
apply("Renewed review still requires cooling-off", owner, execute(1n), 6005, sign(1n, 122n, { generation: 1n }));
clock(70);
apply("Reject expired signed assessment", owner, execute(1n), 6013, sign(1n, 122n, { generation: 1n }, verifier, 40, 70));
const beforeReviewed = balance(recipient.publicKey);
apply("Settle only after renewed review, time and fresh quote", owner, execute(1n), undefined, sign(1n, 122n, { generation: 1n }));
assert.equal(balance(recipient.publicKey) - beforeReviewed, amount);

clock(71);
apply("Unfamiliar recipient still needs review despite favorable quote", owner, request(2n, unknown.publicKey),
  undefined, sign(2n, 100n, { recipient: unknown.publicKey }));
apply("The configured contact may decline", contact, review(2n, 0n, false));
apply("Declined request is terminal", owner, execute(2n, true, unknown.publicKey), 6007, sign(2n, 100n, { recipient: unknown.publicKey }));

apply("Only the owner can schedule a protection downgrade", verifier, { kind: "scheduleMarket", policy, market: null }, 6001);
apply("Owner schedules a delayed policy downgrade", owner, { kind: "scheduleMarket", policy, market: null });
apply("Downgrade cannot apply early", owner, { kind: "applyPolicy" }, 6005);
apply("Owner schedules a return without assessor participation", owner, { kind: "scheduleExit", amount });
apply("Assessment signer cannot execute owner return", verifier, { kind: "executeExit" }, 6001);
apply("Owner return cannot execute early", owner, { kind: "executeExit" }, 6005);
clock(71 + 172800);
apply("Owner retains delayed exit during an assessment outage", owner, { kind: "executeExit" });
apply("Owner explicitly applies a delayed downgrade", owner, { kind: "applyPolicy" });
assert.equal(readVault(info(vault), program, vault).market, null);

const legacy = (label: string, action: Action, error?: number) =>
  run(label, otherOwner, instruction(program, otherOwner.publicKey, otherVault, action), error);
legacy("Initialize an old-layout vault", { kind: "initialize", policy });
legacy("Extend the old layout and schedule market rules", { kind: "scheduleMarket", policy, market });
const pending = readVault(info(otherVault), program, otherVault);
assert(pending.marketCapable && !pending.market && pending.pendingMarket?.verifier.equals(verifier.publicKey));
assert.equal(pending.policy.paymentLimit, policy.paymentLimit);
legacy("A migration cannot activate a pending policy early", { kind: "applyPolicy" }, 6005);
clock(second + 172800);
legacy("Activate the market policy through the original delay", { kind: "applyPolicy" });
const migrated = readVault(info(otherVault), program, otherVault);
assert(migrated.market?.verifier.equals(verifier.publicKey));
assert.equal(migrated.version, 2n);

const evidence = {
  environment: "Local LiteSVM using controlled price and clock fixtures",
  program: program.toBase58(), artifactSha256: digest(readFileSync(binary)).toString("hex"),
  verified: records.length, reports: records,
};
if (process.env.KINSHIELD_EVIDENCE) writeFileSync(process.env.KINSHIELD_EVIDENCE, JSON.stringify(evidence, null, 2) + "\n");
console.log(`${records.length} adaptive protection runtime checks passed`);
