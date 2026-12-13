import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { Ed25519Program, Keypair, PublicKey, SystemProgram, Transaction, type TransactionInstruction } from "@solana/web3.js";
import { instruction, paymentAddress, readPayment, vaultAddress, type Action, type MarketRules } from "../src/lib/chain.ts";
import { ASSESSMENT_QUOTE_PATH, protectionQuote } from "../src/lib/market.ts";
import { assessmentBytes, usdMicros, type MarketEvidence } from "../src/lib/protection.ts";
import { proofConnection } from "./proof-rpc.ts";

const network = process.env.KINSHIELD_NETWORK ?? "local";
const devnet = network === "devnet";
assert(devnet || network === "local");
const url = process.env.KINSHIELD_RPC_URL ?? (devnet ? "https://api.devnet.solana.com" : "http://127.0.0.1:8899");
const connection = proofConnection(url);
const genesis = await connection.getGenesisHash();
assert(devnet ? genesis === "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG" : /^(127\.0\.0\.1|localhost)$/.test(new URL(url).hostname));
const program = new PublicKey(process.env.KINSHIELD_PROGRAM_ID ?? "6xorMR7yNcc7atYUgyaMoGiWdXiEB8AThbsX4Asv76ZQ");
assert((await connection.getAccountInfo(program))?.executable, "Program must already be executable.");
const signerPath = process.env.KINSHIELD_TEST_SIGNER;
if (devnet) assert(signerPath, "Dedicated devnet proof signer required.");
const payer = signerPath ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(signerPath, "utf8")))) : Keypair.generate();
const verifier = process.env.KINSHIELD_ASSESSMENT_SIGNER
  ? Keypair.fromSecretKey(Buffer.from(process.env.KINSHIELD_ASSESSMENT_SIGNER, "base64"))
  : Keypair.generate();
const [owner, contact, recipient] = Array.from({ length: 3 }, () => Keypair.generate());
const vault = vaultAddress(program, owner.publicKey);
const requestKey = (id: bigint) => paymentAddress(program, vault, id);
const dailyLimit = 8_000_000n;
const paymentLimit = 3_000_000n;
const quote = await protectionQuote();
const micros = usdMicros(quote.price, true);
assert(micros && Math.floor(Date.now() / 1000) - quote.marketAt < 270, "Fresh, positive CoinGecko market price required.");
const market: MarketRules = { verifier: verifier.publicKey, network: devnet ? 2 : 1, usdLimit: micros / 500n, maxAge: 300, changeBps: 2000 };
const policy = { contact: contact.publicKey, knownRecipient: recipient.publicKey, paymentLimit, dailyLimit, cooldownSeconds: 12 };
const reports: unknown[] = [];
const quotes: MarketEvidence[] = [];
const data = () => ({
  network, genesis, program: program.toBase58(), vault: vault.toBase58(),
  accounts: { owner: owner.publicKey.toBase58(), contact: contact.publicKey.toBase58(), recipient: recipient.publicKey.toBase58(), verifier: verifier.publicKey.toBase58() },
  policy: { paymentLimitLamports: String(paymentLimit), dailyLimitLamports: String(dailyLimit), cooldownSeconds: policy.cooldownSeconds,
    routineLimitUsdMicros: String(market.usdLimit), materialChangeBps: market.changeBps, maximumAgeSeconds: market.maxAge },
  source: "Live CoinGecko Pro REST", quotes, reports,
});
const output = process.env.KINSHIELD_EVIDENCE;
function checkpoint() {
  if (output) writeFileSync(output, JSON.stringify(data(), null, 2) + "\n");
}
if (!devnet && !signerPath) {
  const latest = await connection.getLatestBlockhash();
  const signature = await connection.requestAirdrop(payer.publicKey, 100_000_000);
  await connection.confirmTransaction({ ...latest, signature }, "confirmed");
}
assert(await connection.getBalance(payer.publicKey) >= 30_000_000, "Proof wallet needs at least 0.03 test SOL.");

