import { network } from "../../../lib/transactions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const endpoint = "https://api.devnet.solana.com";
const methods = new Set([
  "getGenesisHash", "getAccountInfo", "getBlockHeight", "getBlockTime", "getFeeForMessage",
  "getLatestBlockhash", "getMinimumBalanceForRentExemption", "getMultipleAccounts",
  "getSignaturesForAddress", "getSignatureStatuses", "getSlot", "getTransaction",
  "simulateTransaction", "sendTransaction",
]);
const headers = { "Cache-Control": "no-store" };
const MAX_BODY = 16_384;
const MAX_RESPONSE = 512_000;
let pending = 0;
let minute = 0;
let calls = 0;

type RpcRequest = { id: string | number; jsonrpc: string; method: string; params?: unknown[] };

function permitted(value: unknown): value is RpcRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const request = value as RpcRequest;
  if (request.jsonrpc !== "2.0" || !["string", "number"].includes(typeof request.id) ||
      !methods.has(request.method) || (request.params !== undefined && !Array.isArray(request.params))) return false;
  if (request.method === "getSignaturesForAddress") {
    const limit = (request.params?.[1] as { limit?: number } | undefined)?.limit;
    return typeof limit === "number" && Number.isInteger(limit) && limit >= 1 && limit <= 20;
  }
  if (request.method === "getMultipleAccounts") {
    const addresses = request.params?.[0];
    return Array.isArray(addresses) && addresses.length <= 20;
  }
  return true;
}

export async function POST(request: Request) {
  const reply = (status: number) => Response.json({ error: "Devnet RPC request unavailable." }, { status, headers });
  if (network !== "devnet") return reply(404);
  if (request.headers.get("origin") && request.headers.get("origin") !== new URL(request.url).origin) return reply(403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply(400);
  if (Number(request.headers.get("content-length")) > MAX_BODY) return reply(413);
  const window = Math.floor(Date.now() / 60_000);
  if (window !== minute) { minute = window; calls = 0; }
  if (pending >= 10 || calls >= 160) return reply(429);
  pending++;
  calls++;
  try {
    const reader = request.body?.getReader();
    if (!reader) return reply(400);
    const decoder = new TextDecoder();
    let body = "";
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BODY) { await reader.cancel(); return reply(413); }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
    let input: unknown;
    try { input = JSON.parse(body); } catch { return reply(400); }
    if (Array.isArray(input)) {
      if (!input.length || input.length > 10 || !input.every(item => permitted(item) && item.method === "getTransaction")) return reply(400);
    } else if (!permitted(input)) return reply(400);
    const response = await fetch(endpoint, {
      method: "POST", body: JSON.stringify(input), cache: "no-store", redirect: "error",
      headers: { "Content-Type": "application/json" }, signal: AbortSignal.timeout(7500),
    });
    if (!response.ok) return reply(response.status === 429 ? 429 : 503);
    if (!response.body || Number(response.headers.get("content-length")) > MAX_RESPONSE) return reply(503);
    let responseSize = 0;
    const bounded = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, output) {
        responseSize += chunk.length;
        if (responseSize > MAX_RESPONSE) output.error(new Error("Devnet RPC response exceeded the size limit."));
        else output.enqueue(chunk);
      },
    }));
    return new Response(bounded, { status: 200, headers: { ...headers, "Content-Type": "application/json" } });
  } catch {
    return reply(503);
  } finally {
    pending--;
  }
}
