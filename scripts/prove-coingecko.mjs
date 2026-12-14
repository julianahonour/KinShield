import { writeFileSync } from "node:fs";

const key = process.env.COINGECKO_PRO_API_KEY?.trim();
if (!key) {
  console.error("Set COINGECKO_PRO_API_KEY in the process or use node --env-file=.env.local.");
  process.exit(1);
}

const root = "https://pro-api.coingecko.com/api/v3";
const usdc = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const hnt = "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux";
const evidence = [];
const attributes = body => body?.data?.attributes ?? {};
const entries = body => Array.isArray(body?.data) ? body.data : [];
const listing = body => {
  const row = attributes(body);
  return {
    exactMint: row.address, name: row.name, symbol: row.symbol, decimals: row.decimals,
    referenceUsd: row.price_usd, reserveUsd: row.total_reserve_in_usd,
    volume24hUsd: row.volume_usd?.h24, marketCapUsd: row.market_cap_usd,
    providerPriceTimestampPresent: Boolean(row.price_updated_at || row.last_updated_at),
    topPoolCount: body?.data?.relationships?.top_pools?.data?.length,
  };
};

async function check(label, endpoint, select) {
  const requestedAt = new Date().toISOString();
  try {
    const response = await fetch(root + endpoint, {
      headers: { "x-cg-pro-api-key": key },
      redirect: "error",
      signal: AbortSignal.timeout(12_000),
    });
    const body = await response.json().catch(() => null);
    const result = {
      label, endpoint, requestedAt, httpStatus: response.status,
      providerDate: response.headers.get("date"),
      observedRateHeaders: Object.fromEntries([
        "retry-after", "x-ratelimit-limit", "x-ratelimit-remaining", "x-ratelimit-reset",
      ].flatMap(name => {
        const value = response.headers.get(name);
        return value && /^\d+$/.test(value) ? [[name, value]] : [];
      })),
      response: response.ok ? select(body) : undefined,
    };
    evidence.push(result);
    console.log(`${response.status} ${label}`);
    return result;
  } catch {
    evidence.push({ label, endpoint, requestedAt, transport: "unavailable" });
    console.log(`Unavailable ${label}`);
  }
}

