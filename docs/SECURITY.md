# Security model

KinShield is experimental. Use eligible test SOL on a local validator or devnet. The program and application have no independent audit. The owner remains responsible for signing from the intended wallet and confirming the full recipient address.

The program controls two debits. Settlement checks the owner, exact stored destination, policy, review and clock. An exit returns an exact owner-scheduled amount to the owner wallet after 48 hours. The vault and request account rent remain in place. Loss of the owner key has no recovery path in this release.

A trusted contact’s signed consent is wallet-bound and expires after seven days if unused. Signed decisions bind one request and, when applicable, the latest market generation. Nomination locators can be shared privately and only locate public records. Market-aware accounts need authenticated, fresh evidence for settlement. The verifier can influence valuations and availability, while the owner and contact retain their separate authorization. See the [threat model](THREAT_MODEL.md) and [attestation protocol](ATTESTATION_PROTOCOL.md).

The lockfile scopes Jayson 5.1.0 to the legacy Solana SDK. Its browser client retains the method and callback surface used by KinShield, and the fixed release removes the previous `stream-json` and UUID dependencies. The updated lockfile reported zero npm audit findings on 13 December 2026. A zero count reflects the queried advisory database, with program and application trust assumptions assessed separately.

The optional pending-payment observer writes only read-only market observations to a private filesystem journal. It validates the devnet genesis and requests no signing material. The Jupiter conversion endpoint submits the exact mint and base-unit amount only and returns a bounded quote projection. Neither service participates in owner or trusted-contact authorization. [Operational requirements](DEPLOYMENT.md)
