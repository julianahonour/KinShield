import { setTimeout as wait } from "node:timers/promises";
import { Connection } from "@solana/web3.js";

export function proofConnection(url: string) {
  return new Connection(url, {
    commitment: "confirmed",
    disableRetryOnRateLimit: true,
    fetch: async (input, init) => {
      // RPC retries reuse the same serialized transaction after signing.
      for (let attempt = 0; ; attempt++) {
        try {
          const response = await fetch(input, { ...init, signal: AbortSignal.timeout(12_000) });
          if (attempt >= 3 || (response.status !== 429 && response.status < 500)) return response;
          await response.body?.cancel();
        } catch (error) {
          if (attempt >= 3) throw error;
        }
        await wait(1250 * (attempt + 1));
      }
    },
  });
}
