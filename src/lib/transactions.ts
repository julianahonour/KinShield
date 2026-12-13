import { Buffer } from "buffer";
import bs58 from "bs58";
import {
  Connection, PublicKey, Transaction, VersionedTransaction, type TransactionInstruction,
} from "@solana/web3.js";
import type { SolanaSignTransactionFeature } from "@solana/wallet-standard-features";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { errorCode, programErrors } from "./chain.ts";

export const network = process.env.NEXT_PUBLIC_KINSHIELD_NETWORK === "local" ? "local" : "devnet";
const rawProgram = process.env.NEXT_PUBLIC_KINSHIELD_PROGRAM_ID;
const devnetGenesis = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
export const walletChain = network === "local" ? "solana:localnet" : "solana:devnet";
export const programId = parseProgram(rawProgram);

function parseProgram(raw: string | undefined) {
  try { return raw ? new PublicKey(raw) : null; } catch { return null; }
}

export const rpc = new Connection(
  network === "local" ? "http://127.0.0.1:8899" : "https://api.devnet.solana.com",
  {
    commitment: "confirmed",
    disableRetryOnRateLimit: true,
    fetch: async (input, init) => {
      for (let attempt = 0; ; attempt++) {
        try {
          const endpoint = network === "devnet" && typeof window !== "undefined" && attempt === 1 ? "/api/chain" : input;
          const response = await fetch(endpoint, { ...init, signal: AbortSignal.timeout(9_000) });
          if (attempt >= 2 || (response.status !== 429 && response.status < 500)) return response;
          await response.body?.cancel();
        } catch (failure) {
          if (attempt >= 2) throw failure;
        }
        await new Promise(resolve => setTimeout(resolve, (attempt + 1) * 700));
      }
    },
  },
);

export function transactionLink(signature: string) {
  return network === "devnet" ? `https://explorer.solana.com/tx/${signature}?cluster=devnet` : null;
}

export async function verifyNetwork(program: PublicKey) {
  const [genesis, info] = await Promise.all([rpc.getGenesisHash(), rpc.getAccountInfo(program)]);
  if ((network === "devnet" && genesis !== devnetGenesis) || (network === "local" && genesis === devnetGenesis)) {
    throw new Error("The RPC network does not match the KinShield workspace.");
  }
  if (!info?.executable) throw new Error("The protected-account program is unavailable on this network.");
}

export function displayError(error: unknown) {
  const custom = errorCode(error);
  if (custom !== undefined && programErrors[custom]) return programErrors[custom];
  if (error instanceof Error) {
    const code = error.message.match(/custom program error: 0x([\da-f]+)/i);
    if (code && programErrors[parseInt(code[1], 16)]) return programErrors[parseInt(code[1], 16)];
    if (/failed to fetch|timed out|timeout|429|fetch failed|network request|403/i.test(error.message)) {
      return "Solana RPC is temporarily unavailable. Check activity before trying a transaction again.";
    }
    if (/reject|declin|denied/i.test(error.message)) return "The wallet did not sign this transaction.";
    return error.message;
  }
  return "The transaction did not pass Solana simulation. Check the account details and try again.";
}

export type Simulation = {
  tx: VersionedTransaction;
  fee: bigint;
  blockHeight: number;
  after: Array<{ address: string; lamports: bigint | null }>;
};

export async function simulate(
  actor: PublicKey, ix: TransactionInstruction | TransactionInstruction[], observe: PublicKey[] = [],
): Promise<Simulation> {
  const { blockhash, lastValidBlockHeight } = await rpc.getLatestBlockhash();
  const message = new Transaction({ feePayer: actor, blockhash, lastValidBlockHeight })
    .add(...(Array.isArray(ix) ? ix : [ix])).compileMessage();
  const tx = new VersionedTransaction(message);
  const [feeResult, result] = await Promise.all([
    rpc.getFeeForMessage(message),
    rpc.simulateTransaction(tx, {
      sigVerify: false, commitment: "confirmed",
      accounts: observe.length ? { encoding: "base64", addresses: observe.map(key => key.toBase58()) } : undefined,
    }),
  ]);
  if (result.value.err) throw new Error(displayError(result.value.err));
  if (feeResult.value === null) throw new Error("The network fee is unavailable. Prepare the transaction again.");
  return {
    tx, fee: BigInt(feeResult.value), blockHeight: lastValidBlockHeight,
    after: observe.map((key, index) => {
      const amount = result.value.accounts?.[index]?.lamports;
      return { address: key.toBase58(), lamports: Number.isSafeInteger(amount) ? BigInt(amount!) : null };
    }),
  };
}

export async function signAndSend(
  wallet: Wallet, account: WalletAccount, prepared: Simulation,
  onSubmitted: (signature: string) => void,
) {
  const features = wallet.features as Partial<SolanaSignTransactionFeature>;
  const signing = features["solana:signTransaction"];
  if (!signing?.supportedTransactionVersions.includes("legacy") || !account.chains.includes(walletChain)) {
    throw new Error("Switch to a wallet account that supports signing on this test network.");
  }
  const [output] = await signing.signTransaction({
    account, chain: walletChain, transaction: prepared.tx.serialize(),
  });
  if (!output) throw new Error("The wallet did not return a signed transaction.");
  const signed = VersionedTransaction.deserialize(output.signedTransaction);
  const expected = Buffer.from(prepared.tx.message.serialize());
  if (!Buffer.from(signed.message.serialize()).equals(expected)) {
    throw new Error("The wallet changed the reviewed transaction. Please prepare it again.");
  }
  if (!signed.signatures[0]?.some(Boolean)) throw new Error("The wallet did not sign this transaction.");
  const signature = bs58.encode(signed.signatures[0]);

  // Record the known signature before the network request, which can time out after delivery.
  onSubmitted(signature);
  try {
    const submitted = await rpc.sendRawTransaction(output.signedTransaction, { preflightCommitment: "confirmed", maxRetries: 3 });
    if (submitted !== signature) throw new Error("The RPC returned an unexpected signature. Check activity.");
  } catch (failure) {
    // An interrupted response can follow delivery. Look up the exact signed bytes' signature.
    if (!(failure instanceof Error) || !/failed to fetch|timeout|429|fetch failed|network request|\b50[0234]\b/i.test(failure.message)) throw failure;
  }
  for (let attempt = 0; attempt < 22; attempt++) {
    const status = await rpc.getSignatureStatus(signature).catch(() => null);
    if (status?.value?.err) throw new Error(displayError(status.value.err));
    if (status?.value?.confirmationStatus === "confirmed" || status?.value?.confirmationStatus === "finalized") {
      return signature;
    }
    // A processed record may still confirm after the transaction's blockhash has aged out.
    const height = status && !status.value && attempt % 3 === 0 ? await rpc.getBlockHeight().catch(() => null) : null;
    if (height !== null && height > prepared.blockHeight) {
      throw new Error("The transaction expired before confirmation. Check activity before preparing another.");
    }
    await new Promise(resolve => setTimeout(resolve, 1200));
  }
  throw new Error("Confirmation is taking longer than expected. Check the transaction signature before trying again.");
}
