# Security model

KinShield is experimental. Use eligible test SOL on a local validator or devnet. The program and application have no independent audit. The owner remains responsible for signing from the intended wallet and confirming the full recipient address.

The program controls two debits. Settlement checks the owner, exact stored destination, policy, review and clock. An exit returns an exact owner-scheduled amount to the owner wallet after 48 hours. The vault and request account rent remain in place. Loss of the owner key has no recovery path in this release.

A trusted contact's signed consent is wallet-bound and expires after seven days if unused. Signed decisions apply to one request. Nomination locators can be shared privately and do not grant consent or authorization. Application state and third-party market data are advisory. See the [threat model](THREAT_MODEL.md) for residual risks.
