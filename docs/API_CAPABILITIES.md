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

## Historical Analyst entitlement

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

## Earlier adaptive capabilities verified on 13 December 2026 UTC

The expanded authenticated run observed 20 HTTP 200 responses out of 22 REST checks and received a genuine `CGSimplePrice` SOL/USD WebSocket update. The key-usage endpoint again reported 500 requests per minute and 500,000 monthly credits. The published WebSocket limit for Analyst is ten sockets and 100 subscriptions per channel per socket. The websocket is beta. The application uses bounded REST refreshes and does not keep a socket open in serverless instances. [Sanitized dated output](../evidence/coingecko-adaptive-capabilities.json) · [CoinGecko WebSocket limits](https://docs.coingecko.com/websocket)

| Endpoint | Verified schema and application use |
| --- | --- |
| `/simple/price?ids=solana&vs_currencies=usd&include_last_updated_at=true` | USD decimal and provider Unix time. The assessment service uses a 15-second successful-response cache, deduplication and no stale fallback. On-chain policy checks data age and attestation expiry. |
| `/simple/price?ids=solana&vs_currencies=usd,ngn,gbp,eur&include_last_updated_at=true` | Verified all four currency fields. The quote panel adds 24-hour fields and displays these reference currencies. |
| `/onchain/simple/networks/solana/token_price/{mints}` | Exact USDC and HNT keys in token price map. Capability check. The inspector uses the richer token endpoint for runtime valuation. |
| `/onchain/networks/solana/tokens/{mint}/info` | Exact-mint name, symbol, decimals, CoinGecko ID and optional authority, holder and score fields. Runtime checks identity fields. The interface uses Solana RPC authority data and avoids opaque aggregate scores. |
| `/onchain/networks/solana/pools/{pool}` | Verified reserves, creation time, FDV and activity fields. Runtime obtains equivalent fields from the existing exact-mint top-pools call. |
| `/onchain/networks/solana/tokens/{mint}/top_holders?holders=10` | Address, rank, supply percentage, optional labels and provider update time. Runtime shows the top sample and explains infrastructure addresses. |
| `/onchain/networks/solana/tokens/{mint}/holders_chart?days=7` | Timestamp and count series. The HNT sample returned 593 observations without fixed spacing. Runtime shows first and last observed values. |
| `/onchain/networks/solana/tokens/{mint}/trades` | Timestamp, pool, side, token identities and USD amount when supplied. Runtime displays up to ten reported trades. |
| `/onchain/search/pools?query={mint}&network=solana&page=1` | CoinGecko returned reserve, pool-age and activity fields for the sample. Capability check. Runtime uses exact mint lookup and recent pool discovery. |
| `/onchain/networks/solana/wallets/{wallet}/transfers` | Timestamp, token identity, direction and amount fields. Runtime displays count and latest time on explicit request. |
| `/onchain/networks/solana/wallets/{wallet}/trades` | HTTP 200 for the documented public sample, with no rows. Schema coverage remains unverified for this sample and the route is not used at runtime. |
| `/onchain/wallets/{wallet}/balances` and `/onchain/wallets/{wallet}/pnl` | Sample requests returned HTTP 400. This result does not establish the entitlement for a valid request. Neither is used in the application. |

Solana mainnet mint information and CoinGecko's market views are read-only. All KinShield funds, proof instructions and application wallets use local Solana or public devnet. [CoinGecko Pro endpoint directory](https://docs.coingecko.com/reference/endpoint-overview)

## Read-only conversion estimate

The exact-mint inspector can request a separate Solana mainnet conversion estimate from [Jupiter Swap Quote V1](https://developers.jup.ag/docs/api-reference/swap/v1/quote) at `GET https://api.jup.ag/swap/v1/quote`. It sends the inspected mint, an exact integer base-unit amount, canonical USDC as the output, `swapMode=ExactIn` and `slippageBps=100`. It sends no wallet identifier or transaction and never requests swap construction. The response binds both mints, the input amount and quote mode. The UI shows the provider’s output and minimum, the mainnet slot when supplied and the retrieval time. No route or a request failure produces an unavailable state. `JUPITER_QUOTE_API_KEY` is an optional server-only setting if anonymous access ceases.

A direct HNT-to-USDC probe on December 13, 2026 returned HTTP 200 without a key. For 100,000,000 HNT base units, the provider reported 181,759 USDC base units at mainnet slot 481072379, with a 179,942 base-unit route minimum. This is historical endpoint verification, independent of CoinGecko reference valuation and unavailable to Solana authorization.


## Completion checkpoint

The dated [live capability record](../evidence/coingecko-completion-live.json) gives the exact queries, statuses, timestamps and sampled response fields. Pro calls use the server-side `x-cg-pro-api-key` header. Quotas reported by `/key` were 500 calls per minute and 500,000 monthly credits. The application and observer each have local budgets and backoff. A distributed quota is unprovisioned.

| Endpoint and response fields | Runtime use and limits |
| --- | --- |
| `/simple/price` SOL USD, NGN, GBP, EUR and provider update time | SOL dashboard and calculator. Only USD informs signed assessments; the other currencies are display-only. Stale source prices cannot authorize payments. |
| `/onchain/simple/networks/solana/token_price/{mints}` exact-mint price map | Capability tested. The richer token endpoint supplies prices and market context without a duplicate runtime call. |
| `/onchain/networks/solana/tokens/{mint}` and `/info` mint, decimals, symbols, price, reserves and available security metadata | Exact-mint inspection, differences in identity or decimal precision and available provider warnings. Solana RPC supplies authoritative mint program, extensions and authorities. |
| `/onchain/networks/solana/tokens/{mint}/pools` reserves, creation time, activity; `/onchain/networks/solana/pools/{pool}` pool detail | Top-pool observations and liquidity concentration. Standalone pool detail was capability tested; top pools already supplies needed fields. |
| `/onchain/networks/solana/pools/{pool}/ohlcv/hour` selected mint and open/high/low/close/volume tuples | USD OHLCV with exact-mint orientation, complete hours and visible gaps. The interface flags observed close changes of at least 10% over the displayed sample. |
| `/onchain/networks/solana/tokens/{mint}/top_holders?holders=10` address, rank, share, label and update time | Sampled supply concentration and combined share. Provider labels have limited coverage. |
| `/onchain/networks/solana/tokens/{mint}/holders_chart?days=7` timestamp and holder count | Interactive holder-count history. Historical address concentration is unavailable. |
| `/onchain/networks/solana/tokens/{mint}/trades` timestamp, direction, USD amount | Bounded recent buy/sell observations with sample counts. |
| `/onchain/networks/solana/new_pools` and `/onchain/pools/megafilter` mint relationship, age, reserves and activity | Filtered exact-mint discovery. Solana presets use 7-day age windows, $10,000 in reserves, $1,000 volume and ten trades in 24 hours. |
| `/onchain/search/pools` mint search | Capability tested. Existing exact-mint URLs provide direct inspection. |
| `/onchain/networks/solana/wallets/{wallet}/transfers` and `/trades` wallet, mint and activity time | Optional bounded mainnet context for owner and contact. Tested populated trades using a public trading address and empty rows using a separate sample. Asset links open inspection using exact mints. |
| `/onchain/wallets/{wallet}/balances?networks=solana` wallet, network, mint, balance | Optional mainnet holdings sample with a wallet/network check; local labels stay in the browser. The earlier HTTP 400 was caused by a missing required network parameter. |
| `/onchain/wallets/{wallet}/pnl?networks=solana` wallet and token PnL fields | HTTP 200 with the required network. Deferred for lack of a defined consumer-protection use. |
| `wss://stream.coingecko.com/v1` channel `CGSimplePrice` SOL/USD observation | Standalone observer consumes timestamped ticks with reconnect and REST fallback. Persistent hosted operation is open. |

`src/lib/market.ts` owns market calls and normalization, `src/components/market-panels.tsx` and `asset-safety.tsx` present asset evidence, and `recipient-context.tsx` presents network-separated observations. Missing voluntary evidence shows an unavailable or empty-sample state. The Jupiter comparison uses exact input units and the observed USD reference for output USDC. The two token references must be valid and retrieved within two minutes of the quote. Provider retrieval time is shown when no source timestamp is provided. [Wallet balances](https://docs.coingecko.com/reference/wallet-token-balances) · [Pool filters](https://docs.coingecko.com/reference/pools-megafilter)

The public history view now maps the supported `days=1`, `days=7` and `days=30` presets to CoinGecko’s native SOL market-chart endpoint. Same-page chart and calculator components share a one-minute REST quote refresh. Chart history has a separate five-minute refresh and stale-data display. These public reads do not produce payment attestations.
