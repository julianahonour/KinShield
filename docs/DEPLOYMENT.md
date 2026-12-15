# Deployment

## Local

Use Node 22.18+ and the Agave 2.3.13 CLI. Install dependencies with `npm ci`, build with `cargo build-sbf --manifest-path program/Cargo.toml -- --locked` and start the validator with `bash scripts/local-validator.sh`. The local proof script and validator derive the same fixed program address; run the proof before opening the wallet workspace.

Copy `.env.example` to `.env.local`. Set `NEXT_PUBLIC_KINSHIELD_NETWORK=local` and set the program address printed by the proof. Use a wallet that explicitly supports the local chain and fund only a test signer. Run `npm run dev`. The public walkthrough and market inspector work without browser-wallet setup.

## Hosted

Use a Node.js host that supports Next.js, including Vercel. Set the program address and network environment before building. Keep the CoinGecko key server-side. `/api/health` performs bounded, cached checks for the configured devnet program/RPC and CoinGecko price, validates assessment-signer configuration, and distinguishes an unconfigured observer from a responding authenticated gateway. Account-level verifier matching remains checked when an assessment is requested. The deployed web app should point to a separately deployed devnet program. A missing program address disables signing controls. A reverse proxy, if used, should preserve the page nonce and security headers.

Verify from a new browser session on the published URL. Confirm homepage, walkthrough, market status, signed-out proof, versioned program and network, wallet detection, mobile, reduced motion, and failure states. Use test accounts to verify settling and reviewing. Confirm that no browser request contains the CoinGecko key. Record dates and specific receipts in `evidence/`.

## Mainnet gate

A public web deployment can point to test infrastructure. The Consumer Apps rules specify several valid forms of Solana integration and do not prescribe mainnet. A future mainnet proposal needs an explicit signer, program address, purpose, expected state changes, simulation, cost ceiling, asset expenditure limit and discussion of program upgrade authority and recovery. Production deposits require a separate security review.

## Recovering the original devnet deploy

