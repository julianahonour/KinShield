import { db, migrate, loadJournal, saveJournal } from "./monitor-db.ts";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Connection, PublicKey } from "@solana/web3.js";
import { createObservationServer, type Observation, type ObservationStore } from "./monitor-access.ts";
import bs58 from "bs58";
import { MARKET_PAYMENT_SIZE, readPayment, readVault } from "../src/lib/chain.ts";
import { protectionQuote } from "../src/lib/market.ts";
import { materialChange, usdMicros } from "../src/lib/protection.ts";

const key = process.env.COINGECKO_PRO_API_KEY?.trim();
const program = new PublicKey(process.env.KINSHIELD_MONITOR_PROGRAM ?? "C9nBhqezbcGNpyvuatn81NJGDVnYPYsKW5M5edFFDSzx");
const rpc = new Connection(process.env.KINSHIELD_MONITOR_RPC ?? "https://api.devnet.solana.com", "finalized");
const statePath = resolve(process.env.KINSHIELD_MONITOR_STATE ?? ".local/monitor/pending.json");
const once = process.argv.includes("--once");
const minute = 60_000;
const pollSeconds = Number(process.env.KINSHIELD_MONITOR_INTERVAL_SECONDS ?? 60);
if (!Number.isSafeInteger(pollSeconds) || pollSeconds < 20 || pollSeconds > 300) {
  throw new Error("Set the monitor interval between 20 and 300 seconds.");
}

