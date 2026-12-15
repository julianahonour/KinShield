## Scheduled monitoring update · 15 December 2026

Deployment dpl_7GJV6eoDXyvKmwYHwjkeMtevtouK serves 5dd87c9. [CI](https://github.com/julianahonour/KinShield/actions/runs/49473850793) passed. [A second successful runner](https://github.com/julianahonour/KinShield/actions/runs/49473863955) restored three requests and three events from Neon and retained three after a REST refresh. [A later scan](https://github.com/julianahonour/KinShield/actions/runs/49475620969) discovered the fourth [devnet test request](https://explorer.solana.com/tx/5BtGXbJmte1Syc5FBGi45Jd1WPC2mw83kwn7AT58ABZYsCJQYH64qbBKFjMgApt1JCyu45Eg5dzFvxtdw4gMQ8To?cluster=devnet). Production signed reads returned HTTP 200 and one scoped expiry event for owner and contact. Unrelated and replayed requests returned 403. These runs used manual dispatch. [Check automatic runs separately](https://github.com/julianahonour/KinShield/actions/workflows/monitor.yml?query=event%3Aschedule). [Operations](DEPLOYMENT.md#scheduled-background-monitoring). Earlier gateway deployment notes are historical.

# Pre-demo product review

KinShield is available for devnet test funds. The original and adaptive Solana mechanisms have signed public evidence. The restored release has a completed hosted adaptive settlement, decline and cancellation using separate devnet wallets. Promotional production requires explicit product acceptance.

## Product access

| Item | Value |
| --- | --- |
| Public application | [kinshield-khaki.vercel.app](https://kinshield-khaki.vercel.app) |
| Vercel deployment | `dpl_FdU9UsQwA2KXT7b9usajeqTfvQCA` |
| Deployed source | `c5463da01a26b002d9039411af62d5878deddd04` |
| Source | [julianahonour/KinShield](https://github.com/julianahonour/KinShield) |
| Staged URL | [Vercel candidate](https://kinshield-jg1k2pr3n-sopskistars-projects.vercel.app) (Vercel access required) |
| Local browser | [http://127.0.0.1:3000](http://127.0.0.1:3000) after local startup |
| Local startup | Configure the test environment and start the validator, then run `npm run dev -- --hostname 127.0.0.1 --port 3000` |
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
| Accessible UI and speech | Design tokens, large-text toggle, keyboard receipt replay, browser WCAG smoke tests and simulated speech controls. | OS-native audible speech needs manual confirmation on a supported device. |

## Adaptive integration checks

| Feature | Verified scope and boundary |
| --- | --- |
| Adaptive protection and USD safeguards | 14 signed adaptive RPC cases with live prices on both local v3 and devnet. An above-USD-limit payment within its SOL limit required trusted approval. EUR, GBP and NGN remain display currencies. |
| Authenticated attestations and authorization | Rust precompile inspection, canonical payload, signed price, expiry, domain, owner, exact amount, recipient and request validation. [50 controlled cases](../evidence/local-adaptive-runtime.json). |
| Long-tail safety | Exact-mint identity, pool reserves and age, trading, holder concentration and history, on-chain mint authority, and clear read-only status. [API outputs](../evidence/coingecko-adaptive-capabilities.json). |
| Purchasing power | A proposed quantity yields a reference value and share of reported pool reserves. An eligible mint can also show a separate mainnet Jupiter conversion estimate. The inspector cannot execute a swap. |
| Pending reassessment | Visible workspaces poll chain and display updated prices. An explicit record transaction commits an applicable assessment. Final settlement independently requires a fresh attestation. No background worker or push notification is deployed. |
| Material change and renewed approval | Controlled-price runtime evidence shows generation bump, stale-approval rejection, restarted wait, and exact settlement after a renewed review. The movement itself is a controlled fixture. |
| Recipient context | An opt-in query checks bounded test-cluster RPC activity and the CoinGecko mainnet transfer sample. It makes no real-world identity claim. |
| WebSocket | A local read-only observer recorded live SOL ticks in its journal with separate REST fallback. Hosted payment refresh uses REST. |
| API or signing failure | Signed program tests show missing, invalid and expired evidence blocks settlement. A quote error produces no server signature. The owner’s delayed exit does not depend on the service. |
| Key replacement and exit | The owner can schedule an authenticated delayed policy change or return. A compromised verifier can misstate market data and cannot sign owner settlement or replace required contact approval. |

## Evidence and operational limits

- [Original runtime regression](../evidence/local-regression-runtime.json), [adaptive runtime](../evidence/local-adaptive-runtime.json) and [local v3 live-price RPC](../evidence/local-v3-adaptive-rpc.json) are local proof.
- [Original devnet receipts](../evidence/devnet.json) and [adaptive devnet receipts](../evidence/devnet-adaptive.json) include confirmed transfers and recorded program rejections.
- Initial devnet upload and deployment spent 0.304044975 test SOL. The dedicated payer had 0.0120987 devnet SOL at finalized slot `532659465` after the proof and browser attempts. Program and ProgramData rent account for 0.303419975 SOL of that total. [Deployment record](../evidence/devnet-deployment.json).
- [API capabilities](API_CAPABILITIES.md) distinguish what was called from what the product uses. The signer, provider and chain have distinct trust responsibilities. [Protocol](ATTESTATION_PROTOCOL.md).
- The npm audit returned zero findings after the Jayson correction. Audit results are limited to the queried advisories. The program retains a devnet upgrade authority and has no independent security audit.

## Manual audio and accessibility procedure

Use a Chromium or Safari session with an installed local English voice and active sound output. Open **Check a payment**, use Tab to reach **Listen to explanation**, and activate it. Confirm the explanation is audible and describes the payment threshold check. Use **Stop playback** and **Replay explanation**. Resize to phone width, turn on large text, and complete the same actions with keyboard or device accessibility controls. Automatic tests stub the speech API and do not confirm audible output.

Commercial hypotheses, participant interviews, background monitoring and production-grade key custody remain unvalidated. The product runs on devnet. Demo production remains gated.

## Hosted verification and acceptance status

The latest production deployment is linked in the release record. The [previous hosted deployment record](../evidence/hosted-deployment.json) documents the baseline. The production HTTP and credential checks cover the public routes, market endpoints, current signer configuration and served JavaScript. The [hosted attestation check](../evidence/hosted-attestation.json) independently verified the Ed25519 signature and binding to the exact amount. The previous release used a different public walkthrough. The reconstruction evidence measures the scroll-linked receipt replay and restores access to every recorded stage via explicit controls. [HTTP evidence](../evidence/hosted-web.json) · [Motion evidence](../evidence/hosted-motion.json) · [Browser acceptance](../evidence/browser-acceptance.json) · [RPC fallback checks](../evidence/hosted-devnet-rpc.json)

Ten unit tests, 47 original runtime checks and 50 adaptive runtime checks passed. Seven public Chromium cases passed before the contrast-only refinement. The WCAG smoke suite then passed on the exact published release with the contrast correction. [GitHub verification run](https://github.com/julianahonour/KinShield/actions/runs/49125317774).

The local browser completed owner setup, an assessment outage, contact consent, a USD escalation, unchanged refresh and exact settlement. Hosted signed browser attempts reached protected account setup and contact approval. Public RPC timeouts and rate limits interrupted completion. The application retries the same signed bytes and can use a bounded same-origin devnet RPC fallback. The payer balance is below a fresh hosted test allocation and a devnet airdrop request returned HTTP 410. The [signed devnet evidence](../evidence/devnet-adaptive.json) independently covers the on-chain market, approval, cooling-off and settlement cases. That earlier hosted workflow stopped before settlement. The resumed hosted result is documented in the restored release section.

Additional work includes manual audible playback and evaluation with target households. The optional observer needs a persistent host and alert delivery configuration to support hosted background monitoring. Mainnet and SPL custody are outside this devnet release. No final product approval has been requested.

## Historical reconstruction checkpoint

[Design reference analysis](DESIGN_REFERENCE_ANALYSIS.md) records the observed Chromium reference frames, layout measurements and component mappings. The landing page now shows a public devnet receipt replay and a read-only threshold check using CoinGecko SOL prices. Devnet receipt links and actual pre-sign transaction simulation remain available. The review and owner interfaces share the new visual system and their signing paths are unchanged.

The dedicated payer `H6RBwQLbgEw38vUUG7y7JkCxVZ3hSd91BDDGRZQPkY8k` had **0.0120987 devnet SOL** at finalized slot 532679525. One run of the existing original browser suite requires 0.108005 SOL in upfront payouts and a 5,000-lamport transaction fee included in that total. The adaptive suite requires 0.039005 SOL on the same basis. The shortfall is **0.0269063 devnet SOL** for the adaptive suite alone or **0.1349113 devnet SOL** for both existing suites at a 5,000-lamport funding fee each. Use a Solana devnet faucet or devnet faucet-funded wallet and confirm the balance before running either suite. The browser suite still uses the shared devnet RPC for its test client. Local and historical public proof remains distinct from a completed hosted two-role browser run.

For the native voice check, enable a local English OS voice and sound output. Open **Check a payment**, activate **Listen to explanation**, hear the explanation, stop it mid-sentence, and replay from the start. Repeat with large text and keyboard navigation. The automated speech test verifies the browser control wiring using a stub.

The optional standalone observer can use CoinGecko WebSocket updates and REST fallback while polling pending program accounts. A read-only devnet run observed three pending requests. It wrote one REST-backed pass and two passes driven by live CoinGecko WebSocket prices to its private journal. Hosted monitoring requires one supervised Node 24+ worker on a persistent volume, with a devnet RPC that supports indexed account reads, outbound CoinGecko HTTPS/WSS access and an opt-in alert delivery channel. The worker holds no signer. The hosted product still relies on browser and pre-settlement refresh.

The configured devnet production build passed all seven public Chromium cases, including live HNT inspection, the signed-out WCAG smoke suite, controlled USD threshold checks and read-only replay. Browser capture found no horizontal overflow on the public or signed-out application routes at 320, 375, 390, 768, 1024, 1280, 1440 and 1920 CSS pixels. The replay changed stages at desktop widths with the panel pinned, used explicit controls on phones, and disabled transform animation and pinning with reduced motion. The Solana program source and deployment were retained. Ten unit tests, 47 original and 50 adaptive runtime checks, Rust formatting and Clippy passed. npm audit reported zero vulnerabilities.

| Reconstruction surface | Current verification | Remaining acceptance |
| --- | --- | --- |
| Public UI and receipt replay | Local Chromium, matched desktop and phone reference captures, width checks and motion recording. | Personal review of the deployed interface. |
| Owner and contact workspaces | Shared visual system and original authorization components. Historical signed devnet records remain linked. | Final hosted two-identity run and signed-state visual inspection. |
| Live payment check | Live SOL endpoint and controlled threshold checks use exact integer arithmetic. | The public check covers the USD test alone. Program-bound authorization uses the protected account. |
| Read-only conversion | Built application returned a live HNT-to-USDC quote. Source, minimum and slot are shown separately from CoinGecko valuation. | Provider route availability varies by mint and amount. No SPL custody is enabled. |
| Background observations | Standalone worker journaled three real devnet requests using both CoinGecko REST and live WebSocket observations. | Persistent hosted runtime and opt-in delivery are unprovisioned. |
| Voice and accessibility | Keyboard, large text, responsive layout, WCAG smoke checks and controlled browser speech tests. | Native audible playback on a supported device. |

The published application was built from the reviewed archive of `08b2913d0e638ed468efc2a4533408f2130ed9d1`. The [Vercel deployment](https://vercel.com/sopskistars-projects/kinshield/DtcC3AXMwWZNaYFpRV6eFaFzJ3FV) uses the existing program, which a fresh finalized devnet query returned as executable at slot 532684612. The public RPC faucet returned code 410. Of 24 published proof-of-work specifications examined, the only funded denomination paid 100 lamports, below the transaction fee, so no claim was submitted.

The final production alias passed seven public Chromium tests, including WCAG smoke checks and live HNT evidence. The HTTP verifier checked 16 client scripts and 16 route responses for configured server credential exposure. Both GitHub jobs passed for the deployed revision. The public default branch was advanced by fast-forward. [Hosted verification](../evidence/hosted-reconstruction.json) · [GitHub Actions](https://github.com/julianahonour/KinShield/actions/runs/49135435974)

[Desktop screenshot](../evidence/screenshots/reconstruction/landing-desktop.webp) · [Mobile screenshot](../evidence/screenshots/reconstruction/landing-mobile.webp) · [Receipt replay](../evidence/screenshots/reconstruction/receipt-replay.webp) · [Motion measurements](../evidence/reconstruction-motion.json)

## Current restored release

The original visual baseline is `94c0aea`, captured from its archived source in Chromium. The family photograph, mark, original headline and description, typography, palette and navigation were restored. The current hero links to the genuine adaptive settlement. [Restoration and implemented motion](DESIGN_RESTORATION.md)

| Priority | Requirement | Current evidence and dependency |
| --- | --- | --- |
| P0 | Signed hosted two-wallet acceptance | Completed against the staged app with 0.010405 devnet SOL from the existing balance and retained the same test identities across two browser sessions. Exact payment, active policy, separate consent, live assessment, pre-sign simulation, approval, applied cooling-off, fresh reassessment and settlement were verified. Decline and cancellation were signed, and missing-approval settlement was rejected in simulation. Prior public receipts cover recorded program rejections, and controlled runtime evidence covers stale approval, material reassessment and delayed recovery. |
| P0 | Audible native speech confirmation | Browser speech controls and large text have regression coverage. Follow the manual device test above to confirm audible content, stop and replay. |
| P1 | Hosted monitoring and authorized observations | The standalone worker polled three actual pending requests. The journal survived two REST-only invocations and a subsequent streaming run. An induced closure of the first upstream WebSocket produced a second connection and another genuine WebSocket-backed poll. Three unchanged observations produced three journal entries across the runs. This is historical observer evidence. See the completion checkpoint below for wallet authorization and hosted status. [Observer operations](DEPLOYMENT.md#optional-pending-payment-observer) |
| Deferred | Canonical USDC protected settlement | Native test SOL is the release custody and settlement asset. Canonical USDC remains available for read-only inspection and eligible conversion estimates. |
| P2 | Additional protected SPL assets | Beyond verified native SOL. Additional custody requires explicit mint and transfer validation. |


The dedicated payer held 0.0120987 devnet SOL before the hosted run and 0.0016937 afterwards. Verified vault and request rents allowed a lower-budget run without extra funding. The recipient started at 0.0008 SOL and ended at 0.0028 SOL. The protected spendable balance moved from 0.004 SOL to 0.002 SOL after the 0.002 SOL settlement. The declined and cancelled requests left the recipient balance unchanged. Original and adaptive historical evidence remains separately available.

All seven signed-out browser checks passed against the exact candidate across split runs. The HNT browser check passed on retry after one transient upstream failure. Chromium checked nine viewport widths from 320 to 1920 CSS pixels with no horizontal overflow. The initial staged hero sample reported desktop LCP 2.65 seconds with CLS 0.000 and mobile LCP 1.45 seconds with CLS 0.014. These are single browser observations. Both GitHub jobs passed for the deployed source. [Exact-commit GitHub Actions](https://github.com/julianahonour/KinShield/actions/runs/49163894935)

[Finalized hosted adaptive receipts](../evidence/hosted-adaptive-restored.json) · [Exact settlement on Solana Explorer](https://explorer.solana.com/tx/3EKxVmSm37YpQq7dKNGCPG7hUvKEVQwwwDtbBoWYQmcFZj4tAJXUjwsw1yQtjoTw28WqXPcBpLuNL1sqmydKvZRh?cluster=devnet) · [Production HTTP and client verification](../evidence/hosted-restored-web.json)


## Functionality completion checkpoint

| Original feature | Status and evidence |
| --- | --- |
| Transaction explanations | Implemented in payment preparation and review. The hosted two-wallet evidence records the exact request, assessment and flow. |
| Fake token and suspicious-asset indicators | Implemented with exact-mint and authority inspection, CoinGecko evidence and understandable limitations. The live HNT browser check and normalization tests cover the established path. |
| Spending limits | Native SOL and optional USD limits are enforced by the program. Original and adaptive runtime tests cover boundary cases. |
| Trusted contacts | Separate wallet consent and exact approval, decline and cancellation are verified in twelve hosted finalized receipts. |
| Cooling-off | Verified in the hosted workflow and adaptive runtime; reassessment and renewed authorization are covered in controlled runtime evidence. |
| Independent valuation | CoinGecko SOL/USD is used in signed assessments. NGN, GBP and EUR are display references. |
| Pre-sign payment simulation | Verified with the exact hosted transaction path; missing approval was rejected in simulation. |
| Large text and voice | Browser controls have automated coverage. Audible playback remains open pending a supported device with sound output. |

| Adaptive and original outstanding requirement | Current status |
| --- | --- |
| Market-adaptive payment protection | Verified for native SOL and USD. The existing program binds the owner, recipient, amount, request, expiry, generation and policy. Prior hosted and public receipts and the unchanged runtime suites establish authorization. |
| Purchasing power | Read-only market and Jupiter output/minimum comparison with exact units and recent USDC USD reference. Conversion availability varies by route. The SPL finding stays in asset inspection; native SOL uses its own protected workflow. |
| Long-tail safety | Exact-mint metadata, holders, holder-count history, hourly OHLCV, recent trades, pool discovery and filtered discovery are integrated. Historical holder concentration is unavailable. |
| Recipient intelligence | Bounded public devnet RPC remains separate from CoinGecko mainnet transfer, trade and holding samples. Inspectable mainnet mints are linked. Wallet PnL is capability-tested and has no runtime use. |
| Pending observations and alerts | The standalone observer retains REST and WebSocket operation and a durable local journal. The access gateway verifies one-use Ed25519 challenges and the current finalized owner or eligible contact role. The pending UI can display request-scoped, deduplicated in-app alert history. Hosted worker, reverse proxy, persistent volume and deployed end-to-end verification remain open. |
| Canonical USDC | Protected custody and settlement are deferred to a future release. The current program settles native SOL. A future versioned SPL extension needs exact-mint vault and recipient validation, base-unit policy and attestation binding, delayed owner return and separate runtime proof before a public upgrade is considered. |

[CoinGecko endpoint and entitlement matrix](API_CAPABILITIES.md#completion-checkpoint) · [Observer hosting configuration](DEPLOYMENT.md#observation-access-and-in-app-alerts) · [Finalized hosted receipts](../evidence/hosted-adaptive-restored.json)

## Official demo release scope

The production application uses source `c97ae7d921223278dce8e94c8eab338f9a6d595f` and Vercel deployment `dpl_63raZSqLbuo2u79YYR2n5ywfGTZi`. Both [application and program jobs](https://github.com/julianahonour/KinShield/actions/runs/49299129390) passed for the deployed source. The application retains the verified devnet program.

The demo covers protected native SOL and historical devnet receipts. CoinGecko supplies independent prices and market context. KinShield signs the applicable assessment. Solana verifies the evidence and enforces the supported safeguards. Jupiter output is a read-only conversion estimate. The demo uses the fresh pre-settlement assessment path while the persistent worker and gateway remain unprovisioned. It uses a separate narrator and does not present that narrative audio as native product speech.

Wallet PnL is deferred because it adds no necessary evidence to the payment decision. Tokenized-stock presentation is out of this release. [Original eight features and adaptive mechanisms](#functionality-completion-checkpoint) · [Endpoint evidence](API_CAPABILITIES.md#completion-checkpoint) · [Hosted monitoring requirements](DEPLOYMENT.md#observation-access-and-in-app-alerts)


The clarity release explains who controls the money, which funds the account protects, and what to do when a payment needs review. The preview returned a live CoinGecko Pro quote and passed the WCAG smoke check. Browser checks covered 320–1440 CSS pixels. At 320–768 px, the receipt remained below the photograph. The 38 historical signed cases and 11 recorded rejections each have a single accessible counter value. The previously verified 12 hosted receipts are a separate evidence set. [Desktop homepage](../evidence/screenshots/restored/hero-desktop.webp) · [Mobile homepage](../evidence/screenshots/restored/hero-mobile.webp)

## Urgent release hardening

The owner workspace now validates an enabled USD policy against the hosted assessment signer and selected network before preparing account setup or a policy change. Missing service configuration, network mismatch, malformed keys and a different verifier produce separate explanations. Existing verifier values remain unchanged until the owner explicitly schedules and applies the delayed policy change. The assessment endpoint remains fail-closed, and the program was not changed.

Trusted-contact review state refreshes on opening, tab focus/return, before simulation, and again immediately before the wallet-signing handoff. The second refresh invalidates a prepared decision if request amount, recipient, request state, policy, contact eligibility, waiting time or market generation/evidence has changed. Old requests do not reconstruct review reasons from current settings; the interface says when an immutable original reason was not stored.

Waiting periods start when a reviewed request is created. Recording a material market reassessment can start the configured period again. Trusted-contact approval remains required. If approval arrives after the recorded wait ends, the program allows immediate settlement eligibility once the other checks pass; the owner must still sign settlement. Daily routine allowance resets at 00:00 UTC.

CoinGecko holder, metadata, holder-count history, trade and recipient-wallet sources now show separate retrieval times and fresh, stale or unavailable states. The observer gateway has a bearer-protected health response, and the public health endpoint uses bounded cached RPC, Pro-price, signer-configuration and gateway checks without exposing secrets. This historical checkpoint preceded the scheduled Neon deployment. Browser refresh and mandatory fresh pre-settlement assessment remain the fallback.

Canonical USDC protected custody remains deferred. Native SOL is the only protected settlement asset. Voice controls have browser coverage and were manually verified on a physical device, as recorded below. The release MP4 and English captions are available at [the public demo release](https://github.com/julianahonour/KinShield/releases/tag/kinshield-demo-2026).

## Final acceptance update · 15 December 2026

Native audible speech was manually verified by the project owner on a physical device. Listen, stop, replay and large-text interaction all passed. Automated browser speech checks remain separate from this manual confirmation.

[GitHub Actions run 49502213645](https://github.com/julianahonour/KinShield/actions/runs/49502213645) was triggered by the actual `schedule` event on default-branch commit `485ae8e`, and completed successfully. At 08:55:43 UTC it loaded three pending requests and four existing events from Neon. At 08:55:44 UTC it scanned three finalized devnet requests using CoinGecko REST and retained four events. Production `/api/health` subsequently reported `lastRunAt` and `lastObservationAt` as Unix second `1797324944`, matching that scheduled scan and confirming durable storage. This verifies one automatic execution and alert deduplication. At 09:32 UTC the health check marked monitoring degraded because no later run had refreshed the record within 30 minutes. Ongoing 15-minute delivery is therefore not established. GitHub can delay scheduled runs.

### Scheduled monitoring follow-up · 15 December 2026

All four GitHub Actions runs below succeeded with the `schedule` event under `*/15 * * * *`. Intervals use GitHub run start times, which precede the database writes.

| Run | Start (UTC) | Since previous start | Scan completion log (UTC) |
| --- | --- | --- | --- |
| [49502213645](https://github.com/julianahonour/KinShield/actions/runs/49502213645) | 08:55:25 | — | 08:55:44 |
| [49519021588](https://github.com/julianahonour/KinShield/actions/runs/49519021588) | 10:29:20 | 1h 33m 55s | 10:29:43 |
| [49535018338](https://github.com/julianahonour/KinShield/actions/runs/49535018338) | 12:00:19 | 1h 30m 59s | 12:00:34 |
| [49554534685](https://github.com/julianahonour/KinShield/actions/runs/49554534685) | 13:45:41 | 1h 45m 22s | 13:45:55 |

The [second job](https://github.com/julianahonour/KinShield/actions/runs/49519021588/job/152453271552) loaded three requests and four events, then logged three finalized pending requests, CoinGecko REST and four events at 10:29:43.925 UTC. The [observer](../scripts/monitor-pending.ts) emits that line only after [saveJournal](../scripts/monitor-db.ts) receives a row from the Neon update. This confirms the write. Later scans replaced the singleton snapshot, so the second scan's exact stored timestamps could no longer be read back independently.

At 14:23:14 UTC, [production health](https://kinshield-khaki.vercel.app/api/health) reported both `services.monitoring.lastRunAt` and `lastObservationAt` as `1797342355` (13:45:55 UTC), matching the fourth scan. Monitoring was degraded because the observation was 37m 19s old, beyond the 30-minute threshold.

The revised schedule requests `7,22,37,52 * * * *` UTC. These runs predate the change. Consistent 15-minute delivery remains unverified. Applicable USD-protected payments still require a fresh pre-settlement assessment.
