import bs58 from "bs58";
import type { ParsedTransactionWithMeta } from "@solana/web3.js";

const actions = [
  "Protected account and initial policy created",
  "Trusted contact accepted",
  "Payment requested",
  "Payment approved",
  "Payment declined",
  "Payment cancelled",
  "Payment settled",
  "Policy change scheduled",
  "Policy change cancelled",
  "Policy changed",
  "Owner return scheduled",
  "Owner return cancelled",
  "Funds returned to owner",
  "Protected account and market policy created",
  "Market policy change scheduled",
  "Market reassessment recorded",
  "Market-aware payment reviewed",
] as const;

export function activityLabel(receipt: ParsedTransactionWithMeta, program: string, vault: string) {
  for (const item of receipt.transaction.message.instructions) {
    if (item.programId.toBase58() === program && "data" in item && item.accounts[1]?.toBase58() === vault) {
      const label = actions[bs58.decode(item.data)[0]];
      return receipt.meta?.err && label ? `Rejected attempt: ${label.toLowerCase()}` : label;
    }
    if ("parsed" in item && item.program === "system" && item.parsed?.type === "transfer" &&
      item.parsed.info?.destination === vault) {
      return receipt.meta?.err ? "Rejected deposit" : "Protected account funded";
    }
  }
  return undefined;
}
