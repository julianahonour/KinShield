# API capabilities

| Method | Used for | Observed access |
| --- | --- | --- |
| GET /simple/price | Native SOL reference price, reported update time, 24-hour change and volume when returned | CoinGecko keyless SOL quote returned 200. Pro and Demo headers are supported by configuration. |
| GET /onchain/networks/solana/tokens/{mint} | Exact-address metadata, price, aggregate reserve, cap and volume | CoinGecko keyless returned 401. GeckoTerminal public equivalent without /onchain returned 200 for USDC and HNT. |
| GET /onchain/networks/solana/tokens/{mint}/pools | Top pools, reserve and volume | CoinGecko keyless returned 401. GeckoTerminal public equivalent returned 200 for USDC. |
| getAccountInfo, jsonParsed | Mint program, account type, decimal precision, authorities and extensions | Solana mainnet read only. Protected transactions use a separate test-network RPC. |

Keep the Analyst key in `COINGECKO_PRO_API_KEY` on the server. `COINGECKO_DEMO_API_KEY` selects authenticated Demo access when Pro is absent. A keyless deployment uses GeckoTerminal for on-chain market context. Each response shows its real provider. API plan entitlements and official documentation can change.

The SOL quote has a five-minute provider freshness bound. Token data without a provider price timestamp shows when the payload was retrieved. The adapter deduplicates concurrent requests, limits cached keys and in-flight calls, uses per-process per-host budgets, retries transient errors once, honors short server cooldowns on rate limiting and can serve cache entries for up to 30 minutes after a failed refresh. A shared distributed quota would be needed for multi-instance high-volume usage.

Market availability is independent of payment authorization. Missing reports stay empty. Pool reserves and trading volume describe market activity. They do not predict the redemption value of a transfer. No swap is involved in the protected payment.

[Simple price](https://docs.coingecko.com/reference/simple-price) · [Exact-address token data](https://docs.coingecko.com/reference/token-data-contract-address) · [Token pools](https://docs.coingecko.com/reference/top-pools-contract-address) · [Attribution](https://brand.coingecko.com/resources/attribution-guide)

## Verified Analyst entitlement

The key configured in `.env.local` was verified against `https://pro-api.coingecko.com/api/v3` on **11 December 2026 UTC**. All ten read-only checks returned HTTP 200. The key-usage endpoint reported **500 requests per minute** and **500,000 monthly credits**. No rate-limit headers appeared on these successful responses. These checks did not exercise the quota ceiling. The official hackathon listing states that complimentary access ends on 31 December.

| Verified endpoint | Observed response and boundary | Product use |
| --- | --- | --- |
| `/key` | Rate per minute and monthly credit fields. Account usage snapshot is private. | Read-only operator proof. |
| `/simple/price` | SOL/USD, provider update time in Unix seconds, percentage change and 24-hour volume. | Current reference value and payment explanations. |
| `/onchain/networks/solana/tokens/{mint}` | Exact USDC and HNT addresses, decimal precision, price strings, volume, reserve and market cap where supplied. Received no per-token price timestamp for these examples. | Read-only mint inspection. |
| `/onchain/networks/solana/tokens/{mint}/pools` | 20 HNT pool rows on the first page, with pool addresses and decimal strings for liquidity and activity. | Top pools beside the payment asset context. |
| `/onchain/networks/solana/tokens/{mint}/info` | Exact HNT mint, name, symbol and CoinGecko ID. | Entitlement checked. The product uses the token data and Solana mint accounts for identity. |
| `/onchain/networks/solana/new_pools` | 20 first-page rows with related token IDs and optional included records. | Read-only discovery of recent pool listings, with exact-mint inspection. |
| `/onchain/pools/megafilter?networks=solana` | 20 rows. Inspected sample IDs used the Solana prefix. Honeypot filtering is unsupported on Solana per the endpoint docs. | Entitlement checked. |
| `/coins/solana/market_chart?vs_currency=usd&days=7` | 168 price points, with hourly spacing in the inspected sample. Prices, caps and volumes are distinct series. | Source-linked seven-day SOL chart. |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour` | 24 hourly observations for the selected HNT pool and mint. Records are tied to the selected pool and can have gaps. | Entitlement checked. |

The verification runner fixes the host, passes credentials in a header, disallows redirects, records only selected response fields and never writes authentication headers. HTTP 401/403 and missing fields remain explicit. Reproduce locally with `node --env-file=.env.local scripts/prove-coingecko.mjs`. The application uses a lower per-worker request budget. [Sanitized endpoint evidence](../evidence/coingecko-analyst.json) · [New pools reference](https://docs.coingecko.com/reference/latest-pools-network) · [Market chart reference](https://docs.coingecko.com/reference/coins-id-market-chart)
