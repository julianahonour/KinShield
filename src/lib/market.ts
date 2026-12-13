import bs58 from "bs58";
import { normalizeDecimal, stablecoinDeviation } from "./assessment.ts";
import { HNT_MINT, TOKEN_2022, TOKEN_PROGRAM, USDC_MINT, type Asset, type AssetEvidence, type AssetHistory, type Mint, type Quote } from "./market-types.ts";

const PUBLIC_BASE = "https://api.coingecko.com/api/v3";
const PRO_BASE = "https://pro-api.coingecko.com/api/v3";
const TERMINAL_BASE = "https://api.geckoterminal.com/api/v2";
const MINT_RPC = "https://api.mainnet-beta.solana.com";
const CACHE_MS = 90_000;
const STALE_MS = 30 * 60_000;
const MAX_PRICE_AGE_SECONDS = 5 * 60;
const MAX_ENTRIES = 80;
const MAX_CALLS_PER_MINUTE = 22;
const RETRY_DELAY_MS = 200;

type Obj = Record<string, unknown>;
type Snapshot<T> = { value: T; fetchedAt: number };
type CacheEntry = { value: unknown; fetchedAt: number };
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<Snapshot<unknown> | null>>();
const usage = new Map<string, { minute: number; calls: number; blockedUntil: number }>();

export function object(value: unknown): Obj {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Obj : {};
}

function field(value: unknown, max = 100) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
}

export function isMint(input: string) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(input)) return false;
  try { return bs58.decode(input).length === 32; } catch { return false; }
}

function claimBudget(host: string) {
  const now = Date.now();
  const minute = Math.floor(now / 60_000);
  const entry = usage.get(host) ?? { minute, calls: 0, blockedUntil: 0 };
  if (entry.blockedUntil > now) return false;
  if (entry.minute !== minute) {
    entry.minute = minute;
    entry.calls = 0;
  }
  if (entry.calls >= MAX_CALLS_PER_MINUTE) return false;
  entry.calls += 1;
  usage.set(host, entry);
  return true;
}

async function get(url: string, init: RequestInit = {}, fetcher: typeof fetch = fetch, read?: (text: string) => unknown): Promise<unknown> {
  const host = new URL(url).host;
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!claimBudget(host)) throw new Error("Market request budget reached.");
    try {
      const response = await fetcher(url, {
        ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4500),
      });
      if (response.status === 404) return null;
      if (response.status === 429) {
        const entry = usage.get(host);
        if (entry) {
          const raw = response.headers.get("Retry-After");
          const seconds = raw === null ? 60 : Number(raw);
          entry.blockedUntil = Date.now() + (Number.isFinite(seconds)
            ? Math.min(300, Math.max(5, seconds)) * 1000
            : 60_000);
        }
      }
      if (response.ok) return read ? read(await response.text()) : await response.json();
      if (response.status < 500 || attempt === 1) throw new Response(null, { status: response.status });
    } catch (error) {
      if (attempt === 1 || error instanceof Response) throw error;
    }
    await new Promise(resolve => setTimeout(resolve, RETRY_DELAY_MS));
  }
}

async function cached<T>(key: string, load: () => Promise<T>): Promise<Snapshot<T> | null> {
  const now = Date.now();
  const existing = cache.get(key) as Snapshot<T> | undefined;
  if (existing && now - existing.fetchedAt < CACHE_MS) return existing;
  const pending = inflight.get(key) as Promise<Snapshot<T> | null> | undefined;
  if (pending) return pending;
  if (inflight.size >= 12) return existing && now - existing.fetchedAt < STALE_MS ? existing : null;
  const task = (async () => {
    try {
      const value = await load();
      const entry = { value, fetchedAt: Date.now() };
      cache.delete(key);
      cache.set(key, entry);
      if (cache.size > MAX_ENTRIES) {
        const first = cache.keys().next().value;
        if (first !== undefined) cache.delete(first);
      }
      return entry;
    } catch {
      return existing && Date.now() - existing.fetchedAt < STALE_MS ? existing : null;
    } finally {
      inflight.delete(key);
    }
  })();
  inflight.set(key, task);
  return task;
}

