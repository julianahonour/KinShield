# Adaptive protection

KinShield protects native test SOL held in its program-owned vault. Existing recipient, per-payment and UTC daily SOL rules always apply. An owner can add a routine USD ceiling, set how old evidence can be and choose what price change requires renewed review. EUR, GBP and NGN prices are reference displays. There is no cumulative fiat allowance in this release.

## Payment path

1. Configure the USD policy, choose a verifier and nominate a distinct trusted contact. The contact signs consent separately.
2. Prepare a payment. The server reads the active vault, retrieves a recent CoinGecko SOL/USD quote and signs market evidence for that exact draft. The owner reviews and signs the request.
3. A payment above the USD limit or outside the original rules requires contact approval. The contact sees the amount, recipient and recorded reference value. The approval is tied to the review generation.
4. The owner workspace reads pending Solana state every 25 seconds and refreshes the displayed CoinGecko quote every two minutes while visible. Select **Refresh market assessment** to sign and record a new assessment. A changed reference value alone cannot change on-chain state. The optional standalone observer maintains a private on-disk journal and can use CoinGecko get-price streaming with REST fallback. The hosted application has no connected worker or background notification service.
5. When the owner selects **Review settlement**, the app obtains a fresh assessment. A material change first opens an authorization to record the reassessment. The contact must review the resulting generation again. Once eligible, the actual settlement is simulated before the owner signs it.
6. If CoinGecko, RPC or the signer is unavailable, the required assessment cannot be issued or verified. Market-aware settlement waits. The owner can cancel or schedule a 48-hour return to the owner wallet.

A legacy account keeps its existing authorization. Scheduling an optional market policy extends the account, funding the larger rent reserve from the owner wallet. Original rules remain active until the 48-hour delay passes and the owner signs Apply. Applying a policy changes its version. Old requests can still be cancelled.

## Asset and recipient boundaries

USDC, HNT and other SPL assets are market-inspection targets. The mint workspace compares exact identity, Solana token program and authorities, provider metadata, liquidity, pool age, hourly observations, reported holder concentration and recent activity where available. Enter a proposed quantity to compare reference value with tracked reserves. The reserve comparison estimates the size of the proposed amount against observed liquidity. A separate Jupiter lookup can report a current mainnet route estimate to canonical USDC for an eligible mint. The inspector cannot place a swap.

A user can explicitly request recipient context from the owner and contact screens. Solana RPC returns up to ten recent records on the configured test cluster. CoinGecko provides a bounded mainnet transfer sample. The result has limited coverage and cannot establish real-world identity or malicious behavior. The forms send the public address only and keep private labels in browser storage.

The public payment check uses the current CoinGecko SOL reference and the quantity and USD ceiling entered by the visitor. The evidence page links to actual devnet transactions and identifies controlled local fixtures separately. [Attestation protocol](ATTESTATION_PROTOCOL.md) · [Program evidence](../evidence/)
