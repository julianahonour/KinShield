import postgres from "postgres";
import type { ObservationStore } from "./monitor-access.ts";

let pool: ReturnType<typeof postgres> | undefined;
export function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw Error("No observation database");
  const connection = new URL(url);
  connection.searchParams.delete("channel_binding");
  connection.searchParams.delete("sslmode");
  return pool ??= postgres(connection.href, { prepare: false, max: 2, idle_timeout: 5, connect_timeout: 6,
    ssl: "verify-full", onnotice: () => {} });
}

export async function migrate() {
  const sql = db();
  await sql`CREATE TABLE IF NOT EXISTS kinshield_monitor (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    checked bigint NOT NULL DEFAULT 0, observed bigint, failed bigint,
    journal jsonb NOT NULL DEFAULT '{"current":{},"events":[]}'
  )`;
  await sql`INSERT INTO kinshield_monitor(singleton) VALUES(true) ON CONFLICT DO NOTHING`;
  await sql`CREATE TABLE IF NOT EXISTS kinshield_nonce (
    nonce text PRIMARY KEY, message text NOT NULL, expires bigint NOT NULL
  )`;
  await sql`DELETE FROM kinshield_nonce WHERE expires <= extract(epoch from now())`;
}

export async function loadJournal(): Promise<ObservationStore> {
  const [row] = await db()`SELECT journal FROM kinshield_monitor WHERE singleton`;
  return typeof row.journal === "string" ? JSON.parse(row.journal) : row.journal;
}

export async function saveJournal(state: ObservationStore, checked: number, observed: boolean) {
  const rows = await db()`UPDATE kinshield_monitor SET journal=${JSON.stringify(state)}::text::jsonb,
    checked=${checked}, observed=CASE WHEN ${observed} THEN ${checked} ELSE observed END,
    failed=NULL WHERE singleton AND checked<=${checked} RETURNING checked`;
  if (!rows.length) throw Error("Newer observation exists");
}

export function scheduledStatus(checked: number, failed: boolean, now: number): "healthy" | "degraded" | "unavailable" {
  if (!checked || failed) return "unavailable";
  return now - checked > 1800 ? "degraded" : "healthy";
}

export async function monitorHealth() {
  const [row] = await db()`SELECT checked, observed, failed FROM kinshield_monitor WHERE singleton`;
  const lastRunAt = Number(row.checked);
  const status = scheduledStatus(lastRunAt, !!row.failed, Date.now()/1000);
  return { status, lastRunAt: lastRunAt || null, lastObservationAt: Number(row.observed) || null,
    detail: status === "healthy" ? "Scheduled checks are current. Runs may be delayed."
      : status === "degraded" ? "Scheduled checks are stale." : "Scheduled check failed or has not completed." } as const;
}

import { PublicKey, type Connection } from "@solana/web3.js";
import { randomBytes } from "node:crypto";
import { accessMessage, validProof, mayReadObservation } from "./monitor-access.ts";
import { readPayment, readVault } from "../src/lib/chain.ts";

export async function scheduledRead(input: Record<string,string>, origin: string, program: PublicKey, rpc: Connection) {
  const now = Math.floor(Date.now()/1000);
  const sql = db();
  if (input.action === "challenge") {
    const wallet = new PublicKey(input.wallet);
    if (!PublicKey.isOnCurve(wallet.toBytes())) return null;
    const nonce = randomBytes(24).toString("hex");
    const expires = now + 90;
    const message = accessMessage(origin, program, new PublicKey(input.request), wallet, nonce, expires);
    const rows = await sql`INSERT INTO kinshield_nonce(nonce,message,expires)
      SELECT ${nonce},${message},${expires} WHERE (SELECT count(*) FROM kinshield_nonce WHERE expires>${now})<128 RETURNING nonce`;
    if (!rows.length) throw Error("Busy");
    return { nonce, message };
  }
  const [row] = await sql`DELETE FROM kinshield_nonce WHERE nonce=${input.nonce} AND expires>${now} RETURNING message, expires`;
  if (!row) return null;
  const parts = row.message.split("\n");
  const wallet = new PublicKey(parts[5]);
  const request = new PublicKey(parts[4]);
  if (row.message !== accessMessage(origin, program, request, wallet, input.nonce, Number(row.expires))
    || !validProof(wallet, row.message, input.signature)) return null;
  const initial = await rpc.getAccountInfo(request, "finalized");
  if (!initial) return null;
  const address = readPayment(initial, program, request).vault;
  const [info, vault] = await rpc.getMultipleAccountsInfo([request, address], "finalized");
  if (!info || !vault) return null;
  const payment = readPayment(info, program, request);
  if (!payment.vault.equals(address) || !mayReadObservation(wallet, payment, readVault(vault, program, address), Math.floor(Date.now()/1000))) return null;
  const id = request.toBase58();
  const [result] = await sql`SELECT journal->'current'->${id}::text AS observation,
    (SELECT coalesce(jsonb_agg(item.event), '[]'::jsonb) FROM (SELECT event FROM jsonb_array_elements(journal->'events') AS event
      WHERE event->>'request'=${id} ORDER BY (event->>'checkedAt')::bigint DESC LIMIT 15) AS item) AS events
    FROM kinshield_monitor WHERE singleton`;
  return { current: result.observation, events: result.events.reverse(), monitoring: await monitorHealth() };
}