Devnet activated the SBF v3 deployment requirement on 2 December 2026. Agave 2.3.13 with platform tools v1.48 remains suitable for the local SBF v0 proof. Its experimental v3 output uses an incompatible ELF and triggered a loader rejection. Build the same source separately with Anza cargo-build-sbf 4.2.0 or later and platform-tools v1.56. Check the ELF flags and use the dedicated devnet deployer. [Solana upgrade](https://solana.com/es/upgrades/sbpfv3-programs) · [Anza compiler and migration](https://github.com/anza-xyz/cargo-build-sbf#sbfpv3-migration)

The first failed deployment buffer was closed. A subsequent named buffer held 0.283695475 test SOL, with 0.715239525 test SOL remaining in the dedicated wallet at devnet slot 531859599. The program account was absent. Both buffer records were checked against the dedicated deployer before any recovery. Use an explicit named test buffer on future attempts and direct CLI diagnostics into a restricted temporary file. The first CLI error printed the recovery material for a temporary buffer. That buffer was closed and the temporary signer is retired. Deployment and owner keypairs use separate files outside the repository.

## Test both roles

1. Open the app and choose a supported test-network wallet. Use two different wallet addresses for the owner and contact. Fund both with test SOL for network fees.
2. In the owner workspace use the other wallet as the trusted contact and choose a known recipient. Try a 0.02 SOL per-payment limit, 0.04 SOL daily allowance and a two-minute wait. Review the vault reserve and fee before creating the account.
3. Use **Copy nomination link**. Open it in a separate browser profile with the trusted wallet and sign acceptance. Refresh the owner workspace. Use **Add test SOL** to deposit 0.08 test SOL after reviewing the funding transaction.
4. Request 0.01 SOL to the known wallet. Inspect the source, quote, amount and simulation. Sign the request and the separate settlement.
5. Request 0.03 SOL to an unfamiliar wallet. Check settlement conditions while awaiting approval. Open the review link as the contact, check the exact amount and recipient and approve. The owner can run a simulation during the wait and refresh once eligible. Review settlement and sign separately.
6. Repeat with a new request and use Decline or Cancel. Inspect the on-chain history and the public evidence. Use **Inspect an asset** to check USDC or HNT by exact address, explore pools and load recent prices.

Use the official [devnet faucet](https://faucet.solana.com/) when available. Use the local validator instructions if the faucet is rate-limited. The asset inspector's mainnet RPC is read-only.

For the corrected public binary, run `cargo build-sbf --manifest-path program/Cargo.toml --tools-version v1.56 --arch v3 --sbf-out-dir <devnet-build-dir> -- --locked` using Anza cargo-build-sbf 4.2.0 or later. Inspect the ELF with `readelf -h`. The compatible build uses Linux BPF, flags 0x3 and three program headers.

The recovery check found the rebuilt binary in both the compiler output and the previous devnet staging folder. Both copies have SHA-256 `2e8ab7b1f4a3c497a3ff15670c6d7648d5c985f556dc690e5be13c415a5d85d2` and ELF flags `0x3`. The previous retry reported an invalid ELF header. The local Agave 2.3.13 CLI predates the documented v3 deployment CLI minimum of 4.0.0. Use a current v3-capable CLI and validator to confirm the recovered binary loads and executes locally before submitting a new devnet deployment. [Anza migration toolchain requirements](https://github.com/anza-xyz/cargo-build-sbf/blob/master/README.md)

At finalized devnet slot `532461533`, program `C9nBhqezbcGNpyvuatn81NJGDVnYPYsKW5M5edFFDSzx` and both named deployment buffers were absent. The dedicated deployer had 0.99893 devnet SOL and no open buffers. The first named buffer has a finalized closure receipt at slot `531861152`. The later named buffer had no transaction history. The local proof still uses its separate program ID and sBPFv0 artifact. [Named buffer closure receipt](https://explorer.solana.com/tx/4MGb2QHELtMmsaXk22rX712G3am9X6jRYnsA4vzEvkb7hQgtgZ6ngKSoxxvfoZhWXtJCBJHA6Lep6rmhDKEUU9LB?cluster=devnet)

## Adaptive devnet deployment

Agave v4.5.0 (commit `889c59a6`) deployed the adaptive artifact after successful verification on a fresh Agave v4.5.0 local validator. The artifact was built with cargo-build-sbf 4.2.0, platform tools v1.56 and Rust 1.89. Its finalized ProgramData bytes have SHA-256 `24e5f207f693b40d32e019bb65d1f5b9b54ca04eefebc9cf2732af5c2be19606`. The public shared RPC upload exceeded its write retry limit. The same authority-owned named buffer finalized via Agave’s TPU transport. The buffer was consumed and is absent.

The executable program is `C9nBhqezbcGNpyvuatn81NJGDVnYPYsKW5M5edFFDSzx`. ProgramData is `DaHkbVWR9fSow6qCFNqCwQ2jz5SdpvocJDAudazbDAib`. The devnet-only deployer remains the upgrade authority. Net upload and deployment spend was 0.304044975 test SOL, including 0.303419975 SOL in retained rent and 0.000625 SOL in transaction fees. Balance immediately after deployment was 0.694885025 test SOL, before proof workflows. [Finalized deployment receipt](https://explorer.solana.com/tx/3wmV7NVCVjPMVdN5QRV4ZnFB8tVEZKGKjrCkQXPAmwgamKUA1tuMLeY3m3MBtS38fkoJvfZN1ixZhWJTrBzSYi6P?cluster=devnet) · [Deployment record](../evidence/devnet-deployment.json)

For a local setup with the existing validator script, compile a v0 test binary using the Agave 2.3.13 compiler or the newer pinned build tools with `--arch v0`. Configure a distinct local signer for market assessment. On Vercel, configure `KINSHIELD_ASSESSMENT_SIGNER` as a production secret alongside the CoinGecko secret, with the correct public devnet program and network. The server’s GET `/api/protection` response should contain only the network and verifier public key. Compare the verifier address shown in the application against the expected verifier.

To exercise USD protection in either workspace, start with familiar-recipient and SOL limits that allow the test payment. Set a lower USD routine limit, complete contact consent, then prepare that payment. Confirm the contact sees the exact recipient, amount and original recorded valuation. Refresh its assessment, complete contact review, wait until eligible and authorize the simulated settlement. Exercise cancellation and the 48-hour owner return on local test state.

The browser first uses the official public devnet RPC. If transport fails, it can retry through the same-origin `/api/chain` path using the identical request or signed transaction. The fallback allows a bounded set of devnet methods, rejects cross-origin browser requests and enforces request, response and per-process rate limits. Both paths still use shared test infrastructure. [Hosted deployment](../evidence/hosted-deployment.json) · [RPC fallback checks](../evidence/hosted-devnet-rpc.json)

### Optional pending-payment observer

Run one process on a persistent Linux host with Node 24+, a private persistent volume and outbound access to Solana devnet plus CoinGecko HTTPS and WebSocket endpoints. Install the lockfile dependencies with `npm ci`, including the WebSocket dependency used by verification tools. Configure `COINGECKO_PRO_API_KEY` in the process's private environment and set `KINSHIELD_MONITOR_STATE` to the journal's private file path on the persistent volume. Set `KINSHIELD_MONITOR_RPC` if the chosen devnet provider permits indexed `getProgramAccounts` with size and memcmp filters. The default is Solana's shared devnet RPC. Set `KINSHIELD_MONITOR_PROGRAM` only when reading a different deployed KinShield program on devnet.

```sh
node --experimental-strip-types scripts/monitor-pending.ts
```

Use a service supervisor and one process per journal. Polling defaults to 60 seconds. Set `KINSHIELD_MONITOR_INTERVAL_SECONDS` to 20–300 based on the provider’s request budget. Use `--once` for a bounded disk and REST/RPC smoke check. The observer writes a deduplicated journal with seven days of events and a 2,000-event cap. The scan supports up to 200 pending requests and retains the previous snapshot if polling fails. Browser accounts and Vercel do not receive this private journal. It reports off-chain observations and holds no wallet, assessment signer or deployment key. An opt-in delivery channel and a provisioned always-running host are required for hosted background alerts.

### Restored release and observer hosting

The hosted app uses a staged production-configured candidate with no domain assignment until verification. CoinGecko and the assessment signer are configured only on the production target, so this approach exercises the current secure configuration without replicating those secrets into the general preview environment. [Vercel staged deployments](https://vercel.com/docs/cli/deploy#skip-domain)

For continuous observation, an existing always-on Linux machine with a private persistent volume can run the worker above without a new hosting subscription. The existing Next.js deployment has no provisioned persistent worker volume. Vercel's Daemons documentation describes external state storage because the daemon filesystem is not persistent. An externally hosted setup requires one supervised Node 24+ process, an indexed devnet RPC with stable outbound access, a private CoinGecko server key and durable storage. A private observation API needs wallet-bound authorization before journal entries are exposed to an owner or contact. Hosted alert delivery also needs a provisioned opt-in channel. [Vercel Daemons](https://vercel.com/daemons)

An eligible Oracle Cloud Always Free VM and boot volume can run the same command at zero service cost within the documented quotas. Capacity depends on the home region and Oracle may reclaim idle instances, so verification on that host must include restart and recovery. No VM or paid service was provisioned. An existing always-on machine with a retained private volume avoids a new subscription. [Oracle Always Free limits](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)


### Scheduled background monitoring

The default branch schedules [.github/workflows/monitor.yml](../.github/workflows/monitor.yml) at minutes 07, 22, 37 and 52 UTC. GitHub can delay or skip runs. Use Actions → Scheduled payment observations → Run workflow on main for diagnostics. Confirm automatic operation separately by filtering runs for the schedule event.

Use the isolated KinShield Neon pooled DATABASE_URL in Actions secrets and Vercel Production. Actions also needs COINGECKO_PRO_API_KEY and optionally KINSHIELD_MONITOR_RPC for a dedicated devnet endpoint. No cron secret, unpooled connection, gateway, signing key or wallet key is needed by this job. The first pass creates kinshield_monitor and kinshield_nonce. Keep database access private. Node 24 runs one finalized devnet scan with a shared REST price and atomically replaces the current snapshot plus up to 2,000 transition events from the past seven days. No browser is required.

Vercel reads Neon directly when DATABASE_URL is set. Check updates requests a one-use wallet signature, verifies the current finalized role and returns up to 15 events for that request. Alerts are read in-app. They never change authorization. Fresh evidence remains mandatory before protected market settlement.

In /api/health, monitoring.lastRunAt and lastObservationAt are Unix seconds for the saved scan and latest usable market observation. An idle scan does not advance the latter. A scan older than 30 minutes is degraded. A recorded failure, missing initialization or unreadable database is unavailable. A healthy scan alone does not prove the GitHub scheduler fired.

### Observation access and in-app alerts

The following gateway setup applies only to the alternative standalone WebSocket service when DATABASE_URL is absent.

Run a single supervised Node 24+ process with a private writable volume and read-only devnet RPC connectivity. An existing always-on Linux host can provide this at no additional hosting fee. OCI Always Free compute is a possible alternative subject to account, capacity and idle-reclamation rules. No such host or volume currently serves KinShield. Vercel serves the web application and proxies bounded reads. [OCI Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)

Store these settings in the worker's private service environment:

- `COINGECKO_PRO_API_KEY` and `KINSHIELD_MONITOR_RPC` for outbound market and finalized devnet reads.
- `KINSHIELD_MONITOR_STATE=/var/lib/kinshield/pending.json` on the persistent volume, accessible only to the service account.
- `KINSHIELD_MONITOR_HTTP_PORT=9916`, `KINSHIELD_MONITOR_APP_ORIGIN=https://kinshield-khaki.vercel.app` and `KINSHIELD_MONITOR_GATEWAY_SECRET` with at least 32 random characters.
- Serve only `/challenge` and `/read` via an HTTPS reverse proxy to `127.0.0.1:9916`. Set the proxy URL as Vercel’s server-only `KINSHIELD_MONITOR_GATEWAY_URL` and configure the same gateway secret there.

Install locked dependencies with `npm ci` and run `node --experimental-strip-types scripts/monitor-pending.ts` under the service supervisor. Use `--once` for a bounded discovery and persistence check. The worker needs no owner, contact, assessment or deployment key. The gateway reads finalized role and request state and returns only the authenticated payment's entries. The wallet challenge is purpose-, origin-, network-, program-, request- and wallet-bound, expires in 90 seconds and is consumed after valid use.

Hosted acceptance still requires a live pending devnet request, browser closure during observation, restart against the same volume, induced stream interruption with REST fallback, and successful reads by the owner and eligible contact with rejection of an unrelated wallet. Confirm alert deduplication during that same run. The pending workspace displays alerts when a wallet explicitly requests updates. External push, email and SMS are unprovisioned.

The observer gateway also exposes an authenticated `GET /health` with only readiness and the time of its latest recorded pending-request observation. The public `/api/health` endpoint uses this with a short timeout and caches the result; it does not expose the gateway URL or secret. Production uses the scheduled Neon path above. Browser refresh and fresh pre-settlement evidence remain the active fallback.