await check("Key usage and quota", "/key", body => ({
  rateLimitPerMinute: body?.rate_limit_request_per_minute,
  monthlyCredits: body?.monthly_call_credit,
  responseFields: Object.keys(body ?? {}).filter(name => /^(rate_limit_request_per_minute|monthly_call_credit|current_total_monthly_calls|current_remaining_monthly_calls)$/.test(name)),
}));
await check("Native SOL reference value", "/simple/price?ids=solana&vs_currencies=usd&include_last_updated_at=true&include_24hr_vol=true&include_24hr_change=true", body => ({
  referenceUsd: body?.solana?.usd, updatesUnixSeconds: body?.solana?.last_updated_at,
  change24h: body?.solana?.usd_24h_change, volume24hUsd: body?.solana?.usd_24h_vol,
}));
await check("Solana canonical USDC by exact mint", `/onchain/networks/solana/tokens/${usdc}`, listing);
await check("Solana HNT by exact mint", `/onchain/networks/solana/tokens/${hnt}`, listing);
const poolResult = await check("HNT pool reserves and trading", `/onchain/networks/solana/tokens/${hnt}/pools?page=1`, body => ({
  count: entries(body).length,
  pools: entries(body).slice(0, 3).map(({ attributes: a }) => ({
    name: a?.name, address: a?.address, reserveUsd: a?.reserve_in_usd, volume24hUsd: a?.volume_usd?.h24,
  })),
}));
await check("HNT metadata by exact mint", `/onchain/networks/solana/tokens/${hnt}/info`, body => ({
  mint: attributes(body).address, name: attributes(body).name, symbol: attributes(body).symbol,
  coinId: attributes(body).coingecko_coin_id,
}));
await check("Solana new pool discovery", "/onchain/networks/solana/new_pools?include=base_token,quote_token&page=1", body => ({
  count: entries(body).length,
  samplePools: entries(body).slice(0, 3).map(({ attributes: a, relationships: r }) => ({
    address: a?.address, createdAt: a?.pool_created_at, poolReserveUsd: a?.reserve_in_usd,
    base: r?.base_token?.data?.id, quote: r?.quote_token?.data?.id,
  })),
  includedTokenCount: Array.isArray(body?.included) ? body.included.filter(item => item?.type === "token").length : 0,
}));
await check("Analyst Solana pool megafilter", "/onchain/pools/megafilter?networks=solana&page=1", body => ({
  count: entries(body).length,
  sampleNetworks: [...new Set(entries(body).slice(0, 10).map(row => String(row?.id ?? "").split("_")[0]))],
}));
await check("Seven-day SOL price history", "/coins/solana/market_chart?vs_currency=usd&days=7", body => ({
  points: body?.prices?.length, first: body?.prices?.[0], last: body?.prices?.at(-1),
  initialPointSpacingMs: body?.prices?.length > 1 ? body.prices[1][0] - body.prices[0][0] : undefined,
  marketCapPoints: body?.market_caps?.length, volumePoints: body?.total_volumes?.length,
}));
const pool = poolResult?.response?.pools?.[0]?.address;
if (typeof pool === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(pool)) {
  await check("HNT pool hourly OHLCV", `/onchain/networks/solana/pools/${pool}/ohlcv/hour?aggregate=1&limit=24&currency=usd&token=${hnt}`, body => ({
    observations: attributes(body).ohlcv_list?.length,
    firstReturned: attributes(body).ohlcv_list?.[0],
    lastReturned: attributes(body).ohlcv_list?.at(-1),
    pool,
  }));
  await check("HNT top pool detail", `/onchain/networks/solana/pools/${pool}`, body => ({
    fields: Object.keys(attributes(body)), createdAt: attributes(body).pool_created_at,
    reserveUsd: attributes(body).reserve_in_usd,
  }));
}

const hntPath = `/onchain/networks/solana/tokens/${hnt}`;
const sampleWallet = "u6PJ8DtQuPFnfmwHbGFULQ4u4EgjDiyYKjVEsynXq2w"; // Public sample from the CoinGecko holders reference.
await check("SOL reference currencies", "/simple/price?ids=solana&vs_currencies=usd,ngn,gbp,eur&include_last_updated_at=true",
  body => ({ fields: Object.keys(body?.solana ?? {}), updatedAt: body?.solana?.last_updated_at }));
await check("Exact-mint onchain prices", `/onchain/simple/networks/solana/token_price/${hnt},${usdc}`,
  body => ({ fields: Object.keys(attributes(body)), pricedMints: Object.keys(attributes(body).token_prices ?? {}) }));
await check("HNT metadata and security field coverage", hntPath + "/info",
  body => ({ fields: Object.keys(attributes(body)), scorePresent: typeof attributes(body).gt_score === "number",
    securityFlags: Object.keys(attributes(body).gt_score_details ?? {}) }));
await check("HNT recent trades", hntPath + "/trades",
  body => ({ count: entries(body).length, fields: Object.keys(entries(body)[0]?.attributes ?? {}),
    latest: entries(body)[0]?.attributes?.block_timestamp }));
await check("HNT top holders", hntPath + "/top_holders?holders=10",
  body => ({ sampled: attributes(body).holders?.length, updatedAt: attributes(body).last_updated_at,
    fields: Object.keys(attributes(body).holders?.[0] ?? {}) }));
await check("HNT holder-count history", hntPath + "/holders_chart?days=7",
  body => ({ count: attributes(body).token_holders_list?.length, last: attributes(body).token_holders_list?.at(-1) }));
await check("Solana pool search", `/onchain/search/pools?query=${hnt}&network=solana&page=1`,
  body => ({ count: entries(body).length, fields: Object.keys(entries(body)[0]?.attributes ?? {}) }));