async function send(label: string, actor: Keypair, instructions: TransactionInstruction[], expected?: number) {
  const before = await connection.getMultipleAccountsInfo([vault, recipient.publicKey]);
  const block = await connection.getLatestBlockhash("confirmed");
  const tx = new Transaction({ feePayer: actor.publicKey, ...block }).add(...instructions);
  tx.sign(actor);
  const signature = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: expected !== undefined, maxRetries: 3 });
  let receipt = null;
  for (let attempt = 0; !receipt && attempt < 36; attempt++) {
    await delay(1100);
    receipt = await connection.getTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 }).catch(() => null);
  }
  assert(receipt?.meta, `No confirmed receipt for ${label}: ${signature}`);
  const after = await connection.getMultipleAccountsInfo([vault, recipient.publicKey]);
  const balances = (accounts: typeof before) => accounts.map(item => item?.lamports ?? 0);
  reports.push({
    label, signature, slot: receipt.slot, blockTime: receipt.blockTime, error: receipt.meta.err,
    feeLamports: receipt.meta.fee, vaultBefore: balances(before)[0], vaultAfter: balances(after)[0],
    destinationBefore: balances(before)[1], destinationAfter: balances(after)[1],
    explorer: devnet ? `https://explorer.solana.com/tx/${signature}?cluster=devnet` : undefined,
  });
  checkpoint();
  assert.deepEqual(receipt.meta.err, expected === undefined ? null : { InstructionError: [instructions.length - 1, { Custom: expected }] }, label);
  if (expected !== undefined) assert.deepEqual(balances(after), balances(before));
  console.log(label, signature);
  return balances(after)[1] - balances(before)[1];
}

async function evidence(id: bigint, amount: bigint) {
  const fresh = await protectionQuote();
  const price = usdMicros(fresh.price, true);
  const issued = Math.floor(Date.now() / 1000);
  assert(price && fresh.marketAt > 0 && issued - fresh.marketAt < 285, "Live quote became stale.");
  const expires = Math.min(issued + 75, fresh.marketAt + market.maxAge);
  const hash = createHash("sha256").update(JSON.stringify(["CoinGecko", ASSESSMENT_QUOTE_PATH, fresh.price, fresh.marketAt])).digest("hex");
  const details = { price: String(price), marketAt: fresh.marketAt, issued, expires, evidence: hash };
  quotes.push(details);
  return Ed25519Program.createInstructionWithPrivateKey({
    privateKey: verifier.secretKey,
    message: assessmentBytes({ network: market.network, program, vault, request: requestKey(id), owner: owner.publicKey,
      recipient: recipient.publicKey, amount, version: 1n, generation: 0n }, details),
  });
}

const act = (label: string, actor: Keypair, action: Action, expected?: number, proof?: TransactionInstruction) =>
  send(label, actor, [...(proof ? [proof] : []), instruction(program, actor.publicKey, vault, action)], expected);

await send("Fund dedicated test roles", payer, [owner, contact, recipient].map((wallet, index) =>
  SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: wallet.publicKey, lamports: [20_000_000, 2_000_000, 1_000_000][index] })));
await act("Create protected account with a USD limit", owner, { kind: "initializeMarket", policy, market });
await act("Accept the trusted-contact role", contact, { kind: "accept", version: 1n });
await send("Fund the protected account", owner, [SystemProgram.transfer({ fromPubkey: owner.publicKey, toPubkey: vault, lamports: 8_000_000 })]);
const request = (id: bigint, amount: bigint) => ({ kind: "request", id, recipient: recipient.publicKey, amount, version: 1n, market: true } as const);
const execute = (id: bigint, market = true) => ({ kind: "execute", request: requestKey(id), recipient: recipient.publicKey, market } as const);
const routine = 1_000_000n;
await act("Open a payment below the USD limit", owner, request(0n, routine), undefined, await evidence(0n, routine));
await act("Missing market evidence is a recorded rejection", owner, execute(0n, false), 6013);
assert.equal(await act("Settle routine payment using live CoinGecko evidence", owner, execute(0n), undefined, await evidence(0n, routine)), Number(routine));
const escalated = 3_000_000n;
await act("Open a payment above the USD limit within the SOL limit", owner, request(1n, escalated), undefined, await evidence(1n, escalated));
const record = await connection.getAccountInfo(requestKey(1n));
assert(record);
const payment = readPayment(record, program, requestKey(1n));
assert(payment.review);
await act("Direct settlement without contact approval is a recorded rejection", owner, execute(1n), 6004, await evidence(1n, escalated));
await act("Approve the exact market generation", contact, { kind: "reviewMarket", request: requestKey(1n), generation: 0n, approve: true });
for (let attempt = 0; ; attempt++) {
  const clock = await connection.getBlockTime(await connection.getSlot());
  if (clock !== null && clock >= payment.executeAfter + 1) break;
  assert(attempt < 45, "Validator clock did not clear the cooling period.");
  await delay(1000);
}
assert.equal(await act("Settle exact payment after approval and cooling-off", owner, execute(1n), undefined, await evidence(1n, escalated)), Number(escalated));
await act("Open a second reviewed payment", owner, request(2n, escalated), undefined, await evidence(2n, escalated));
await act("Cancel the request as owner", owner, { kind: "cancel", request: requestKey(2n) });
await act("Cancelled request cannot settle", owner, execute(2n), 6007, await evidence(2n, escalated));
console.log(`${reports.length} signed adaptive RPC transactions checked on ${network}`);