function coinRoute() {
  const pro = process.env.COINGECKO_PRO_API_KEY?.trim();
  const demo = process.env.COINGECKO_DEMO_API_KEY?.trim();
  return {
    base: pro ? PRO_BASE : PUBLIC_BASE,
    headers: pro ? { "x-cg-pro-api-key": pro } : demo ? { "x-cg-demo-api-key": demo } : {},
    authenticated: Boolean(pro || demo),
  };
}

function onchainRoute() {
  const coin = coinRoute();
  return coin.authenticated
    ? { base: `${coin.base}/onchain`, headers: coin.headers, source: "CoinGecko" as const }
    : { base: TERMINAL_BASE, headers: {}, source: "GeckoTerminal" as const };
}

export function normalizeSolQuote(value: unknown, fetchedAt: number | null, now = Date.now()): Quote {
  const sol = object(object(value).solana);
  const price = normalizeDecimal(sol.usd);
  const updatedAt = Number.isSafeInteger(sol.last_updated_at) && (sol.last_updated_at as number) > 0
    ? sol.last_updated_at as number : null;
  return {
    price, updatedAt, fetchedAt,
    availability: price === null ? "unavailable" : updatedAt !== null &&
      updatedAt * 1000 <= now + 30_000 && now / 1000 - updatedAt <= MAX_PRICE_AGE_SECONDS ? "fresh" : "stale",
    source: "CoinGecko", link: "https://www.coingecko.com/en/coins/solana",
    volume: normalizeDecimal(sol.usd_24h_vol),
    references: Object.fromEntries(["ngn", "gbp", "eur"].flatMap(currency => {
      const value = normalizeDecimal(sol[currency]);
      return value ? [[currency, value]] : [];
    })),
    change24h: typeof sol.usd_24h_change === "number" && Number.isFinite(sol.usd_24h_change)
      ? sol.usd_24h_change.toFixed(2) : null,
  };
}

export async function solQuote() {
  const config = coinRoute();
  const query = "/simple/price?ids=solana&vs_currencies=usd,ngn,gbp,eur&include_last_updated_at=true&include_24hr_vol=true&include_24hr_change=true";
  const result = await cached(`sol-${config.base}-${config.authenticated}`, async () =>
    get(config.base + query, { headers: config.headers as HeadersInit }));
  return normalizeSolQuote(result?.value, result?.fetchedAt ?? null);
}

export const ASSESSMENT_QUOTE_PATH = "/simple/price?ids=solana&vs_currencies=usd&include_last_updated_at=true";
type ProtectionQuote = { price: string; marketAt: number; retrievedAt: number };
let assessmentSnapshot: ProtectionQuote | null = null;
let readingAssessment: Promise<ProtectionQuote> | null = null;

export function parseAssessmentQuote(text: string) {
  // Preserve CoinGecko's original numeric token before JavaScript rounds it.
  const parse = JSON.parse(text, (key: string, value: unknown, context?: { source?: string }) =>
    key === "usd" && typeof value === "number" ? context?.source : value);
  const row = object(object(parse).solana);
  const price = typeof row.usd === "string" ? normalizeDecimal(row.usd) : null;
  if (!price || !Number.isSafeInteger(row.last_updated_at)) throw new Error("Malformed CoinGecko quote.");
  return { price, marketAt: row.last_updated_at as number };
}

export async function protectionQuote(): Promise<ProtectionQuote> {
  if (assessmentSnapshot && Date.now() - assessmentSnapshot.retrievedAt < 15_000) return assessmentSnapshot;
  if (readingAssessment) return readingAssessment;
  const config = coinRoute();
  if (config.base !== PRO_BASE) throw new Error("CoinGecko Pro authentication is unavailable.");
  readingAssessment = (async () => {
    try {
      const value = await get(config.base + ASSESSMENT_QUOTE_PATH, { headers: config.headers as HeadersInit },
        fetch, parseAssessmentQuote) as ReturnType<typeof parseAssessmentQuote> | null;
      if (!value) throw new Error("CoinGecko price is unavailable.");
      assessmentSnapshot = { ...value, retrievedAt: Date.now() };
      return assessmentSnapshot;
    } finally {
      readingAssessment = null;
    }
  })();
  return readingAssessment;
}

const unavailableMint: Mint = {
  status: "unavailable", program: null, decimals: null, mintAuthority: null, freezeAuthority: null, slot: null, extensions: [],
};