if (!key) throw new Error("Set COINGECKO_PRO_API_KEY in the private worker environment.");
const scheduled = once && process.argv.includes("--postgres");
let state: ObservationStore = { current: {}, events: [] };
try {
  if (scheduled) {
    await migrate();
    state = await loadJournal();
    console.log("Loaded prior snapshot:", Object.keys(state.current).length, "requests,", state.events.length, "events");
  } else {
    await mkdir(dirname(statePath), { recursive: true, mode: 0o700 });
    state = await readFile(statePath, "utf8").then(JSON.parse).catch(error => {
      if (error.code !== "ENOENT") throw error;
      return state;
    });
  }
  console.log("Checking devnet network identity.");
  if (await rpc.getGenesisHash() !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG") throw Error();
} catch (error) {
  if (scheduled) await recordFailure();
  console.error("Database or devnet initialization failed.", (error as NodeJS.ErrnoException).code?.match(/^[A-Z0-9_]{1,24}$/)?.[0] ?? "");
  process.exit(1);
}

async function recordFailure() {
  try { await db()`UPDATE kinshield_monitor SET failed=extract(epoch from now()) WHERE singleton`; }
  catch { /* An unreachable database will independently fail health checks. */ }
}

type Tick = { price: string; marketAt: number; source: "CoinGecko WebSocket" | "CoinGecko REST" };
let tick: Tick | null = null;
let stopped = false;
let closeStream = () => {};
let streamRetry = 2_000;
let streamTimer: ReturnType<typeof setTimeout> | undefined;
const identifier = JSON.stringify({ channel: "CGSimplePrice" });

function connectStream() {
  const WebSocket = createRequire(import.meta.url)("ws");
  const socket = new WebSocket("wss://stream.coingecko.com/v1", {
    headers: { "x-cg-pro-api-key": key }, handshakeTimeout: 10_000, maxPayload: 32_768,
  });
  let observed = false;
  const watchdog = setInterval(() => {
    if (!tick || Date.now() / 1000 - tick.marketAt > 120) socket.terminate();
  }, 120_000);
  const finish = (rateLimited = false) => {
    if (observed) return;
    observed = true;
    clearInterval(watchdog);
    if (stopped) return;
    if (rateLimited) streamRetry = Math.max(streamRetry, minute);
    streamTimer = setTimeout(connectStream, streamRetry);
    streamRetry = Math.min(streamRetry * 2, 5 * minute);
  };
  closeStream = () => { clearInterval(watchdog); socket.terminate(); };
  socket.on("open", () => socket.send(JSON.stringify({ command: "subscribe", identifier })));
  socket.on("unexpected-response", (_: unknown, response: { statusCode: number; resume: () => void }) => {
    response.resume();
    finish(response.statusCode === 429);
    socket.terminate();
  });
  socket.on("close", () => finish());
  socket.on("error", () => { finish(); socket.terminate(); });
  socket.on("message", (raw: Buffer) => {
    try {
      const body = JSON.parse(raw.toString(), (name: string, value: unknown, context?: { source?: string }) =>
        name === "p" && typeof value === "number" ? context?.source : value);
      if (body.type === "confirm_subscription" && body.identifier === identifier) {
        socket.send(JSON.stringify({ command: "message", identifier,
          data: JSON.stringify({ coin_id: ["solana"], vs_currencies: ["usd"], action: "set_tokens" }) }));
      }
      if (body.identifier && body.identifier !== identifier) return;
      const row = body.message && typeof body.message === "object" ? body.message : body;
      if (row.i !== "solana" || row.c !== "C1" || row.vs !== "usd" || typeof row.p !== "string" || !usdMicros(row.p, true)
        || !Number.isSafeInteger(row.t) || row.t > Date.now() / 1000 + 30 || row.t < Date.now() / 1000 - 120) return;
      if (!tick || row.t >= tick.marketAt) tick = { price: row.p, marketAt: row.t, source: "CoinGecko WebSocket" };
      streamRetry = 2_000;
    } catch { /* Skip unsupported or malformed stream frames. */ }
  });
}

async function reference(): Promise<Tick | null> {
  if (tick && Date.now() / 1000 - tick.marketAt <= 75) return tick;
  try { return { ...await protectionQuote(), source: "CoinGecko REST" }; }
  catch { return null; }
}

async function poll() {
  const now = Math.floor(Date.now() / 1000);
  const pending = (await Promise.all([0, 1].map(status => rpc.getProgramAccounts(program, {
    commitment: "finalized",
    filters: [
      { dataSize: MARKET_PAYMENT_SIZE },
      { memcmp: { offset: 0, bytes: bs58.encode(Buffer.from("KINPAY01")) } },
      { memcmp: { offset: 97, bytes: bs58.encode(Uint8Array.of(status)) } },
    ],
  })))).flat().map(row => readPayment(row.account, program, row.pubkey)).filter(payment => payment.expires > now);
  if (pending.length > 200) throw new Error("Pending index exceeds the supported capacity.");
  const vaultKeys = [...new Map(pending.map(payment => [payment.vault.toBase58(), payment.vault])).values()];
  const vaults = new Map<string, ReturnType<typeof readVault>>();
  for (let offset = 0; offset < vaultKeys.length; offset += 50) {
    const group = vaultKeys.slice(offset, offset + 50);
    const infos = await rpc.getMultipleAccountsInfo(group, "finalized");
    infos.forEach((info, index) => {
      if (info) vaults.set(group[index].toBase58(), readVault(info, program, group[index]));
    });
  }
  const ref = pending.length ? await reference() : null;
  const price = ref ? usdMicros(ref.price, true) : null;
  const current: ObservationStore["current"] = {};
  for (const payment of pending) {
    if (!payment.market) continue;
    const id = payment.account.toBase58();
    const vault = vaults.get(payment.vault.toBase58());
    let status: Observation["status"];
    if (!vault?.market || vault.version !== payment.version) status = "policy-changed";
    else if (!ref || !price || ref.marketAt > now + 30 || now - ref.marketAt > vault.market.maxAge) status = "market-unavailable";
    else status = materialChange(vault.market, payment.market, price, payment.amount) ? "material-change" : "watching";
    const assessmentExpired = payment.market.expires <= now;
    const observation = {
      assessmentExpired, priceUsdMicros: price?.toString() ?? null,
      checkedAt: now, generation: payment.market.generation.toString(), marketAt: ref?.marketAt ?? null,
      source: ref?.source ?? null, status,
    };
    current[id] = observation;
    if (state.current[id]?.status !== status || state.current[id]?.generation !== observation.generation || state.current[id]?.assessmentExpired !== assessmentExpired) {
      state.events.push({ request: id, ...observation });
    }
  }
  state.current = current;
  state.events = state.events.filter(item => item.checkedAt > now - 7 * 86400).slice(-2000);
  if (scheduled) {
    const observed = Object.values(current).some(item => item.status === "watching" || item.status === "material-change");
    await saveJournal(state, now, observed);
    console.log("Finalized pending requests:", pending.length, "source:", ref?.source ?? "none", "events:", state.events.length);
    if (Object.values(current).some(item => item.status === "market-unavailable")) throw Error();
    return;
  }
  const temporary = statePath + ".new";
  await writeFile(temporary, JSON.stringify(state) + "\n", { mode: 0o600 });
  await rename(temporary, statePath);
  console.log(`Checked ${pending.length} pending devnet requests. Market source ${ref?.source ?? "unavailable or unneeded"}.`);
}

const port = process.env.KINSHIELD_MONITOR_HTTP_PORT;
const gateway = !once && port ? createObservationServer({
  origin: process.env.KINSHIELD_MONITOR_APP_ORIGIN ?? "",
  secret: process.env.KINSHIELD_MONITOR_GATEWAY_SECRET ?? "", program, rpc, journal: () => state,
}) : null;
if (gateway && (!/^\d{1,5}$/.test(port!) || Number(port) < 1 || Number(port) > 65535)) throw new Error("Invalid observer port.");
gateway?.listen(Number(port), "127.0.0.1");

const shutdown = new AbortController();
for (const event of ["SIGTERM", "SIGINT"] as const) process.on(event, () => {
  stopped = true;
  shutdown.abort();
  clearTimeout(streamTimer);
  closeStream();
  gateway?.close();
});
if (!once) connectStream();
do {
  try { await poll(); }
  catch {
    console.error("Pending observation could not be completed. The previous durable snapshot remains available.");
    if (scheduled) await recordFailure();
    if (once) process.exitCode = 1;
  }
  if (!once && !stopped) await delay(pollSeconds * 1000, undefined, { signal: shutdown.signal }).catch(() => {});
} while (!once && !stopped);

if (scheduled) await db().end();
