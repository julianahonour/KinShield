# Architecture

A Solana program owns each vault and its request accounts. The web application shows the reviewed details, simulates the exact transaction and submits the message signed by the wallet. The CoinGecko adapter supplies independent market data. For owners who enable USD protection, a dedicated verifier signs short-lived evidence that Solana validates before the request can settle.

```mermaid
flowchart LR
    Owner --> Web
    Contact --> Web
    Web -->|Wallet-signed instructions| Solana
    Solana --> Vault
    Vault --> Request
    Web -->|Exact asset or mint| Market
    Market --> CoinGecko
    Market -->|Authenticated evidence| Web
```

## Solana state

One vault PDA per owner, derived from `vault` and their public key. Native SOL held above the rent reserve is spendable. Public keys, integer limits and timestamps are recorded in vault state. Request PDAs are derived from `request`, the vault address and a monotonically increasing little-endian u64 ID. A request binds native SOL, the amount, recipient, policy version, review requirement, creation time, earliest execution and expiry.

The owner submits and settles. The nominated contact accepts for a specific policy version and can then approve or decline eligible pending requests. The owner can cancel pending and approved requests. Seven-day expiry and policy changes invalidate settlement under an old request. Executed, declined and cancelled requests are terminal. Cooling-off and expiry are derived from clock comparisons.

A same-day cumulative allowance limits routine payments at execution. The allowance applies to a single known recipient and resets on UTC day boundaries. Approved exceptions draw from the same balance and do not use the routine allowance. Payment requests do not reserve balances. The owner can schedule and apply policy changes after 48 hours. The owner can also schedule a 48-hour withdrawal of an exact sum back to the owner wallet via a dedicated instruction.

The assessment key attests to specific observations and cannot act as a transaction or spending signer. The optional market layout extends existing account prefixes. A legacy vault can opt in through the delayed policy path. New market requests store initial and current valuation, market timestamp, evidence digest and generation. The owner exit requires only the configured owner, waiting period and exact withdrawal amount. [Protocol](ATTESTATION_PROTOCOL.md)

The public payment calculator compares a current CoinGecko price to a visitor-entered USD limit using integer arithmetic. The protected payment path continues to use the authenticated assessment service and Solana program. A standalone observer reuses the program decoders with read-only devnet RPC, observes fresh SOL prices through CoinGecko WebSocket or REST, and preserves a local journal. The watcher never records an assessment on chain. The exact-mint inspector has a separate mainnet Jupiter quote endpoint with no transaction path. [Monitoring operations](DEPLOYMENT.md)