export function normalizeMint(value: unknown): Mint {
  if (!value || typeof value !== "object" || "error" in value) return unavailableMint;
  const result = object(object(value).result);
  if (result.value === null) return { ...unavailableMint, status: "not-found" };
  if (!result.value || typeof result.value !== "object") return unavailableMint;
  const account = object(result.value);
  const parsed = object(object(account.data).parsed);
  const info = object(parsed.info);
  const owner = field(account.owner);
  const slot = object(result.context).slot;
  const slotValue = Number.isSafeInteger(slot) ? slot as number : null;
  if (!owner || (owner !== TOKEN_PROGRAM && owner !== TOKEN_2022) || parsed.type !== "mint" || info.isInitialized !== true) {
    return { ...unavailableMint, status: "unsupported", program: owner, slot: slotValue };
  }
  return {
    status: "confirmed", program: owner,
    decimals: Number.isInteger(info.decimals) ? info.decimals as number : null,
    mintAuthority: field(info.mintAuthority),
    freezeAuthority: field(info.freezeAuthority),
    slot: slotValue,
    extensions: Array.isArray(info.extensions)
      ? info.extensions.map(item => field(object(item).extension)).filter((item): item is string => item !== null)
      : [],
  };
}

export function normalizeAsset(
  address: string, token: Snapshot<unknown> | null, pools: unknown,
  mint: Mint, source: Quote["source"], now = Date.now(),
): Asset {
  const attr = object(object(object(token?.value).data).attributes);
  const exact = attr.address === address;
  const expectedSymbol = address === USDC_MINT ? "USDC" : address === HNT_MINT ? "HNT" : null;
  const conflict = (typeof attr.address === "string" && !exact) || (exact && (
    (mint.decimals !== null && Number.isInteger(attr.decimals) && mint.decimals !== attr.decimals) ||
    (expectedSymbol !== null && typeof attr.symbol === "string" && attr.symbol !== expectedSymbol)
  ));
  const canonical = mint.status === "confirmed" && mint.program === TOKEN_PROGRAM &&
    (address === USDC_MINT || address === HNT_MINT);
  const listing = exact && !conflict && mint.status !== "not-found" && mint.status !== "unsupported";
  const price = listing ? normalizeDecimal(attr.price_usd) : null;
  const poolRows = listing ? object(pools).data : null;
  const reserve = listing ? normalizeDecimal(attr.total_reserve_in_usd) : null;
  const symbol = listing ? field(attr.symbol, 24) : null;
  const matchesFamiliarSymbol = symbol?.toUpperCase() === "USDC" && address !== USDC_MINT ||
    symbol?.toUpperCase() === "HNT" && address !== HNT_MINT;
  const concerns: string[] = [];
  if (conflict) concerns.push("The market listing conflicts with the mint identity or precision. Confirm the exact address before using this asset.");
  if (matchesFamiliarSymbol) concerns.push("This listing uses a familiar symbol for a different mint. A token symbol can be copied.");
  if (reserve !== null && Number(reserve) < 10_000) concerns.push("CoinGecko tracks under $10,000 in reserves for this mint. Converting a position may be difficult.");
  if (reserve === null) concerns.push("Tracked liquidity is unavailable.");
  if (price === null) concerns.push("A usable reference price is unavailable.");
  if (mint.program === TOKEN_2022) concerns.push("This asset uses Token-2022. Its extensions and transfer behavior require separate review.");
  if (mint.freezeAuthority) concerns.push("The reported freeze authority can freeze eligible token accounts.");
  if (address === USDC_MINT && stablecoinDeviation(price)?.material) concerns.push("The observed USDC price differs from $1 by at least 1%.");

  const link = source === "CoinGecko" ? "https://www.coingecko.com/en/api" : `https://www.geckoterminal.com/solana/tokens/${address}`;
  return {
    address,
    identity: conflict ? "Conflicting data" : canonical ? "Canonical mint" : listing ? "Exact mint listed" : "Market identity unavailable",
    name: listing ? field(attr.name) : null,
    symbol,
    mint,
    quote: {
      price, fetchedAt: token?.fetchedAt ?? null, updatedAt: null,
      availability: price === null ? "unavailable" : token && now - token.fetchedAt > CACHE_MS ? "stale" : "observed",
      source, link, volume: listing ? normalizeDecimal(object(attr.volume_usd).h24) : null, change24h: null,
    },
    reserve, concerns,
    cap: listing ? normalizeDecimal(attr.market_cap_usd) : null,
    pools: Array.isArray(poolRows) ? poolRows.slice(0, 3).flatMap(pool => {
      const attrs = object(object(pool).attributes);
      if (typeof attrs.address !== "string" || !isMint(attrs.address)) return [];
      return [{
        address: attrs.address, name: field(attrs.name) ?? "Pool",
        reserve: normalizeDecimal(attrs.reserve_in_usd),
        volume: normalizeDecimal(object(attrs.volume_usd).h24),
        created: field(attrs.pool_created_at),
      }];
    }) : [],
  };
}