for (const [label, path] of [
  ["Wallet balances", `/onchain/wallets/${sampleWallet}/balances?networks=solana`],
  ["Wallet transfers", `/onchain/networks/solana/wallets/${sampleWallet}/transfers`],
  ["Wallet trades", `/onchain/networks/solana/wallets/${sampleWallet}/trades`],
  ["Wallet PnL", `/onchain/wallets/${sampleWallet}/pnl?networks=solana`],
]) {
  await check(label, path, body => ({
    fields: Object.keys(entries(body)[0]?.attributes ?? attributes(body)),
    returnedRows: Array.isArray(body?.data) ? body.data.length : attributes(body).balances?.length,
    balanceFields: Object.keys(attributes(body).balances?.[0] ?? {}),
  }));
}

await check("Populated Solana trade sample", "/onchain/networks/solana/wallets/BULLSyMj9r1nMMeGi4Zk4bV6Cnx3JS8hrBZFiSDypPFk/trades",
  body => ({ count: entries(body).length, fields: Object.keys(entries(body)[0]?.attributes ?? {}) }));
for (const [group, age] of [["recent", "max"], ["established", "min"]]) {
  await check(`Market filter ${group}`, `/onchain/pools/megafilter?networks=solana&reserve_in_usd_min=10000&h24_volume_usd_min=1000&pool_created_hour_${age}=168&tx_count_min=10&tx_count_duration=24h&sort=reserve_in_usd_desc&page=1`,
    body => ({ count: entries(body).length, fields: Object.keys(entries(body)[0]?.attributes ?? {}) }));
}

const streaming = await (async () => {
  const endpoint = "wss://stream.coingecko.com/v1";
  const identifier = JSON.stringify({ channel: "CGSimplePrice" });
  let socket;
  try {
    const { default: WebSocket } = await import("ws");
    socket = new WebSocket(endpoint, { headers: { "x-cg-pro-api-key": key }, handshakeTimeout: 10_000 });
    const result = { endpoint, channel: "CGSimplePrice", opened: false, subscribed: false };
    await new Promise(resolve => {
      const timeout = setTimeout(resolve, 22_000);
      const done = () => { clearTimeout(timeout); resolve(); };
      socket.on("open", () => {
        result.opened = true;
        socket.send(JSON.stringify({ command: "subscribe", identifier }));
      });
      socket.on("unexpected-response", (_, response) => { result.httpStatus = response.statusCode; response.resume(); done(); });
      socket.on("error", done);
      socket.on("close", done);
      socket.on("message", raw => {
        const body = JSON.parse(String(raw));
        if (body.type === "confirm_subscription") {
          result.subscribed = true;
          socket.send(JSON.stringify({ command: "message", identifier,
            data: JSON.stringify({ coin_id: ["solana"], vs_currencies: ["usd"], action: "set_tokens" }) }));
        }
        const tick = body.message && typeof body.message === "object" ? body.message : body;
        if (typeof tick.p === "number" && Number.isSafeInteger(tick.t)) {
          result.fields = Object.keys(tick);
          result.observedPriceTimestamp = tick.t;
          done();
        }
      });
    });
    return result;
  } catch {
    return { endpoint, transport: "unavailable" };
  } finally {
    socket?.terminate();
  }
})();
console.log(`CoinGecko WebSocket ${streaming.observedPriceTimestamp ? "live tick observed" : streaming.subscribed ? "subscription confirmed" : "unavailable"}`);

const normalized = JSON.stringify({ environment: "Live CoinGecko Pro REST and WebSocket", recordedAt: new Date().toISOString(), checks: evidence, streaming }, null, 2);
if (normalized.includes(key)) {
  console.error("Secret detection blocked evidence export.");
  process.exit(1);
}
if (process.env.KINSHIELD_EVIDENCE) {
  writeFileSync(process.env.KINSHIELD_EVIDENCE, normalized + "\n");
}
const successful = evidence.filter(entry => entry.httpStatus === 200);
console.log(`${successful.length}/${evidence.length} live endpoints returned HTTP 200.`);
if (!successful.some(row => row.label === "Native SOL reference value")) process.exitCode = 1;
