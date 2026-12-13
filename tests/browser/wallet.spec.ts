import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction, VersionedTransaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { navigate } from "./network";
import { paymentAddress, vaultAddress } from "../../src/lib/chain.ts";

const localProgram = new PublicKey("6xorMR7yNcc7atYUgyaMoGiWdXiEB8AThbsX4Asv76ZQ");

async function configureWallet(page: Page, wallet: Keypair, chain: string) {
  await page.exposeFunction("signKinShieldTestTransaction", (bytes: number[]) => {
    const txn = VersionedTransaction.deserialize(Uint8Array.from(bytes));
    txn.sign([wallet]);
    return Array.from(txn.serialize());
  });
  await page.addInitScript(({ address, publicKey, chain }) => {
    const account = {
      address, publicKey: Uint8Array.from(publicKey), chains: [chain], features: ["solana:signTransaction"],
    };
    const wallet = {
      name: "Local test wallet", version: "1.0.0", icon: "",
      chains: account.chains, accounts: [account],
      features: {
        "standard:connect": { version: "1.0.0", connect: async () => ({ accounts: [account] }) },
        "standard:disconnect": { version: "1.0.0", disconnect: async () => {} },
        "solana:signTransaction": {
          version: "1.0.0", supportedTransactionVersions: ["legacy"],
          signTransaction: async (payload: { transaction: Uint8Array }) => {
            const host = window as unknown as { signKinShieldTestTransaction: (bytes: number[]) => Promise<number[]> };
            return [{ signedTransaction: Uint8Array.from(await host.signKinShieldTestTransaction(Array.from(payload.transaction))) }];
          },
        },
      },
    };
    window.addEventListener("wallet-standard:app-ready", event => {
      const detail = (event as CustomEvent<{ register: (item: typeof wallet) => void }>).detail;
      detail.register(wallet);
    });
  }, { address: wallet.publicKey.toBase58(), publicKey: Array.from(wallet.publicKey.toBytes()), chain });
}

async function authorize(page: Page, title: string) {
  const prompt = page.getByRole("dialog", { name: title });
  await expect(prompt).toBeVisible({ timeout: 20_000 });
  await expect(prompt.getByText(/estimated network fee/i)).toBeVisible();
  await prompt.getByRole("button", { name: "Authorize in wallet" }).click();
  await expect(page.getByText("Transaction confirmed on Solana.")).toBeVisible({ timeout: 25_000 });
}

