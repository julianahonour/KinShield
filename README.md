# KinShield

**Protect your loved ones before their money reaches a scammer.**

A technically valid payment can still start with a manipulated decision. KinShield lets families set SOL limits and an optional USD reference limit for a protected account. When a payment crosses those rules, a trusted contact reviews the exact request. The owner signs to send.

![KinShield's public web application, with a clearly labeled illustrated payment review](evidence/screenshots/hosted-home.webp)

## Try it

The [public app](https://kinshield-khaki.vercel.app) uses Solana devnet for all signed workflows. The homepage walkthrough requires no wallet and uses illustrative inputs. The proof page shows actual program outcomes. The asset inspector looks up exact Solana mint addresses, sources market data and shows the token program and authorities. The protected account and contact workspaces use test SOL.

- [Payment walkthrough screenshot](evidence/screenshots/walkthrough.webp)
- [Market threshold walkthrough screenshot](evidence/screenshots/adaptive.webp)
- [Exact-mint inspector screenshot](evidence/screenshots/market.webp)
- [Evidence and reproduction steps](evidence/README.md)

## How CoinGecko API is used

CoinGecko’s authenticated SOL/USD reference feeds a time-limited KinShield attestation that drives the market-policy decision. The mint inspector uses exact addresses for liquidity, price and holder evidence, recent trades and history. The API adapter reports stale or unavailable information. Twenty live REST capability checks and a WebSocket tick were verified. [Capability verification](docs/API_CAPABILITIES.md)

## How Solana is used

A native Rust program owns the vault. A payment account binds the amount, recipient, owner vault, policy version and execution time. Solana enforces the owner's signature, trusted review where indicated, the routine allowance, cancellation, expiry and a delayed owner return. The contact can approve or decline one exact request. The owner retains final settlement authority. Lamport rules continue to apply. For optional USD protection, the program validates the owner-pinned verifier, checks a fresh reference price and computes the threshold with integers. Material changes require a new review. [Architecture](docs/ARCHITECTURE.md)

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

For the wallet workflow, set `NEXT_PUBLIC_KINSHIELD_NETWORK=local` and `NEXT_PUBLIC_KINSHIELD_PROGRAM_ID=6xorMR7yNcc7atYUgyaMoGiWdXiEB8AThbsX4Asv76ZQ` in `.env.local`. For optional USD protection, configure `COINGECKO_PRO_API_KEY` and a separate local-only `KINSHIELD_ASSESSMENT_SIGNER` containing the base64 encoding of a 64-byte Ed25519 keypair. Keep both server-side in the ignored local environment. Development without the key supports the public reference views and the original SOL-only rules.

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000). Choose a wallet that supports the configured test network. [Owner and contact workflow instructions](docs/DEPLOYMENT.md)

## Verification

```sh
npm test
npm run typecheck
npm run test:program
npm run test:adaptive
npm run build
npx playwright install chromium
npm run test:browser -- tests/browser/public.spec.ts
```

Start a local validator against a build configured for local wallet signing, then run `KINSHIELD_BROWSER_WALLETS=1 npm run test:browser -- tests/browser/wallet.spec.ts`. The local runtime passed 47 baseline and 50 adaptive checks. Public devnet evidence includes 24 baseline cases and 14 adaptive transactions, including recorded policy rejections. See the [test matrix](docs/TEST_MATRIX.md) and [implementation checkpoint](docs/IMPLEMENTATION_STATUS.md) for current results and release status.

## Security and scope

Use test SOL. The experimental program has no independent audit. The current spending path supports native SOL. SPL mints such as USDC and HNT are available for inspection. Transfers outside the protected vault, including bank and exchange activity, are outside its enforcement. Blockchain addresses and amounts are public, and losing access to the owner wallet prevents the supported return path. [Security model](docs/SECURITY.md) · [Threat model](docs/THREAT_MODEL.md) · [Attestation protocol](docs/ATTESTATION_PROTOCOL.md)

KinShield is an entry for Long Tail Consumer Apps. Subscription pricing and distribution through wallet providers are hypotheses for user research. Source code is released under the [MIT License](LICENSE). [Data attribution and sources](docs/API_CAPABILITIES.md)
