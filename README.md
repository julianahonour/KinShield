# KinShield

**Protect your loved ones before their money reaches a scammer.**

A protected crypto account on Solana that helps families set spending limits, review unusual payments with someone they trust, and make informed decisions using independent market intelligence from CoinGecko.

**CoinGecko API × Superteam — Long Tail Solana Hackathon | Consumer Apps**

[![Live application](https://img.shields.io/badge/Live_app-KinShield-245743?style=flat-square)](https://kinshield-khaki.vercel.app/) [![Solana devnet](https://img.shields.io/badge/Solana-Devnet-7655CA?style=flat-square)](https://explorer.solana.com/address/C9nBhqezbcGNpyvuatn81NJGDVnYPYsKW5M5edFFDSzx?cluster=devnet) [![CI](https://github.com/julianahonour/KinShield/actions/workflows/verify.yml/badge.svg)](https://github.com/julianahonour/KinShield/actions/workflows/verify.yml) [![MIT License](https://img.shields.io/badge/License-MIT-lightgrey?style=flat-square)](LICENSE)

[**Launch KinShield**](https://kinshield-khaki.vercel.app/) · [**Watch / download the 2:50 demo**](https://github.com/julianahonour/KinShield/releases/tag/kinshield-demo-2026) · [**Inspect transaction evidence**](https://kinshield-khaki.vercel.app/evidence) · [**Technical architecture**](docs/ARCHITECTURE.md)

[![KinShield's live family protection interface](evidence/screenshots/restored/hero-desktop.webp)](https://kinshield-khaki.vercel.app/)

> **Devnet release:** Use test SOL only. The program is experimental and has not undergone an independent security audit. KinShield reduces certain payment risks; it cannot identify every scam or guarantee protection from financial loss.

## The problem

A payment can be cryptographically valid and still result from a manipulated decision. A scammer may persuade someone to send money urgently, impersonate a relative or misrepresent an investment. Once a conventional crypto transfer settles, reversing it is generally not possible.

KinShield moves the opportunity to intervene **before settlement**, without handing control of the owner's funds to another person.

Imagine an owner with a $50 routine spending limit preparing a $200 SOL payment. Rather than relying on a warning they can dismiss, KinShield's optional market-aware policy can require a trusted contact to review the exact payment and a configured waiting period to elapse. The owner must still authorize the final transfer.

## What makes KinShield different

- **Market-aware rules, not just fixed token amounts.** Optional USD thresholds use live CoinGecko reference prices alongside native SOL rules.
- **Consent, not third-party custody.** A trusted contact can approve or decline a specific request, but cannot independently withdraw the owner's money.
- **Enforcement, not just advice.** A custom Rust program on Solana verifies applicable policy, signatures, timing and assessment evidence before protected funds can settle.
- **Fresh decisions when markets move.** A material reassessment can invalidate an earlier approval and restart the configured waiting period.
- **Designed for real people.** Plain-language payment explanations, large-text mode, native speech and a mobile-friendly interface make protection easier to understand.

## Explore the product in 60 seconds

| Experience | What to try |
| --- | --- |
| [Check a payment](https://kinshield-khaki.vercel.app/) | Enter a SOL amount and USD limit; see how the current CoinGecko reference changes the explanation. |
| Asset inspection | Inspect an exact Solana mint, including liquidity, market activity, holder evidence and mint authorities. No wallet required for read-only inspection. |
| Protected account | Connect a devnet wallet, configure personal limits and optionally establish a trusted contact. Use test SOL only. |
| Contact review | With a second eligible wallet, inspect the exact request and approve or decline it. |
| [Evidence](https://kinshield-khaki.vercel.app/evidence) | Inspect recorded payment outcomes and the corresponding devnet receipts. |
| [Official demo](https://github.com/julianahonour/KinShield/releases/tag/kinshield-demo-2026) | Watch the complete product walkthrough with English captions. |

## From payment intent to settlement

1. **Set the rules.** The owner selects spending limits, trusted-contact settings and optional market-aware protection.
2. **Check the payment.** KinShield explains the intended recipient, amount, current reference value and applicable review requirements.
3. **Prepare the exact request.** A time-limited assessment signed by KinShield binds the relevant payment and policy information. The application simulates the transaction before requesting a wallet signature.
4. **Review when required.** An eligible trusted contact approves or declines that specific request. The waiting period starts at request creation or applicable material reassessment, not necessarily at approval.
5. **Reassess and settle.** Where applicable, fresh market evidence is required. Material changes can require renewed review. The owner signs the final settlement; Solana enforces the supported rules.

## CoinGecko is part of the protection mechanism

CoinGecko is not merely a chart provider for KinShield. Its market reference is an input to the optional USD spending policy, while its long-tail data helps consumers understand unfamiliar assets.

| Integration | Product purpose |
| --- | --- |
| Authenticated SOL/USD reference | Independent reference valuation and optional USD spending limits. |
| Price history | Show how the value of a payment can change over time. |
| Exact-mint token and pool data | Inspect the intended asset rather than relying on a ticker symbol. |
| Liquidity, recent trades and OHLCV | Explain market activity and the limits of quoted valuations. |
| Holder data and holder-count history | Provide available ownership context without presenting holder-count history as historical concentration. |
| Market discovery and recipient context | Surface supported assets and sampled market activity, with mainnet context distinguished from devnet payment activity. |
| REST observations and standalone WebSocket observer | Observe pending payments and market changes; scheduled hosting uses periodic REST scans. |

The server keeps the Analyst API credential private. CoinGecko provides the reference data; **KinShield, not CoinGecko, signs the assessment**. The Solana program validates the owner-configured verifier and freshness of the signed evidence. Stale or unavailable information is explicitly identified.

Jupiter read-only conversion estimates complement CoinGecko reference values by showing route-dependent output and minimum amounts. They are not executed swaps.

[API capability and attribution matrix](docs/API_CAPABILITIES.md) · [Market-aware protection](docs/MARKET_PROTECTION.md) · [Attestation protocol](docs/ATTESTATION_PROTOCOL.md)

## Solana enforcement and architecture

```mermaid
flowchart TD
    O[Owner wallet] --> W[KinShield application]
    T[Trusted contact wallet] --> W
    C[CoinGecko API] --> A[Server market adapter]
    A --> K[KinShield assessment signer]
    K --> W
    W -->|Wallet signatures and applicable assessment| S[Solana Rust program]
    S --> V[Program-owned SOL vault]
    S --> P[Versioned policy and exact payment request]
    G[Scheduled GitHub Actions observer] --> C
    G -->|Read pending accounts| S
    G --> N[(Neon PostgreSQL)]
    N -->|Wallet-authorized observation reads| W
```

The on-chain program enforces the owner signature, trusted review when required, routine allowance, cancellation, expiry and delayed owner return. Optional USD policy checks use integer arithmetic and a fresh, verifier-bound assessment. The original lamport rules remain in force.

| Component | Technology |
| --- | --- |
| User interface | Next.js, React, TypeScript, Wallet Standard |
| Payment enforcement | Native Rust program on Solana devnet |
| Market intelligence | CoinGecko Analyst API |
| Read-only conversion estimates | Jupiter |
| Hosted observations | GitHub Actions, Neon PostgreSQL |
| Web hosting | Vercel |

**Devnet program:** [`C9nBhqezbcGNpyvuatn81NJGDVnYPYsKW5M5edFFDSzx`](https://explorer.solana.com/address/C9nBhqezbcGNpyvuatn81NJGDVnYPYsKW5M5edFFDSzx?cluster=devnet)

## Proof, not promises

The project includes signed public devnet receipts, controlled runtime tests, hosted browser checks and operational monitoring evidence. These are kept distinct so that a simulation is never presented as a finalized public transaction.

| Verification | Recorded result |
| --- | --- |
| Baseline and adaptive devnet proof sets | 24 baseline cases and 14 adaptive transactions, including recorded rejections |
| Solana runtime regression suites | 47 baseline + 50 adaptive checks |
| Hosted two-wallet acceptance | Separate owner and contact identities; approved settlement, decline and cancellation |
| Final unit suite | 19 tests passed in the monitoring delivery report |
| Final CI | Web and program jobs passed; [workflow history](https://github.com/julianahonour/KinShield/actions) |
| Accessibility | Large-text and speech controls tested; audible listen, stop and replay manually verified by the project owner |
| Release hardening | 13 agreed external-review corrections addressed; [acceptance report](docs/PRE_DEMO_REVIEW.md) |

### A real protected settlement

The hosted two-wallet verification recorded a successful **0.002 SOL** test payment. The recipient balance increased from 0.0008 SOL to 0.0028 SOL, and protected spendable balance decreased from 0.004 SOL to 0.002 SOL. Separate declined and cancelled requests left the recipient balance unchanged.

[Inspect the finalized settlement on Solana Explorer](https://explorer.solana.com/tx/3EKxVmSm37YpQq7dKNGCPG7hUvKEVQwwwDtbBoWYQmcFZj4tAJXUjwsw1yQtjoTw28WqXPcBpLuNL1sqmydKvZRh?cluster=devnet) · [Hosted receipt set](evidence/hosted-adaptive-restored.json) · [Evidence methodology](evidence/README.md)

### Browser-independent monitoring

The hosted observer discovers pending devnet requests, obtains CoinGecko REST observations and persists deduplicated records in Neon. Owner and eligible trusted-contact access is wallet-authorized. Verification rejected unrelated wallets, replayed signatures and access to cancelled requests.

Automatic GitHub Actions execution has succeeded: [first scheduled run](https://github.com/julianahonour/KinShield/actions/runs/49502213645) · [second scheduled run](https://github.com/julianahonour/KinShield/actions/runs/49519021588).

The intended interval is 15 minutes, but the scheduler has exhibited longer gaps. Monitoring reports stale data when appropriate; it is not a guaranteed real-time alert service. Mandatory fresh pre-settlement assessment for applicable USD-protected payments remains independent of background monitoring.

[Monitoring workflow](.github/workflows/monitor.yml) · [Deployment and operational documentation](docs/DEPLOYMENT.md)

## Run locally

Requirements: Node 22.18+ and npm for the application; use the compatible Solana/Rust/SBF toolchain documented in [deployment instructions](docs/DEPLOYMENT.md) for local program builds. The hosted observer uses Node 24.

```sh
git clone https://github.com/julianahonour/KinShield.git
cd KinShield
npm ci
cp .env.example .env.local
npm run dev
```

Open [localhost:3000](http://localhost:3000). For local signed workflows, build the program and start the validator in a separate terminal:

```sh
cargo build-sbf --manifest-path program/Cargo.toml -- --locked
bash scripts/local-validator.sh
```

Set `NEXT_PUBLIC_KINSHIELD_NETWORK=local` and `NEXT_PUBLIC_KINSHIELD_PROGRAM_ID=6xorMR7yNcc7atYUgyaMoGiWdXiEB8AThbsX4Asv76ZQ` in the ignored local environment file.

Optional USD protection requires a server-side `COINGECKO_PRO_API_KEY` and a **separate local-only** `KINSHIELD_ASSESSMENT_SIGNER` containing a base64-encoded 64-byte Ed25519 keypair. Never commit credentials or reuse a real-funds wallet key. Without an assessment key, the original SOL-only rules and supported public reference views remain available. See [deployment instructions](docs/DEPLOYMENT.md) for configuration details.

## Reproduce the tests

```sh
npm test
npm run typecheck
npm run test:program
npm run test:adaptive
npm run build
npx playwright install chromium
npm run test:browser -- tests/browser/public.spec.ts
```

For signed browser tests, start a configured local validator and use:

```sh
KINSHIELD_BROWSER_WALLETS=1 npm run test:browser -- tests/browser/wallet.spec.ts
```

[Test matrix](docs/TEST_MATRIX.md) · [Acceptance record](docs/PRE_DEMO_REVIEW.md) · [Evidence and reproduction instructions](evidence/README.md)

## Security and release boundaries

- Native test SOL is the only protected settlement asset. USDC, HNT and other supported SPL assets are inspection-only.
- Trusted contacts cannot independently withdraw protected funds. Owner-controlled policy changes follow the applicable delay.
- Delayed owner return requires the original owner wallet signature; lost-key recovery is unavailable.
- Transfers outside the protected vault, including bank and exchange activity, are outside program enforcement.
- Blockchain addresses and amounts are public. Asset warnings and market signals do not constitute a fraud verdict.
- Background observations are advisory, may be stale, and do not guarantee external push, SMS or email delivery.
- The devnet program has an upgrade authority and has not undergone an independent security audit. Do not use real funds.

[Security model](docs/SECURITY.md) · [Threat model](docs/THREAT_MODEL.md) · [Attestation protocol](docs/ATTESTATION_PROTOCOL.md)

## What's next

KinShield's next steps are consumer usability research with families and wallet providers, improved monitoring reliability, and independent program security review before any real-funds release. Additional custody assets and recovery mechanisms require separate design and verification.

Potential distribution through wallet providers and optional subscription services are business hypotheses, not demonstrated traction or revenue.

---

Built for the **CoinGecko API × Superteam Long Tail Solana Hackathon — Consumer Apps**.

[Live application](https://kinshield-khaki.vercel.app/) · [Official demo MP4](https://github.com/julianahonour/KinShield/releases/download/kinshield-demo-2026/KinShield-Official-Demo-Release.mp4) · [English subtitles](https://github.com/julianahonour/KinShield/releases/download/kinshield-demo-2026/KinShield-English.srt) · [MIT License](LICENSE)
