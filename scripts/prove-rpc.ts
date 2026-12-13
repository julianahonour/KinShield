import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { Keypair, PublicKey, SystemProgram, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { instruction, paymentAddress, readPayment, vaultAddress, type Action } from "../src/lib/chain.ts";
import { proofConnection } from "./proof-rpc.ts";

const rpc = process.env.KINSHIELD_RPC_URL ?? "http://127.0.0.1:8899";
const network = process.env.KINSHIELD_NETWORK ?? "local";
assert(network === "local" || network === "devnet", "Only local and devnet are supported here.");
const connection = proofConnection(rpc);
const genesis = await connection.getGenesisHash();
assert(network === "devnet"
  ? genesis === "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG"
  : /^(127\.0\.0\.1|localhost)$/.test(new URL(rpc).hostname), "Unexpected RPC network.");
const program = process.env.KINSHIELD_PROGRAM_ID
  ? new PublicKey(process.env.KINSHIELD_PROGRAM_ID)
  : new PublicKey(createHash("sha256").update("KinShield local validator program v1").digest());
assert((await connection.getAccountInfo(program))?.executable, "The selected program is missing from this network.");

const payer = process.env.KINSHIELD_TEST_SIGNER
  ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(process.env.KINSHIELD_TEST_SIGNER, "utf8"))))
  : null;
if (network === "devnet") assert(payer, "A dedicated funded devnet payer is required.");
const owner = Keypair.generate();
const contact = Keypair.generate();
const recipient = Keypair.generate();
const unknown = Keypair.generate();
const vault = vaultAddress(program, owner.publicKey);
const reports: Record<string, unknown>[] = [];

if (!payer) {
  const block = await connection.getLatestBlockhash();
  const airdrop = await connection.requestAirdrop(owner.publicKey, 1_000_000_000);
  await connection.confirmTransaction({ signature: airdrop, ...block }, "confirmed");
}

async function send(label: string, actor: Keypair, ix: TransactionInstruction, code?: number, observe?: PublicKey) {
  const lamports = await connection.getBalance(vault);
  const destinationBefore = observe && await connection.getBalance(observe);
  const block = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: actor.publicKey, ...block }).add(ix);
  tx.sign(actor);
  const signature = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: code !== undefined });
  let receipt = null;
  for (let attempt = 0; !receipt && attempt < 25; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    receipt = await connection.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
  }
  assert(receipt?.meta, `Could not read confirmed receipt for ${label}`);
  const after = await connection.getBalance(vault);
  const destinationAfter = observe && await connection.getBalance(observe);
  if (code !== undefined) {
    assert.deepEqual(receipt.meta.err, { InstructionError: [0, { Custom: code }] }, label);
    assert.equal(after, lamports, label);
    assert.equal(destinationAfter, destinationBefore, label);
  } else {
    assert.equal(receipt.meta.err, null, label);
  }
  reports.push({
    label, signature, slot: receipt.slot, blockTime: receipt.blockTime, confirmation: "confirmed",
    error: receipt.meta.err, vaultBefore: lamports, vaultAfter: after,
    destination: observe?.toBase58(), destinationBefore, destinationAfter,
    feeLamports: receipt.meta.fee, logs: receipt.meta.logMessages,
    explorer: network === "devnet" ? `https://explorer.solana.com/tx/${signature}?cluster=devnet` : undefined,
  });
  console.log(label, signature);
  return destinationAfter === undefined ? undefined : destinationAfter - (destinationBefore ?? 0);
}

const exec = (label: string, actor: Keypair, action: Action, code?: number, observe?: PublicKey) =>
  send(label, actor, instruction(program, actor.publicKey, vault, action), code, observe);