export async function inspectMint(address: string) {
  if (!isMint(address)) throw new Error("Enter a complete Solana mint address.");
  const config = onchainRoute();
  const path = `/networks/solana/tokens/${address}`;
  const headers = config.headers as HeadersInit;
  const key = `${config.base}-${address}`;
  const [token, pools, mint] = await Promise.all([
    cached(`token-${key}`, () => get(config.base + path, { headers })),
    cached(`pools-${key}`, () => get(config.base + path + "/pools", { headers })),
    cached(`mint-${address}`, () => get(MINT_RPC, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0", id: 1, method: "getAccountInfo",
        params: [address, { encoding: "jsonParsed", commitment: "confirmed" }],
      }),
    })),
  ]);
  return normalizeAsset(address, token, pools?.value, normalizeMint(mint?.value), config.source);
}

export async function inspectAssetEvidence(address: string): Promise<AssetEvidence> {
  if (!isMint(address)) throw Error("Invalid mint.");
  const config = coinRoute();
  if (config.base !== PRO_BASE) throw Error("CoinGecko Pro evidence is unavailable.");
  const base = config.base + `/onchain/networks/solana/tokens/${address}`;
  const headers = config.headers as HeadersInit;
  const [info, largest, history, trading] = await Promise.all(
    ["/info", "/top_holders?holders=10", "/holders_chart?days=7", "/trades"].map(path =>
      cached(base + path, () => get(base + path, { headers }))),
  );
  const attributes = (snapshot: typeof info) => object(object(object(snapshot?.value).data).attributes);
  const now = Date.now();
  const metadata = attributes(info);
  const holder = attributes(largest);
  const holdersAt = field(holder.last_updated_at);
  const holderHistory = attributes(history).token_holders_list;
  const trades = object(trading?.value).data;
  const hasFreshSource = [info, largest, history, trading].some(item => item && item.value && now - item.fetchedAt <= CACHE_MS);
  if (!hasFreshSource) throw Error("Evidence is unavailable.");
  return {
    fetchedAt: Math.max(...[info, largest, history, trading].flatMap(item => item ? [item.fetchedAt] : [])),
    coinId: metadata.address === address ? field(metadata.coingecko_coin_id) : null,
    metadataConflict: typeof metadata.address === "string" && metadata.address !== address,
    holdersAt: holdersAt && Number.isFinite(Date.parse(holdersAt)) ? holdersAt : null,
    holders: Array.isArray(holder.holders) ? holder.holders.slice(0, 10).flatMap(raw => {
      const row = object(raw);
      const percentage = normalizeDecimal(row.percentage);
      if (!percentage || Number(percentage) > 100 || !Number.isSafeInteger(row.rank)
        || typeof row.address !== "string" || !isMint(row.address)) return [];
      return [{ rank: row.rank as number, address: row.address, label: field(row.label), percentage }];
    }) : [],
    holderHistory: Array.isArray(holderHistory) ? holderHistory.slice(-1000).flatMap(raw => {
      if (!Array.isArray(raw) || typeof raw[0] !== "string") return [];
      const time = Date.parse(raw[0]);
      const count = Number(raw[1]);
      return Number.isFinite(time) && Number.isSafeInteger(count) && count >= 0 ? [{ time, count }] : [];
    }).sort((a, b) => a.time - b.time) : [],
    trades: Array.isArray(trades) ? trades.slice(0, 10).flatMap(raw => {
      const row = object(object(raw).attributes);
      const time = Date.parse(field(row.block_timestamp) ?? "");
      return Number.isFinite(time) && (row.kind === "buy" || row.kind === "sell")
        ? [{ time, kind: row.kind, usd: normalizeDecimal(row.volume_in_usd) }] : [];
    }) : [],
  };
}

