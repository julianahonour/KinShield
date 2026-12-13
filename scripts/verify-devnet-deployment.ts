import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { Connection, PublicKey } from "@solana/web3.js";

const endpoint = "https://api.devnet.solana.com";
const rpc = new Connection(endpoint, { commitment: "finalized", disableRetryOnRateLimit: true });
const [signature, programAddress, payerAddress, bufferAddress, before, expectedHash] = process.argv.slice(2);
assert(signature && expectedHash && /^\d+$/.test(before), "Supply signature, public addresses, starting lamports and expected SHA-256.");
const program = new PublicKey(programAddress);
const payer = new PublicKey(payerAddress);
const buffer = new PublicKey(bufferAddress);
const loader = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");
const dataAddress = PublicKey.findProgramAddressSync([program.toBuffer()], loader)[0];
const genesis = await rpc.getGenesisHash();
assert.equal(genesis, "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG");
const [accounts, response] = await Promise.all([
  rpc.getMultipleAccountsInfoAndContext([program, dataAddress, payer, buffer]),
  fetch(endpoint, {
    method: "POST", headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(10_000),
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getTransaction", params: [
      signature, { commitment: "finalized", encoding: "json", maxSupportedTransactionVersion: 1 },
    ] }),
  }),
]);
const receipt = (await response.json()).result;
const [p, d, w, b] = accounts.value;
assert(receipt?.meta && !receipt.meta.err && p?.executable && d && w && !b);
assert(p.owner.equals(loader) && d.owner.equals(loader));
assert.equal(p.data.readUInt32LE(0), 2);
assert.equal(d.data.readUInt32LE(0), 3);
assert.equal(d.data[12], 1);
const sha256 = createHash("sha256").update(d.data.subarray(45)).digest("hex");
assert.equal(sha256, expectedHash);
const result = {
  network: "devnet", genesis, slot: receipt.slot, observedSlot: accounts.context.slot, program: program.toBase58(),
  programData: dataAddress.toBase58(), loader: loader.toBase58(), executable: p.executable, signature,
  authority: new PublicKey(d.data.subarray(13, 45)).toBase58(), payer: payer.toBase58(), payerAfterDeploymentLamports: w.lamports,
  initialPayerLamports: Number(before), uploadAndDeploySpentLamports: Number(before) - w.lamports,
  successfulFinalTransactionFeeLamports: receipt.meta.fee, programRentLamports: p.lamports, programDataRentLamports: d.lamports,
  buffer: buffer.toBase58(), bufferClosed: !b, sha256,
  explorer: "https://explorer.solana.com/tx/" + signature + "?cluster=devnet",
};
if (process.env.KINSHIELD_EVIDENCE) writeFileSync(process.env.KINSHIELD_EVIDENCE, JSON.stringify(result, null, 2) + "\n");
console.log(JSON.stringify(result));
