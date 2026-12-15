import { scheduledRead } from "../../../../scripts/monitor-db.ts";
import { network, programId, rpc } from "../../../lib/transactions.ts";
import { isMint } from "../../../lib/market.ts";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  const endpoint = process.env.KINSHIELD_MONITOR_GATEWAY_URL;
  const secret = process.env.KINSHIELD_MONITOR_GATEWAY_SECRET;
  const unavailable = () => Response.json({ error: "Background monitoring is unavailable." }, { status: 503, headers });
  if (!process.env.DATABASE_URL && !endpoint) return unavailable();
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({}, { status: 403, headers });
  try {
    const reader = request.body?.getReader();
    if (!reader) return Response.json({}, { status: 400, headers });
    let size = 0;
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 2048) { await reader.cancel(); return Response.json({}, { status: 413, headers }); }
      chunks.push(value);
    }
    const input = JSON.parse(Buffer.concat(chunks).toString());
    const data = input.action === "challenge" && typeof input.wallet === "string" && typeof input.request === "string" && isMint(input.wallet) && isMint(input.request)
      ? { path: "challenge", body: { wallet: input.wallet, request: input.request } }
      : input.action === "read" && typeof input.nonce === "string" && typeof input.signature === "string"
        && /^[0-9a-f]{48}$/.test(input.nonce) && /^[0-9a-f]{128}$/.test(input.signature)
        ? { path: "read", body: { nonce: input.nonce, signature: input.signature } } : null;
    if (!data) return Response.json({}, { status: 400, headers });
    if (process.env.DATABASE_URL) {
      if (network !== "devnet" || !programId) return unavailable();
      const result = await scheduledRead(input, new URL(request.url).origin, programId, rpc);
      return result ? Response.json(result, { headers }) : Response.json({}, { status: 403, headers });
    }
    if (!endpoint || !secret || !endpoint.startsWith("https://")) return unavailable();
    const result = await fetch(new URL(data.path, endpoint.replace(/\/?$/, "/")), {
      method: "POST", headers: { Authorization: "Bearer " + secret, "Content-Type": "application/json" },
      body: JSON.stringify(data.body), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
    });
    return Response.json(await result.json(), { status: result.status, headers });
  } catch {
    return unavailable();
  }
}
