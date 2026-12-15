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
  return row.journal;
}

export async function saveJournal(state: ObservationStore, checked: number, observed: boolean) {
  const rows = await db()`UPDATE kinshield_monitor SET journal=${JSON.stringify(state)}::jsonb,
    checked=${checked}, observed=CASE WHEN ${observed} THEN ${checked} ELSE observed END,
    failed=NULL WHERE singleton AND checked<=${checked} RETURNING checked`;
  if (!rows.length) throw Error("Newer observation exists");
}

export function scheduledStatus(checked: number, failed: boolean, now: number) {
  if (!checked || failed) return "unavailable";
  return now - checked > 1800 ? "degraded" : "healthy";
}

export async function monitorHealth() {
  const [row] = await db()`SELECT checked, observed, failed FROM kinshield_monitor WHERE singleton`;
  const lastRunAt = Number(row.checked);
  const status = scheduledStatus(lastRunAt, !!row.failed, Date.now()/1000);
  return { status, lastRunAt: lastRunAt || null, lastObservationAt: Number(row.observed) || null,
    detail: status === "healthy" ? "Scheduled checks are current. Runs may be delayed."
      : status === "degraded" ? "Scheduled checks are stale." : "Scheduled check failed or has not completed." };
}
