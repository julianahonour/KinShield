import { createPublicKey, randomBytes, timingSafeEqual, verify } from "node:crypto";
import { createServer } from "node:http";
import { PublicKey, type Connection } from "@solana/web3.js";
import { readPayment, readVault, type Payment, type Vault } from "../src/lib/chain.ts";

export type Observation = {
  status: "watching" | "material-change" | "market-unavailable" | "policy-changed";
  checkedAt: number;
  generation: string;
  marketAt: number | null;
  source: string | null;
  assessmentExpired?: boolean;
  priceUsdMicros?: string | null;
};

export type ObservationStore = {
  current: Record<string, Observation>;
  events: Array<Observation & { request: string }>;
};

export function mayReadObservation(wallet: PublicKey, payment: Payment, vault: Vault, now: number) {
  if (!payment.market || !vault.market || payment.version !== vault.version || payment.expires <= now) return false;
  if (payment.status !== "Pending" && payment.status !== "Approved") return false;
  return wallet.equals(vault.owner) || (vault.active && payment.review && wallet.equals(vault.policy.contact));
}

type Challenge = { message: string; wallet: PublicKey; request: PublicKey; expires: number };

export function createObservationServer(options: {
  origin: string; secret: string; program: PublicKey; rpc: Connection; journal: () => ObservationStore;
}) {
  const origin = new URL(options.origin);
  if (origin.protocol !== "https:" || origin.origin !== options.origin || options.secret.length < 32) {
    throw new Error("Provide an HTTPS application origin and a private monitor gateway secret of at least 32 characters.");
  }
  const secret = Buffer.from("Bearer " + options.secret);
  const challenges = new Map<string, Challenge>();
  let inFlight = 0;


  return createServer({ requestTimeout: 8000, headersTimeout: 5000 }, async (req, res) => {
    function reply(status: number, body: unknown) {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(body));
    }
    const denied = () => reply(403, { error: "Observation access could not be authorized." });
    const bearer = Buffer.from(req.headers.authorization ?? "");
    if (bearer.length !== secret.length || !timingSafeEqual(bearer, secret)) return denied();
    if (req.method === "GET" && req.url === "/health") {
      const observations = Object.values(options.journal().current);
      return reply(200, {
        ready: true,
        lastObservationAt: observations.length ? Math.max(...observations.map(item => item.checkedAt)) : null,
        watchedRequests: observations.length,
      });
    }
    if (req.method !== "POST" || !["/challenge", "/read"].includes(req.url ?? "")) return reply(404, {});
    if (inFlight >= 12) return reply(429, {});
    inFlight++;
    try {
      let body = "";
      for await (const part of req) {
        body += part.toString();
        if (body.length > 2048) return reply(413, {});
      }
      const input = JSON.parse(body);
      const now = Math.floor(Date.now() / 1000);
      for (const [nonce, challenge] of challenges) if (challenge.expires <= now) challenges.delete(nonce);

      if (req.url === "/challenge") {
        if (challenges.size >= 128) return reply(429, {});
        const wallet = new PublicKey(input.wallet);
        const request = new PublicKey(input.request);
        if (!PublicKey.isOnCurve(wallet.toBytes())) return denied();
        const nonce = randomBytes(24).toString("hex");
        const expires = now + 90;
        const message = accessMessage(options.origin, options.program, request, wallet, nonce, expires);
        challenges.set(nonce, { message, wallet, request, expires });
        return reply(200, { nonce, message });
      }

      const challenge = challenges.get(input.nonce);
      if (!challenge || !/^[0-9a-f]{128}$/.test(input.signature)) return denied();
      if (!validProof(challenge.wallet, challenge.message, input.signature)) return denied();
      challenges.delete(input.nonce);

      const info = await options.rpc.getAccountInfo(challenge.request, "finalized");
      if (!info) return denied();
      const payment = readPayment(info, options.program, challenge.request);
      const vaultInfo = await options.rpc.getAccountInfo(payment.vault, "finalized");
      if (!vaultInfo || !mayReadObservation(challenge.wallet, payment, readVault(vaultInfo, options.program, payment.vault), now)) return denied();

      const journal = options.journal();
      const request = challenge.request.toBase58();
      return reply(200, {
        current: journal.current[request] ?? null,
        events: journal.events.filter(event => event.request === request).slice(-15),
      });
    } catch {
      return reply(503, { error: "Monitoring observations are temporarily unavailable." });
    } finally {
      inFlight--;
    }
  });
}

export function accessMessage(origin: string, program: PublicKey, request: PublicKey, wallet: PublicKey, nonce: string, expires: number) {
        return [
          "KinShield monitor observation access v1", origin, "Solana devnet",
          program.toBase58(), request.toBase58(), wallet.toBase58(), nonce, String(expires),
          "Read only. This request cannot approve, settle, or withdraw funds.",
        ].join("\n");
}

export function validProof(wallet: PublicKey, message: string, signature: string) {
  const ed25519Prefix = Buffer.from("302a300506032b6570032100", "hex");
      const publicKey = createPublicKey({
        key: Buffer.concat([ed25519Prefix, wallet.toBuffer()]), format: "der", type: "spki",
      });
      return verify(null, Buffer.from(message), publicKey, Buffer.from(signature, "hex"));
}
