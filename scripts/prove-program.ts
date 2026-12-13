import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { Buffer } from "node:buffer";
import { LiteSVM, FailedTransactionMetadata } from "litesvm";
import { Keypair, PublicKey, SystemProgram, Transaction, type TransactionInstruction } from "@solana/web3.js";
import bs58 from "bs58";
import {
  instruction, paymentAddress, readPayment, readVault, vaultAddress, type Action, type Policy,
} from "../src/lib/chain.ts";

const binary = process.env.KINSHIELD_PROGRAM_BINARY ?? "program/target/deploy/kinshield.so";
const digest = (value: string | Buffer) => createHash("sha256").update(value).digest();
const program = new PublicKey(digest("KinShield local validator program v1"));
const vm = new LiteSVM();
vm.addProgramFromFile(program, binary);

const owner = Keypair.generate();
const contact = Keypair.generate();
const known = Keypair.generate();
const newRecipient = Keypair.generate();
const replacement = Keypair.generate();
const vault = vaultAddress(program, owner.publicKey);
const sol = 1_000_000_000n;
const policy: Policy = {
  contact: contact.publicKey,
  knownRecipient: known.publicKey,
  paymentLimit: sol,
  dailyLimit: 2n * sol,
  cooldownSeconds: 60,
};

const reports: Record<string, unknown>[] = [];
const beginning = 1_800_000_000n;
function setTime(seconds: bigint) {
  const clock = vm.getClock();
  clock.unixTimestamp = beginning + seconds;
  vm.setClock(clock);
}
setTime(0n);

for (const wallet of [owner, contact, known, newRecipient, replacement]) {
  const funding = vm.airdrop(wallet.publicKey, 20n * sol);
  assert(funding && !(funding instanceof FailedTransactionMetadata), funding?.toString());
}

function balance(address: PublicKey) {
  return vm.getBalance(address) ?? 0n;
}

function view(address: PublicKey) {
  const info = vm.getAccount(address);
  assert(info, `Missing account ${address.toBase58()}`);
  return { ...info, lamports: Number(info.lamports), data: Buffer.from(info.data) };
}

function run(
  label: string, actor: Keypair, operation: TransactionInstruction,
  expectedCode?: number, observedRecipient?: PublicKey,
) {
  vm.expireBlockhash();
  const preVault = balance(vault);
  const preRecipient = observedRecipient ? balance(observedRecipient) : undefined;
  const tx = new Transaction({ feePayer: actor.publicKey, recentBlockhash: vm.latestBlockhash() }).add(operation);
  tx.sign(actor);
  const result = vm.sendTransaction(tx);
  const failed = result instanceof FailedTransactionMetadata;
  const meta = failed ? result.meta() : result;
  const outcome = failed ? result.err().toString() : "success";
  if (expectedCode === undefined) {
    assert(!failed, `${label}: ${outcome}\n${meta.logs().join("\n")}`);
  } else {
    const hex = expectedCode.toString(16);
    assert(failed && meta.logs().some(log => log.includes(`custom program error: 0x${hex}`)), `${label}: ${outcome}\n${meta.logs().join("\n")}`);
    assert.equal(balance(vault), preVault, label);
    if (observedRecipient) assert.equal(balance(observedRecipient), preRecipient, label);
  }
  assert(tx.signature);
  reports.push({
    label, signer: actor.publicKey.toBase58(), signature: bs58.encode(tx.signature),
    clockUnix: String(vm.getClock().unixTimestamp), runtimeSlot: String(vm.getClock().slot),
    status: failed ? "rejected" : "executed", expectedCode, outcome,
    request: [2, 3, 4, 5, 6].includes(operation.data[0]) && operation.programId.equals(program)
      ? operation.keys[2].pubkey.toBase58() : undefined,
    vaultBefore: String(preVault), vaultAfter: String(balance(vault)),
    observedRecipient: observedRecipient?.toBase58(),
    recipientBefore: preRecipient?.toString(),
    recipientAfter: observedRecipient && String(balance(observedRecipient)),
    logs: meta.logs(),
  });
}

function apply(label: string, actor: Keypair, action: Action, code?: number, recipient?: PublicKey) {
  run(label, actor, instruction(program, actor.publicKey, vault, action), code, recipient);
}

const version = 1n;
const address = (id: number) => paymentAddress(program, vault, BigInt(id));
const request = (id: number, amount: bigint, recipient = known.publicKey) =>
  ({ kind: "request", id: BigInt(id), amount, version, recipient } as const);
const execute = (id: number, recipient = known.publicKey) =>
  ({ kind: "execute", request: address(id), recipient } as const);

run("Prefund a vault address before setup", owner, SystemProgram.transfer({
  fromPubkey: owner.publicKey, toPubkey: vault, lamports: 500_000n,
}));
apply("Create protected account", owner, { kind: "initialize", policy });
assert(readVault(view(vault), program, vault).owner.equals(owner.publicKey));
apply("Reject a different invitation signer", newRecipient, { kind: "accept", version }, 6001);
apply("Reject the wrong invitation version", contact, { kind: "accept", version: 2n }, 6008);
apply("Accept trusted role", contact, { kind: "accept", version });
apply("Reject repeated acceptance", contact, { kind: "accept", version }, 6007);
run("Deposit test SOL", owner, SystemProgram.transfer({
  fromPubkey: owner.publicKey, toPubkey: vault, lamports: 13n * sol,
}));
apply("Contact cannot create a payment", contact, request(0, sol), 6001);
apply("Insufficient protected balance", owner, request(0, 15n * sol), 6009);
apply("Create routine payment", owner, request(0, sol));
const stored = readPayment(view(address(0)), program, address(0));
assert.equal(stored.amount, sol);
assert(stored.recipient.equals(known.publicKey));
assert.equal(stored.review, false);
apply("Reject a different destination", owner, execute(0, newRecipient.publicKey), 6000, newRecipient.publicKey);
const beforeRoutine = balance(known.publicKey);
apply("Settle routine payment", owner, execute(0), undefined, known.publicKey);
assert.equal(balance(known.publicKey) - beforeRoutine, sol);
apply("Reject second execution of routine payment", owner, execute(0), 6007, known.publicKey);
apply("Reject previously used request ID", owner, request(0, sol), 6003);