if (payer) {
  await send("Fund a fresh dedicated owner", payer, SystemProgram.transfer({
    fromPubkey: payer.publicKey, toPubkey: owner.publicKey, lamports: 25_000_000n,
  }));
}
await send("Fund dedicated contact and recipient", owner, SystemProgram.transfer({
  fromPubkey: owner.publicKey, toPubkey: contact.publicKey, lamports: 5_000_000n,
}));
await send("Initialize destination balance for small transfers", owner, SystemProgram.transfer({
  fromPubkey: owner.publicKey, toPubkey: recipient.publicKey, lamports: 1_000_000n,
}));
await send("Initialize second destination balance", owner, SystemProgram.transfer({
  fromPubkey: owner.publicKey, toPubkey: unknown.publicKey, lamports: 1_000_000n,
}));
const policy = {
  contact: contact.publicKey, knownRecipient: recipient.publicKey,
  paymentLimit: 1_000_000n, dailyLimit: 2_000_000n, cooldownSeconds: 45,
};
await exec("Create protected account", owner, { kind: "initialize", policy });
await exec("Accept trusted role", contact, { kind: "accept", version: 1n });
await send("Deposit test SOL", owner, SystemProgram.transfer({
  fromPubkey: owner.publicKey, toPubkey: vault, lamports: 8_000_000n,
}));
const request = (id: bigint, amount: bigint, to = recipient.publicKey) =>
  ({ kind: "request", id, amount, version: 1n, recipient: to } as const);
const address = (id: bigint) => paymentAddress(program, vault, id);
const execute = (id: bigint, to = recipient.publicKey) => ({ kind: "execute", request: address(id), recipient: to } as const);
await exec("Create a routine request", owner, request(0n, 1_000_000n));
assert.equal(await exec("Settle routine payment", owner, execute(0n), undefined, recipient.publicKey), 1_000_000);
await exec("Reject double execution", owner, execute(0n), 6007, recipient.publicKey);
await exec("Create a reviewed payment", owner, request(1n, 1_500_000n, unknown.publicKey));
await exec("Reject execution without trusted approval", owner, execute(1n, unknown.publicKey), 6004, unknown.publicKey);
await exec("Approve exact payment request", contact, { kind: "approve", request: address(1n) });
await exec("Reject reuse of approval", contact, { kind: "approve", request: address(1n) }, 6003);
await exec("Reject settlement signed by contact", contact, execute(1n, unknown.publicKey), 6001, unknown.publicKey);
await exec("Reject contact withdrawal", contact, { kind: "scheduleExit", amount: 1_000_000n }, 6001);
await exec("Reject settlement before cooling-off", owner, execute(1n, unknown.publicKey), 6005, unknown.publicKey);
const account = await connection.getAccountInfo(address(1n));
assert(account);
const payment = readPayment(account, program, address(1n));
for (let attempt = 0; attempt < 80; attempt++) {
  const slot = await connection.getSlot("confirmed");
  const clock = await connection.getBlockTime(slot);
  if (clock !== null && clock >= payment.executeAfter + 2) break;
  assert(attempt < 79, "RPC clock did not advance to the execution time.");
  await new Promise(resolve => setTimeout(resolve, 1000));
}
assert.equal(await exec("Settle after approval and cooling-off", owner, execute(1n, unknown.publicKey), undefined, unknown.publicKey), 1_500_000);
await exec("Create payment to unfamiliar recipient below the limit", owner, request(2n, 900_000n, unknown.publicKey));
const unfamiliar = await connection.getAccountInfo(address(2n));
assert(unfamiliar && readPayment(unfamiliar, program, address(2n)).review);
await exec("Decline the unfamiliar recipient payment", contact, { kind: "decline", request: address(2n) });
await exec("Reject settlement after decline", owner, execute(2n, unknown.publicKey), 6007, unknown.publicKey);
await exec("Create a second reviewed request", owner, request(3n, 1_500_000n, unknown.publicKey));
await exec("Cancel request as owner", owner, { kind: "cancel", request: address(3n) });
await exec("Reject settlement after cancellation", owner, execute(3n, unknown.publicKey), 6007, unknown.publicKey);
const data = {
  network, genesis, program: program.toBase58(), vault: vault.toBase58(),
  accounts: { owner: owner.publicKey.toBase58(), contact: contact.publicKey.toBase58() },
  policy: { paymentLimitLamports: "1000000", dailyLimitLamports: "2000000", cooldownSeconds: 45 },
  requests: [0n, 1n, 2n, 3n].map(id => address(id).toBase58()),
  reports,
};
if (process.env.KINSHIELD_EVIDENCE) {
  writeFileSync(process.env.KINSHIELD_EVIDENCE, JSON.stringify(data, null, 2) + "\n");
}
console.log(`${reports.length} signed RPC transactions checked on ${network}`);
