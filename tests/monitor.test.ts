import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import test from "node:test";
import { Keypair, PublicKey, type Connection } from "@solana/web3.js";
import { MARKET_PAYMENT_SIZE, MARKET_VAULT_SIZE, VAULT_SIZE, paymentAddress, vaultAddress } from "../src/lib/chain.ts";
import { createObservationServer } from "../scripts/monitor-access.ts";

function identity() {
  const keys = generateKeyPairSync("ed25519");
  const publicKey = new PublicKey(keys.publicKey.export({ format: "der", type: "spki" }).subarray(-32));
  return { publicKey, sign: (message: string) => sign(null, Buffer.from(message), keys.privateKey).toString("hex") };
}

test("observer verifies an exact, one-use challenge and current on-chain role", async () => {
  const owner = identity();
  const contact = identity();
  const outsider = identity();
  const program = Keypair.generate().publicKey;
  const vault = vaultAddress(program, owner.publicKey);
  const payment = paymentAddress(program, vault, 0n);
  const vaultData = Buffer.alloc(MARKET_VAULT_SIZE);
  vaultData.write("KINVAULT");
  owner.publicKey.toBuffer().copy(vaultData, 8);
  contact.publicKey.toBuffer().copy(vaultData, 56);
  vaultData[140] = 1;
  vaultData[VAULT_SIZE + 32] = 2;
  vaultData.writeBigUInt64LE(1000n, VAULT_SIZE + 33);
  const paymentData = Buffer.alloc(MARKET_PAYMENT_SIZE);
  paymentData.write("KINPAY01");
  vault.toBuffer().copy(paymentData, 8);
  paymentData[96] = 1;
  paymentData.writeBigInt64LE(BigInt(Math.floor(Date.now() / 1000) + 600), 114);
  const data = (buffer: Buffer) => ({ data: buffer, owner: program, executable: false, lamports: 1 });
  const rpc = { getAccountInfo: async (key: PublicKey) => key.equals(vault) ? data(vaultData) : key.equals(payment) ? data(paymentData) : null };
  const alert = { status: "material-change" as const, checkedAt: 1, marketAt: 1, generation: "0", source: "CoinGecko REST" };
  const server = createObservationServer({ origin: "https://kinshield.example", secret: "local-test-secret".repeat(3), program,
    rpc: rpc as unknown as Connection, journal: () => ({
      current: { [payment.toBase58()]: alert },
      events: [{ ...alert, request: payment.toBase58() }, { ...alert, request: Keypair.generate().publicKey.toBase58() }],
    }),
  });
  await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); });
  try {
    const address = server.address();
    assert(address && typeof address === "object");
    const call = (path: string, body: unknown) => fetch(`http://127.0.0.1:${address.port}/${path}`, {
      method: "POST", headers: { Authorization: "Bearer " + "local-test-secret".repeat(3) }, body: JSON.stringify(body),
    });
    const health = await fetch(`http://127.0.0.1:${address.port}/health`, { headers: { Authorization: "Bearer " + "local-test-secret".repeat(3) } });
    assert.deepEqual(await health.json(), { ready: true, lastObservationAt: 1, watchedRequests: 1 });
    assert.equal((await fetch(`http://127.0.0.1:${address.port}/health`)).status, 403);
    const challenge = async (wallet: ReturnType<typeof identity>) => {
      const result = await call("challenge", { wallet: wallet.publicKey.toBase58(), request: payment.toBase58() });
      assert.equal(result.status, 200);
      const { nonce, message } = await result.json();
      assert.match(message, /https:\/\/kinshield\.example/);
      return { nonce, signature: wallet.sign(message) };
    };
    const signed = await challenge(owner);
    const allowed = await call("read", signed);
    assert.equal(allowed.status, 200);
    assert.equal((await allowed.json()).events.length, 1);
    assert.equal((await call("read", signed)).status, 403);
    assert.equal((await call("read", await challenge(outsider))).status, 403);
    assert.equal((await call("read", await challenge(contact))).status, 200);
    paymentData[96] = 0;
    assert.equal((await call("read", await challenge(contact))).status, 403);
    paymentData[97] = 4;
    assert.equal((await call("read", await challenge(owner))).status, 403);
  } finally {
    await new Promise<void>(resolve => { server.close(() => resolve()); });
  }
});

import { scheduledStatus } from "../scripts/monitor-db.ts";
test("scheduled health separates missed intervals, no scan and failed scans", () => {
  assert.equal(scheduledStatus(0, false, 2000), "unavailable");
  assert.equal(scheduledStatus(1999, true, 2000), "unavailable");
  assert.equal(scheduledStatus(1999, false, 2000), "healthy");
  assert.equal(scheduledStatus(100, false, 2000), "degraded");
});