apply("Create a payment above the per-payment limit", owner, request(1, 2n * sol, newRecipient.publicKey));
apply("Reject settlement without review", owner, execute(1, newRecipient.publicKey), 6004, newRecipient.publicKey);
apply("Reject owner acting as reviewer", owner, { kind: "approve", request: address(1) }, 6001);
apply("Record trusted contact approval", contact, { kind: "approve", request: address(1) });
apply("Reject repeated approval of the same request", contact, { kind: "approve", request: address(1) }, 6003);
apply("Reject contact settlement", contact, execute(1, newRecipient.publicKey), 6001);
apply("Reject settlement before cooling-off", owner, execute(1, newRecipient.publicKey), 6005);
setTime(60n);
const reviewedBefore = balance(newRecipient.publicKey);
apply("Settle approved payment after cooling-off", owner, execute(1, newRecipient.publicKey), undefined, newRecipient.publicKey);
assert.equal(balance(newRecipient.publicKey) - reviewedBefore, 2n * sol);

apply("Queue first routine payment against remaining allowance", owner, request(2, sol));
apply("Queue another payment against the same allowance", owner, request(3, sol));
apply("Consume remaining routine allowance", owner, execute(2));
apply("Reject spending over daily routine allowance", owner, execute(3), 6010);
apply("Above remaining daily allowance requires review", owner, request(4, sol));
assert(readPayment(view(address(4)), program, address(4)).review);
apply("Decline the request", contact, { kind: "decline", request: address(4) });
apply("Rejected after decline", owner, execute(4), 6007);
apply("A new recipient requires review below the limit", owner, request(5, sol / 2n, newRecipient.publicKey));
apply("Cancel the request as owner", owner, { kind: "cancel", request: address(5) });
apply("Rejected after cancellation", owner, execute(5, newRecipient.publicKey), 6007);

apply("Reject a contact policy change", contact, { kind: "schedulePolicy", policy }, 6001);
apply("Schedule change to limits and contact", owner, {
  kind: "schedulePolicy", policy: { ...policy, contact: replacement.publicKey, dailyLimit: 3n * sol },
});
apply("Reject early policy change", owner, { kind: "applyPolicy" }, 6005);
apply("Reject contact-controlled exit", contact, { kind: "scheduleExit", amount: sol }, 6001);
apply("Schedule exact owner exit amount", owner, { kind: "scheduleExit", amount: sol });
apply("Contact cannot execute the owner's scheduled exit", contact, { kind: "executeExit" }, 6001, owner.publicKey);
apply("Reject early owner exit", owner, { kind: "executeExit" }, 6005);
assert.equal(readVault(view(vault), program, vault).exitAmount, sol);
setTime(172_860n);
apply("Execute owner exit after 48 hours", owner, { kind: "executeExit" }, undefined, owner.publicKey);
apply("Reject replay of owner exit", owner, { kind: "executeExit" }, 6003);
apply("Apply replacement policy after 48 hours", owner, { kind: "applyPolicy" });
assert.equal(readVault(view(vault), program, vault).version, 2n);
apply("Reject settlement under superseded policy", owner, execute(3), 6008);
apply("Former contact cannot consent to replacement", contact, { kind: "accept", version: 2n }, 6001);
apply("Replacement contact consents", replacement, { kind: "accept", version: 2n });
apply("Create new-version routine request", owner, { ...request(6, sol), version: 2n });
setTime(172_860n + 7n * 86_400n);
apply("Reject settlement after request expires", owner, execute(6), 6006);
assert(balance(vault) >= vm.minimumBalanceForRentExemption(273n));

const evidence = {
  environment: "Local LiteSVM. Clock advancement is controlled by the test. Signatures are local and have no public explorer.",
  program: program.toBase58(),
  sha256: digest(readFileSync(binary)).toString("hex"),
  vault: vault.toBase58(),
  accounts: {
    owner: owner.publicKey.toBase58(), contact: contact.publicKey.toBase58(),
    known: known.publicKey.toBase58(), newRecipient: newRecipient.publicKey.toBase58(),
    replacement: replacement.publicKey.toBase58(),
  },
  policy: { paymentLimitLamports: "1000000000", dailyLimitLamports: "2000000000", cooldownSeconds: 60 },
  instructionsVerified: reports.length,
  finalVaultLamports: String(balance(vault)),
  reports,
};
if (process.env.KINSHIELD_EVIDENCE) {
  writeFileSync(process.env.KINSHIELD_EVIDENCE, JSON.stringify(evidence, null, 2) + "\n");
}
console.log(`${reports.length} SBF runtime checks passed for ${program.toBase58()}`);