export async function recipientMarketContext(address: string) {
  const config = coinRoute();
  if (!isMint(address) || config.base !== PRO_BASE) return { available: false, count: 0, recentAt: null };
  const endpoint = config.base + `/onchain/networks/solana/wallets/${address}/transfers`;
  const result = await cached(endpoint, () => get(endpoint, { headers: config.headers as HeadersInit }));
  const rows = object(result?.value).data;
  if (!Array.isArray(rows) || !result || Date.now() - result.fetchedAt > CACHE_MS) {
    return { available: false, count: 0, recentAt: null };
  }
  const times = rows.slice(0, 100).map(row => Date.parse(field(object(object(row).attributes).block_timestamp) ?? ""))
    .filter(Number.isFinite);
  return { available: true, count: Math.min(100, rows.length), recentAt: times.length ? Math.max(...times) : null };
}

export async function marketHistory() {
  const config = coinRoute();
  const response = await cached(`sol-history-${config.base}-${config.authenticated}`, () =>
    get(config.base + "/coins/solana/market_chart?vs_currency=usd&days=7", {
      headers: config.headers as HeadersInit,
    }));
  const prices = object(response?.value).prices;
  const points = Array.isArray(prices) ? prices.slice(-200).flatMap(row => {
    if (!Array.isArray(row) || !Number.isSafeInteger(row[0]) || row[0] < 0) return [];
    const usd = normalizeDecimal(row[1]);
    return usd === null ? [] : [{ time: row[0] as number, usd }];
  }).sort((a, b) => a.time - b.time) : [];
  return { fetchedAt: response?.fetchedAt ?? null, points, link: "https://www.coingecko.com/en/coins/solana" };
}

export async function discoverPools() {
  const config = onchainRoute();
  const response = await cached(`recent-pools-${config.base}`, () =>
    get(config.base + "/networks/solana/new_pools?page=1", { headers: config.headers as HeadersInit }));
  const pools = object(response?.value).data;
  const clean = Array.isArray(pools) ? pools.flatMap(pool => {
    const item = object(pool);
    const attrs = object(item.attributes);
    const base = object(object(object(item.relationships).base_token).data).id;
    const mint = typeof base === "string" && base.startsWith("solana_") ? base.slice(7) : "";
    if (!isMint(mint) || typeof attrs.address !== "string" || !isMint(attrs.address)) return [];
    return [{
      address: attrs.address, mint, name: field(attrs.name) ?? "New Solana pool",
      created: field(attrs.pool_created_at), reserve: normalizeDecimal(attrs.reserve_in_usd),
    }];
  }).slice(0, 5) : [];
  return { fetchedAt: response?.fetchedAt ?? null, pools: clean, source: config.source };
}

export async function tokenHistory(address: string): Promise<AssetHistory> {
  const asset = await inspectMint(address);
  const config = onchainRoute();
  const pool = asset.pools[0]?.address ?? null;
  if (!pool) return { pool, source: config.source, fetchedAt: null, points: [] };
  const path = `/networks/solana/pools/${pool}/ohlcv/hour?aggregate=1&limit=24&currency=usd&token=${address}`;
  const output = await cached(`token-history-${config.base}-${pool}-${address}`, () =>
    get(config.base + path, { headers: config.headers as HeadersInit }));
  const rows = object(object(object(output?.value).data).attributes).ohlcv_list;
  const points = Array.isArray(rows) ? rows.slice(0, 24).flatMap(row => {
    if (!Array.isArray(row) || !Number.isSafeInteger(row[0]) || row[0] < 0) return [];
    const usd = normalizeDecimal(row[4]);
    return usd === null ? [] : [{ time: Number(row[0]) * 1000, usd }];
  }).sort((a, b) => a.time - b.time) : [];
  return { pool, source: config.source, fetchedAt: output?.fetchedAt ?? null, points };
}
