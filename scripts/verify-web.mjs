import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const target = process.env.KINSHIELD_WEB_URL ?? "http://127.0.0.1:3100";
const key = process.env.COINGECKO_PRO_API_KEY?.trim();
assert(key, "Load the server credential through the process environment to check isolation.");
const optionalSecrets = [process.env.COINGECKO_DEMO_API_KEY, process.env.VERCEL_OIDC_TOKEN, process.env.KINSHIELD_ASSESSMENT_SIGNER];
const secrets = [key, ...optionalSecrets].filter(value => typeof value === "string" && value.length > 8);

function checkSecret(body, surface) {
  for (const secret of secrets) {
    assert(!body.includes(secret), `Configured credential found in ${surface}.`);
  }
}

function checkLocalTree(dir) {
  let count = 0;
  for (const file of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, file.name);
    if (file.isDirectory()) count += checkLocalTree(path);
    else if (/\.(js|css|map|json|html)$/.test(file.name)) {
      checkSecret(readFileSync(path, "utf8"), path);
      count++;
    }
  }
  return count;
}

const tracked = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
assert(!tracked.some(path => /(^|\/)\.env(?!\.example$)|([._-]keypair)\.json$/.test(path)), "Private environment or signing file is tracked.");
let staticFiles = 0;
if (process.env.KINSHIELD_CHECK_BUNDLE === "1") staticFiles = checkLocalTree(".next/static");

const checks = [];
const plans = [
  ["/", 200],
  ["/app", 200],
  ["/review", 200],
  ["/assets", 200],
  ["/evidence", 200],
  ["/security", 200],
  ["/api/health", 200],
  ["/api/protection", 200],
  ["/api/market", 200],
  ["/api/market?view=history", 200],
  ["/api/market?view=discovery", 200],
  ["/api/market?mint=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", 200],
  ["/api/market?mint=hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux", 200],
  ["/api/market?view=history&mint=hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux", 200],
  ["/api/market?view=evidence&mint=hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux", 200],
  ["/api/market?mint=USDC", 400],
];

const scripts = new Set();
for (const [path, status] of plans) {
  const response = await fetch(target + path, { redirect: "error", signal: AbortSignal.timeout(35_000) });
  assert.equal(response.status, status, path);
  const body = await response.text();
  checkSecret(body, path);
  const row = { path, status };
  if (!path.startsWith("/api/")) {
    assert.match(response.headers.get("content-security-policy") ?? "", /script-src[^;]+'nonce-[^']+'/);
    for (const match of body.matchAll(/src="(\/_next\/static[^"]+\.js[^"]*)"/g)) scripts.add(match[1].replaceAll("&amp;", "&"));
  } else if (status === 200) {
    const json = JSON.parse(body);
    if (path === "/api/health") {
      assert.equal(json.marketMode, "pro");
      row.network = json.network;
      row.programConfigured = json.programConfigured;
      assert(row.programConfigured);
    } else if (path === "/api/protection") {
      assert.deepEqual(Object.keys(json).sort(), ["network", "verifier"]);
      if (process.env.KINSHIELD_ASSESSMENT_SIGNER) assert.match(json.verifier, /^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
      row.verifierConfigured = Boolean(json.verifier);
    } else if (path === "/api/market") {
      assert(json.price && json.updatedAt, "SOL quote was unavailable");
      assert.equal(json.source, "CoinGecko");
      row.availability = json.availability;
      row.pricedAt = json.updatedAt;
    } else if (path.includes("view=history")) {
      assert(json.points.length > 0, "History returned no points");
      row.points = json.points.length;
    } else if (path.includes("view=discovery")) {
      assert(json.pools.length > 0, "Discovery returned no pools");
      row.pools = json.pools.length;
    } else if (path.includes("view=evidence")) {
      assert(json.holders.length && json.holderHistory.length && json.trades.length, "Advanced asset evidence is unavailable.");
      row.holders = json.holders.length;
      row.holderPoints = json.holderHistory.length;
      row.trades = json.trades.length;
    } else {
      assert.equal(json.quote.source, "CoinGecko");
      assert.equal(json.mint.status, "confirmed");
      assert(json.quote.price && json.reserve && json.pools.length, "Mint quotation or liquidity evidence unavailable");
      row.asset = json.symbol;
      row.pools = json.pools.length;
    }
  }
  checks.push(row);
}

for (const path of scripts) {
  const response = await fetch(target + path, { redirect: "error", signal: AbortSignal.timeout(15_000) });
  assert(response.ok, "A runtime script could not be fetched");
  checkSecret(await response.text(), path);
}
const report = { target, recordedAt: new Date().toISOString(), clientScriptsChecked: scripts.size, localStaticFilesChecked: staticFiles, checks };
if (process.env.KINSHIELD_EVIDENCE) writeFileSync(process.env.KINSHIELD_EVIDENCE, JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report));
