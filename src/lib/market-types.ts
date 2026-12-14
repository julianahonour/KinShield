export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const HNT_MINT = "hntyVP6YFm1Hg25TN9WGLqM12b8TQmcknKrdu1oxWux";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022 = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export type Quote = {
  price: string | null;
  updatedAt: number | null;
  fetchedAt: number | null;
  availability: "fresh" | "stale" | "unavailable" | "observed";
  source: "CoinGecko" | "GeckoTerminal";
  link: string;
  volume: string | null;
  change24h: string | null;
  references?: Partial<Record<"ngn" | "gbp" | "eur", string>>;
};

export type Mint = {
  status: "confirmed" | "unsupported" | "not-found" | "unavailable";
  program: string | null;
  decimals: number | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  slot: number | null;
  extensions: string[];
};

export type Asset = {
  address: string;
  identity: "Canonical mint" | "Exact mint listed" | "Market identity unavailable" | "Conflicting data";
  name: string | null;
  symbol: string | null;
  quote: Quote;
  mint: Mint;
  reserve: string | null;
  cap: string | null;
  concerns: string[];
  pools: Array<{ address: string; name: string; reserve: string | null; volume: string | null; created: string | null }>;
};

export type AssetEvidence = {
  fetchedAt: number | null;
  freshness: {
    metadata: { status: "fresh" | "stale" | "unavailable"; retrievedAt: number | null };
    holders: { status: "fresh" | "stale" | "unavailable"; retrievedAt: number | null };
    holderHistory: { status: "fresh" | "stale" | "unavailable"; retrievedAt: number | null };
    trades: { status: "fresh" | "stale" | "unavailable"; retrievedAt: number | null };
  };
  coinId: string | null;
  metadataConflict: boolean;
  metadata: { name: string | null; symbol: string | null; decimals: number | null; warnings: string[] } | null;
  holdersAt: string | null;
  holders: Array<{ rank: number; address: string; label: string | null; percentage: string }>;
  holderHistory: Array<{ time: number; count: number }>;
  trades: Array<{ time: number; kind: string; usd: string | null }>;
};

export function marketTime(timestamp: number | null) {
  if (timestamp === null) return "Unavailable";
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })
    .format(new Date(timestamp)) + " UTC";
}

export type MarketHistory = {
  stale?: boolean;
  fetchedAt: number | null;
  points: { time: number; usd: string }[];
  link: string;
};
export type Discovery = {
  fetchedAt: number | null;
  source: Quote["source"];
  pools: { address: string; name: string; mint: string; created: string | null; reserve: string | null; volume?: string | null }[];
};
export type AssetHistory = {
  pool: string | null;
  source: Quote["source"];
  fetchedAt: number | null;
  points: { time: number; usd: string; open: string; high: string; low: string; volume: string }[];
};