test("separate owner and contact wallets authorize exact payments", async ({ browser }, testInfo) => {
  test.skip(process.env.KINSHIELD_BROWSER_WALLETS !== "1", "Set KINSHIELD_BROWSER_WALLETS=1 against a configured test deployment.");
  test.setTimeout(300_000);
  const devnet = process.env.KINSHIELD_BROWSER_NETWORK === "devnet";
  const program = devnet ? new PublicKey(process.env.KINSHIELD_BROWSER_PROGRAM_ID!) : localProgram;
  const chain = devnet ? "solana:devnet" : "solana:localnet";
  const connection = new Connection(devnet ? "https://api.devnet.solana.com" : "http://127.0.0.1:8899", "confirmed");
  const owner = Keypair.generate();
  const contact = Keypair.generate();
  const unassigned = Keypair.generate();
  const known = Keypair.generate().publicKey;
  const other = Keypair.generate().publicKey;
  const vault = vaultAddress(program, owner.publicKey);
  const fundedRecipient = devnet ? 2_000_000 : 200_000_000;
  if (devnet) {
    expect(await connection.getGenesisHash()).toBe("EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG");
    const devnetPayer = process.env.KINSHIELD_DEVNET_TEST_PAYER;
    if (!devnetPayer) throw new Error("A dedicated funded test-signer path is required.");
    const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(devnetPayer, "utf8"))));
    const funding = new Transaction().add(...[owner.publicKey, contact.publicKey, known, other].map((key, index) =>
      SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: key, lamports: [100_000_000, 4_000_000, fundedRecipient, fundedRecipient][index] }),
    ));
    await sendAndConfirmTransaction(connection, funding, [payer], { commitment: "confirmed" });
  } else {
    for (const key of [owner.publicKey, contact.publicKey, known, other]) {
      const block = await connection.getLatestBlockhash();
      const signature = await connection.requestAirdrop(key, fundedRecipient);
      await connection.confirmTransaction({ signature, ...block }, "confirmed");
    }
  }

  const recordVideo = process.env.KINSHIELD_CAPTURE_DIR
    ? { dir: process.env.KINSHIELD_CAPTURE_DIR, size: { width: 1440, height: 900 } } : undefined;
  const ownerCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo });
  const contactCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, recordVideo });
  const outsideCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const p = await ownerCtx.newPage();
    const q = await contactCtx.newPage();
    const outside = await outsideCtx.newPage();
    const base = testInfo.project.use.baseURL;
    await Promise.all([configureWallet(p, owner, chain), configureWallet(q, contact, chain), configureWallet(outside, unassigned, chain)]);
    await navigate(p, base + "/app");
    await p.getByRole("button", { name: "Connect Local test wallet" }).click();
    await p.getByLabel("Trusted contact wallet address").fill(contact.publicKey.toBase58());
    await p.getByLabel("Known recipient wallet address").fill(known.toBase58());
    await p.getByLabel("Routine payment limit (SOL)").fill("0.02");
    await p.getByLabel("Daily routine allowance (SOL)").fill("0.04");
    await p.getByLabel("Waiting period for reviewed payments").selectOption("120");
    await p.getByRole("checkbox").check();
    await p.getByRole("button", { name: "Review account setup" }).click();
    await authorize(p, "Review protected account setup");
    await p.getByLabel("Amount to add (SOL)").fill("0.08");
    await p.getByRole("button", { name: "Review deposit" }).click();
    await authorize(p, "Review funding transfer");
    await expect(p.getByRole("heading", { name: "0.08 SOL" })).toBeVisible();
    const invite = base + "/review#vault=" + vault.toBase58() + "&version=1";
    await navigate(outside, invite);
    await outside.getByRole("button", { name: "Connect Local test wallet" }).click();
    await expect(outside.getByRole("alert").filter({ hasText: "does not have review access" })).toBeVisible();
    await navigate(q, invite);
    await q.getByRole("button", { name: "Connect Local test wallet" }).click();
    await q.getByRole("button", { name: "Review acceptance" }).click();
    await authorize(q, "Accept the trusted contact role");
    await p.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(p.getByText("Trusted contact active")).toBeVisible();

    await p.getByLabel("Recipient wallet address", { exact: true }).fill(known.toBase58());
    await p.getByLabel("Private recipient label (optional)").fill("A familiar recipient");
    await p.getByLabel("Amount (SOL)", { exact: true }).fill("0.01");
    await expect(p.getByText("Within your routine policy", { exact: true })).toBeVisible();
    await p.getByRole("button", { name: "Review payment request" }).click();
    await authorize(p, "Review payment request");
    await p.getByRole("button", { name: "Review settlement" }).click();
    await authorize(p, "Confirm protected settlement");
    expect(await connection.getBalance(known)).toBe(fundedRecipient + 10_000_000);
    await expect(p.getByText("A familiar recipient", { exact: true })).toBeVisible();
    await expect(p.getByText("Payment settled", { exact: true })).toBeVisible();

    await p.getByLabel("Recipient wallet address", { exact: true }).fill(other.toBase58());
    await p.getByLabel("Private recipient label (optional)").clear();
    await p.getByLabel("Amount (SOL)", { exact: true }).fill("0.03");
    await p.getByRole("button", { name: "Review payment request" }).click();
    await authorize(p, "Review payment request");
    await expect(p.getByText("Awaiting review", { exact: true })).toBeVisible();
    await expect(p.getByRole("button", { name: "Review settlement" })).toHaveCount(0);
    await p.getByRole("button", { name: "Check settlement conditions" }).click();
    await expect(p.getByText(/Your trusted contact must approve this payment first/)).toBeVisible();
    const request = paymentAddress(program, vault, 1n);
    await q.getByLabel("Request address").fill(request.toBase58());
    await q.getByRole("button", { name: "Open request" }).click();
    await expect(q.getByRole("heading", { name: "0.03 SOL" })).toBeVisible();
    await expect(q.getByText(other.toBase58())).toBeVisible();
    await q.getByRole("button", { name: "Approve this payment" }).click();
    await authorize(q, "Approve this payment");
    await p.getByRole("button", { name: "Refresh" }).click();
    await expect(p.getByText("Cooling off", { exact: true })).toBeVisible();
    await p.getByRole("button", { name: "Check settlement conditions" }).click();
    await expect(p.getByText(/The waiting period is still active/)).toBeVisible();
    await expect.poll(async () => {
      const record = await connection.getAccountInfo(request);
      const slot = await connection.getSlot();
      const current = await connection.getBlockTime(slot);
      const executeAfter = record?.data.readBigInt64LE(106);
      return executeAfter !== undefined && current !== null && BigInt(current) >= executeAfter;
    }, { timeout: 130_000, intervals: [2000, 5000] }).toBe(true);
    await p.getByRole("button", { name: "Refresh" }).click();
    await p.getByRole("button", { name: "Review settlement" }).click();
    await authorize(p, "Confirm protected settlement");
    await expect(p.getByRole("heading", { name: "0.04 SOL" })).toBeVisible();
    expect(await connection.getBalance(other)).toBe(fundedRecipient + 30_000_000);

    await p.getByRole("button", { name: "Review payment request" }).click();
    await authorize(p, "Review payment request");
    await p.getByRole("button", { name: "Cancel request", exact: true }).click();
    await authorize(p, "Cancel the payment request");
    await expect(p.getByText("Cancelled", { exact: true })).toBeVisible();

    await p.getByRole("button", { name: "Review payment request" }).click();
    await authorize(p, "Review payment request");
    const decline = paymentAddress(program, vault, 3n);
    await q.getByLabel("Request address").fill(decline.toBase58());
    await q.getByRole("button", { name: "Open request" }).click();
    await q.getByRole("button", { name: "Decline this payment" }).click();
    await authorize(q, "Decline this payment");
    await p.getByRole("button", { name: "Refresh" }).click();
    await expect(p.getByText("Declined", { exact: true })).toBeVisible();
    await p.getByRole("button", { name: "Disconnect" }).click();
    await expect(p.getByRole("heading", { name: "Connect a test wallet" })).toBeVisible();

    if (process.env.KINSHIELD_CAPTURE_DIR) {
      await p.screenshot({ path: process.env.KINSHIELD_CAPTURE_DIR + "/owner.png" });
      await q.screenshot({ path: process.env.KINSHIELD_CAPTURE_DIR + "/contact.png" });
    }
  } finally {
    await Promise.all([ownerCtx.close(), contactCtx.close(), outsideCtx.close()]);
  }
});

