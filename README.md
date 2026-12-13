# KinShield

**Protect your loved ones before their money reaches a scammer.**

A technically valid payment can still start with a manipulated decision. KinShield lets people set their own limits for SOL held in a protected account. Payments outside those rules need a trusted person's review. Only the owner can sign to send the money.

![KinShield's public web application, with a clearly labeled illustrated payment review](evidence/screenshots/home.webp)

## Try it

The homepage walkthrough requires no wallet and uses illustrative inputs. The proof page shows actual program outcomes. The asset inspector looks up exact Solana mint addresses, sources market data and shows the token program and authorities. The protected account and contact workspaces use test SOL.

- [Payment walkthrough screenshot](evidence/screenshots/walkthrough.webp)
- [Exact-mint inspector screenshot](evidence/screenshots/market.webp)
- [Evidence and reproduction steps](evidence/README.md)

## How CoinGecko API is used

The payment review shows a server-sourced SOL reference value, unit quote, source and update time. The mint inspector uses exact addresses for price, pool reserves and trading activity. Pool discovery and selected-pool history provide context for long-tail assets. The API adapter reports missing or aging data and uses a bounded cache and request budget. The Analyst credential passed ten read-only checks. [Capability verification](docs/API_CAPABILITIES.md)

## How Solana is used

A native Rust program owns the vault. A payment account binds the amount, recipient, owner vault, policy version and execution time. Solana enforces the owner's signature, trusted review where indicated, the routine allowance, cancellation, expiry and a delayed owner return. The contact can approve or decline one exact request. The owner retains final settlement authority. CoinGecko's USD estimate is market context. The on-chain policy uses lamports. [Architecture](docs/ARCHITECTURE.md)

```mermaid
flowchart LR
  O[Owner wallet] --> W[KinShield review]
  T[Trusted contact wallet] --> W
  W --> M[Server market adapter]
  M --> C[CoinGecko]
  W -->|Explicit wallet signature| S[Solana]
  S --> V[Program-owned vault]
  V --> P[Versioned requests and policy]
```

## Run locally

Use Node 22.18+ and npm. For the local program, use the Agave 2.3.13 CLI, Rust 1.89 and SBF platform-tools v1.48. Run these commands in separate terminals as indicated.

```sh
npm ci
cp .env.example .env.local
cargo build-sbf --manifest-path program/Cargo.toml -- --locked
bash scripts/local-validator.sh
```

For the wallet workflow, set `NEXT_PUBLIC_KINSHIELD_NETWORK=local` and `NEXT_PUBLIC_KINSHIELD_PROGRAM_ID=6xorMR7yNcc7atYUgyaMoGiWdXiEB8AThbsX4Asv76ZQ` in `.env.local`. Optionally configure `COINGECKO_PRO_API_KEY` in that file. Keep keys out of source control. Development without a key uses the public data sources documented in the API guide.

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000). Choose a wallet that supports the configured test network. [Owner and contact workflow instructions](docs/DEPLOYMENT.md)

## Verification

```sh
npm test
npm run typecheck
npm run test:program
npm run build
npx playwright install chromium
npm run test:browser -- tests/browser/public.spec.ts
```

Start a local validator against a build configured for local wallet signing, then run `KINSHIELD_BROWSER_WALLETS=1 npm run test:browser -- tests/browser/wallet.spec.ts`. The local runtime verified 47 operations. The original validator run recorded 17 confirmed transactions, including deliberate policy rejections. See the [test matrix](docs/TEST_MATRIX.md) and [implementation checkpoint](docs/IMPLEMENTATION_STATUS.md) for current results and release status.

## Security and scope

Use test SOL. The experimental program has no independent audit. The current spending path supports native SOL. SPL mints such as USDC and HNT are available for inspection. Transfers outside the protected vault, including bank and exchange activity, are outside its enforcement. Blockchain addresses and amounts are public, and losing access to the owner wallet prevents the supported return path. [Security model](docs/SECURITY.md) · [Threat model](docs/THREAT_MODEL.md)

KinShield is an entry for Long Tail Consumer Apps. Subscription pricing and distribution through wallet providers are hypotheses for user research. Source code is released under the [MIT License](LICENSE). [Data attribution and sources](docs/API_CAPABILITIES.md)
