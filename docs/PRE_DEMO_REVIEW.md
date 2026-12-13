# Pre-demo product review

KinShield is available for devnet test funds. Public URL and deployment verification are recorded below after inspection. Promotional production requires explicit product acceptance.

## Product access

| Item | Value |
| --- | --- |
| Source | [julianahonour/KinShield](https://github.com/julianahonour/KinShield/tree/development/adaptive-protection) |
| Local browser | [http://localhost:3000](http://localhost:3000) after `npm run dev` |
| Public network | Solana devnet |
| Public program | `C9nBhqezbcGNpyvuatn81NJGDVnYPYsKW5M5edFFDSzx` |
| Local setup and roles | [Deployment runbook](DEPLOYMENT.md) |
| Program receipt and costs | [Finalized deployment](../evidence/devnet-deployment.json) |

## Original feature checks

| Feature | Implementation and evidence | Limitation |
| --- | --- | --- |
| Plain-language explanations | `src/lib/assessment.ts`, owner and contact workspaces. Payment review, explanation and status browser flows. | Explanations cover supported vault transactions. |
| Suspicious asset indicators | `src/lib/market.ts`, `src/components/asset-safety.tsx`. Exact mint, Solana authorities, canonical USDC and HNT references and genuine holder evidence. | Metadata or holder labels can be incomplete. No fraud verdict. |
| User-defined limits | `program/src/lib.rs`, `program/src/market.rs`. Runtime and devnet record routine and reviewed settlements. | Lamport settings apply to native SOL. USD applies when explicitly enabled. |
| Trusted approval | `src/components/contact.tsx`. Distinct role consent, exact request approval and unauthorized rejection in both receipt sets. | Contact decisions depend on the nominated wallet. |
| Waiting period | `program/src/lib.rs`. Controlled clock, signed devnet early rejection, later settlement and market-generation reset. | Client countdown is informational. The Solana clock determines eligibility. |
| Independent valuation | CoinGecko simple price plus exact-mint market data through server routes. Authenticated USD reference is used in recorded on-chain protection decisions. | A reference and tracked liquidity do not guarantee conversion proceeds. |
| Pre-sign simulation | `src/lib/transactions.ts`, wallet authorization and signed receipt cases. Solana simulates the exact instruction list before a wallet is prompted. | RPC and chain state can change after simulation. |
| Accessible UI and speech | Design tokens, large-text toggle, keyboard walkthrough, browser WCAG smoke tests and simulated speech controls. | OS-native audible speech needs manual confirmation on a supported device. |

## Adaptive integration checks

| Feature | Verified scope and boundary |
| --- | --- |
| Adaptive protection and USD safeguards | 14 signed adaptive RPC cases with live prices on both local v3 and devnet. An above-USD-limit payment within its SOL limit required trusted approval. EUR, GBP and NGN remain display currencies. |
| Authenticated attestations and authorization | Rust precompile inspection, canonical payload, signed price, expiry, domain, owner, exact amount, recipient and request validation. [50 controlled cases](../evidence/local-adaptive-runtime.json). |
| Long-tail safety | Exact-mint identity, pool reserves and age, trading, holder concentration and history, on-chain mint authority, and clear read-only status. [API outputs](../evidence/coingecko-adaptive-capabilities.json). |
| Purchasing power | A proposed quantity yields a reference value and share of reported pool reserves. Executable conversion and swaps are outside the supported path. |
| Pending reassessment | Visible workspaces poll chain and display updated prices. An explicit record transaction commits an applicable assessment. Final settlement independently requires a fresh attestation. No background worker or push notification is deployed. |
| Material change and renewed approval | Controlled-price runtime evidence shows generation bump, stale-approval rejection, restarted wait, and exact settlement after a renewed review. The movement itself is a controlled fixture. |
| Recipient context | An opt-in query checks bounded test-cluster RPC activity and the CoinGecko mainnet transfer sample. It makes no real-world identity claim. |
| WebSocket | A live Analyst SOL tick was observed in the capability runner. Application monitoring uses bounded REST. |
| API or signing failure | Signed program tests show missing, invalid and expired evidence blocks settlement. A quote error produces no server signature. The owner’s delayed exit does not depend on the service. |
| Key replacement and exit | The owner can schedule an authenticated delayed policy change or return. A compromised verifier can misstate market data and cannot sign owner settlement or replace required contact approval. |

## Evidence and operational limits

- [Original runtime](../evidence/local-runtime.json), [adaptive runtime](../evidence/local-adaptive-runtime.json) and [local v3 live-price RPC](../evidence/local-v3-adaptive-rpc.json) are local proof.
- [Original devnet receipts](../evidence/devnet.json) and [adaptive devnet receipts](../evidence/devnet-adaptive.json) include confirmed transfers and recorded program rejections.
- Initial devnet upload and deployment spent 0.304044975 test SOL. Program and ProgramData rent account for 0.303419975 SOL of that total. [Deployment record](../evidence/devnet-deployment.json).
- [API capabilities](API_CAPABILITIES.md) distinguish what was called from what the product uses. The signer, provider and chain have distinct trust responsibilities. [Protocol](ATTESTATION_PROTOCOL.md).
- The npm audit returned zero findings after the Jayson correction. Audit results are limited to the queried advisories. The program retains a devnet upgrade authority and has no independent security audit.

## Manual audio and accessibility procedure

Use a Chromium or Safari session with an installed local voice and active sound output. Open the home walkthrough, use Tab to reach **Listen to explanation**, and activate it. Confirm the explanation is audible and corresponds to the selected route. Use **Stop playback** and **Replay explanation**. Resize to phone width, turn on large text, and complete the same actions with keyboard or device accessibility controls. Automatic tests stub the speech API and do not confirm audible output.

Commercial hypotheses, participant interviews, background monitoring and production-grade key custody remain unvalidated. The product runs on devnet. Demo production remains gated.