test("USD protection escalates a familiar payment and settles after separate review", async ({ browser }, testInfo) => {
  test.skip(process.env.KINSHIELD_BROWSER_ADAPTIVE !== "1", "Needs a configured CoinGecko verifier and a test validator.");
  test.setTimeout(350_000);
  const devnet = process.env.KINSHIELD_BROWSER_NETWORK === "devnet";
  const lean = devnet && process.env.KINSHIELD_BROWSER_LEAN === "1";
  const program = devnet ? new PublicKey(process.env.KINSHIELD_BROWSER_PROGRAM_ID!) : localProgram;
  const chain = devnet ? "solana:devnet" : "solana:localnet";
  const connection = new Connection(devnet ? "https://api.devnet.solana.com" : "http://127.0.0.1:8899", "confirmed");
  const [owner, contact, known] = Array.from({ length: 3 }, () => Keypair.generate());
  const recovery = process.env.KINSHIELD_BROWSER_RECOVERY_DIR;
  if (lean) {
    if (!recovery) throw Error("Provide a private ignored directory for the lean test identities.");
    mkdirSync(recovery, { recursive: true, mode: 0o700 });
    for (const [name, signer] of [["owner", owner], ["contact", contact], ["recipient", known]] as const) {
      writeFileSync(join(recovery, name + ".json"), JSON.stringify(Array.from(signer.secretKey)), { mode: 0o600, flag: "wx" });
    }
  }
  const vault = vaultAddress(program, owner.publicKey);
  const fundedRecipient = lean ? 800_000 : 2_000_000;
  const paymentLamports = lean ? 2_000_000 : 10_000_000;
  const depositLamports = lean ? 4_000_000 : 20_000_000;
  const cooldown = lean ? "120" : "0";
  const accounts = [owner, contact, known];
  const funding = [lean ? 9_000_000 : 34_000_000, lean ? 600_000 : 3_000_000, fundedRecipient];
  let fundingSignature: string | undefined;
  const ownerCtx = await browser.newContext({ storageState: testInfo.project.use.storageState });
  const contactCtx = await browser.newContext({ storageState: testInfo.project.use.storageState });
  try {
    const p = await ownerCtx.newPage();
    const q = await contactCtx.newPage();
    const base = testInfo.project.use.baseURL;
    await Promise.all([configureWallet(p, owner, chain), configureWallet(q, contact, chain)]);
    await navigate(p, base + "/app");
    await expect(p.getByRole("heading", { name: "Connect a test wallet" })).toBeVisible();
    if (devnet) {
      expect(await connection.getGenesisHash()).toBe("EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG");
      const path = process.env.KINSHIELD_DEVNET_TEST_PAYER;
      if (!path) throw Error("A dedicated devnet test payer is required.");
      const payer = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(readFileSync(path, "utf8"))));
      const tx = new Transaction().add(...accounts.map((wallet, index) =>
        SystemProgram.transfer({ fromPubkey: payer.publicKey, toPubkey: wallet.publicKey, lamports: funding[index] })));
      const fundingBalance = await connection.getBalance(payer.publicKey);
      expect(fundingBalance).toBeGreaterThan(funding.reduce((sum, value) => sum + value, 0) + 10_000);
      fundingSignature = await sendAndConfirmTransaction(connection, tx, [payer], { commitment: "confirmed" });
    } else {
      for (const [index, wallet] of accounts.entries()) {
        const block = await connection.getLatestBlockhash();
        const signature = await connection.requestAirdrop(wallet.publicKey, funding[index]);
        await connection.confirmTransaction({ signature, ...block }, "confirmed");
      }
    }

    await p.getByRole("button", { name: "Connect Local test wallet" }).click();
    await p.getByLabel("Trusted contact wallet address").fill(contact.publicKey.toBase58());
    await p.getByLabel("Known recipient wallet address").fill(known.publicKey.toBase58());
    await p.getByLabel("Routine payment limit (SOL)").fill("0.02");
    await p.getByLabel("Daily routine allowance (SOL)").fill("0.04");
    await p.getByLabel("Waiting period for reviewed payments").selectOption(cooldown);
    await p.getByText("Optional USD protection", { exact: true }).click();
    await p.getByLabel("Routine USD limit").fill("0.01");
    await p.getByLabel("Maximum quote age (seconds)").fill("300");
    await expect(p.getByLabel("Assessment verifier address")).not.toHaveAttribute("placeholder", "Enter the service's public key");
    await p.getByRole("checkbox").check();
    await p.getByRole("button", { name: "Review account setup" }).click();
    await authorize(p, "Review protected account setup");

    const nomination = base + "/review#vault=" + vault.toBase58() + "&version=1";
    await navigate(q, nomination);
    await q.getByRole("button", { name: "Connect Local test wallet" }).click();
    await q.getByRole("button", { name: "Review acceptance" }).click();
    await authorize(q, "Accept the trusted contact role");
    await p.getByRole("button", { name: "Refresh" }).click();
    await expect(p.getByText("Trusted contact active")).toBeVisible();
    await p.getByLabel("Amount to add (SOL)").fill(String(depositLamports / 1_000_000_000));
    await p.getByRole("button", { name: "Review deposit" }).click();
    await authorize(p, "Review funding transfer");
    await p.getByLabel("Recipient wallet address", { exact: true }).fill(known.publicKey.toBase58());
    await p.getByLabel("Amount (SOL)", { exact: true }).fill(String(paymentLamports / 1_000_000_000));
    await p.route("**/api/protection", route => route.fulfill({ status: 503, json: { error: "Assessment unavailable" } }));
    await p.getByRole("button", { name: "Review payment request" }).click();
    await expect(p.getByRole("alert").filter({ hasText: "Fresh CoinGecko assessment is unavailable" })).toBeVisible();
    await expect(p.getByText("Payments you request will appear here.")).toBeVisible();
    await p.unroute("**/api/protection");
    await p.getByRole("button", { name: "Review payment request" }).click();
    await expect(p.getByText("This payment exceeds your routine USD limit.")).toBeVisible();
    await authorize(p, "Review payment request");
    await expect(p.getByText("Awaiting review", { exact: true })).toBeVisible();
    await expect(p.getByRole("button", { name: "Review settlement" })).toHaveCount(0);

    const request = paymentAddress(program, vault, 0n);
    await q.getByLabel("Request address").fill(request.toBase58());
    await q.getByRole("button", { name: "Open request" }).click();
    await expect(q.getByText("The original reference value exceeded the owner’s USD limit.")).toBeVisible();
    await q.getByRole("button", { name: "Approve this payment" }).click();
    await authorize(q, "Approve this payment");
    await p.getByRole("button", { name: "Refresh", exact: true }).click();
    await p.getByRole("button", { name: "Refresh market assessment" }).click();
    await authorize(p, "Record market reassessment");
    if (lean) {
      await expect(p.getByText("Cooling off", { exact: true })).toBeVisible();
      await p.getByRole("button", { name: "Check settlement conditions" }).click();
      await expect(p.getByText(/The waiting period is still active/)).toBeVisible();
      await expect.poll(async () => {
        const account = await connection.getAccountInfo(request);
        const current = await connection.getBlockTime(await connection.getSlot());
        return account && current !== null && BigInt(current) >= account.data.readBigInt64LE(106);
      }, { timeout: 155_000, intervals: [3000, 5000] }).toBe(true);
      await p.getByRole("button", { name: "Refresh", exact: true }).click();
    }
    await p.getByRole("button", { name: "Review settlement" }).click();
    await authorize(p, "Confirm protected settlement");
    expect(await connection.getBalance(known.publicKey)).toBe(fundedRecipient + paymentLamports);
    await expect(p.getByRole("heading", { name: `${(depositLamports - paymentLamports) / 1_000_000_000} SOL` })).toBeVisible();
    if (lean) {
      await p.getByRole("button", { name: "Review payment request" }).click();
      await authorize(p, "Review payment request");
      const declinedRequest = paymentAddress(program, vault, 1n);
      await q.getByLabel("Request address").fill(declinedRequest.toBase58());
      await q.getByRole("button", { name: "Open request" }).click();
      await q.getByRole("button", { name: "Decline this payment" }).click();
      await authorize(q, "Decline this payment");
      await p.getByRole("button", { name: "Refresh", exact: true }).click();
      await expect(p.getByText("Declined", { exact: true })).toBeVisible();
      await p.getByRole("button", { name: "Review payment request" }).click();
      await authorize(p, "Review payment request");
      await p.getByRole("button", { name: "Cancel request", exact: true }).click();
      await authorize(p, "Cancel the payment request");
      await expect(p.getByText("Cancelled", { exact: true })).toBeVisible();
      expect(await connection.getBalance(known.publicKey)).toBe(fundedRecipient + paymentLamports);
    }

  } finally {
    if (fundingSignature) {
      const records = await connection.getSignaturesForAddress(vault, { limit: 20 }).catch(() => []);
      await testInfo.attach("public-devnet-receipts", { contentType: "application/json",
        body: JSON.stringify({ fundingSignature, owner: owner.publicKey.toBase58(), contact: contact.publicKey.toBase58(),
          recipient: known.publicKey.toBase58(), vault: vault.toBase58(), records }, null, 2) });
    }
    await Promise.all([ownerCtx.close(), contactCtx.close()]);
  }
});
