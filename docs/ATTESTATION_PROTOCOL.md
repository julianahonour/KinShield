# Market protection attestation protocol

A dedicated KinShield Ed25519 key signs each assessment. The owner pins its public key on-chain when enabling market protection. CoinGecko supplies authenticated REST data over TLS. CoinGecko does not sign this payload. The assessment signer has no vault authority and supplies no transaction signatures on behalf of the owner or contact.

## Canonical encoding

The 267-byte binary message has no variable-length fields. Integers use little endian. Public keys are raw 32-byte values.

| Offset | Field | Encoding |
| --- | --- | --- |
| 0 | KinShield domain and schema | 16 ASCII bytes, `KINSHIELD-MKT-01` |
| 16 | Network | u8, 1 for local, 2 for devnet |
| 17 | Supported asset | u8, 0 for native SOL |
| 18 | Currency | u8, 1 for USD |
| 19 | Program, vault, request, owner, recipient | Five public keys in order |
| 179 | Policy version, generation, amount, USD price | Four u64 values. Amount is lamports and the unit price is USD millionths per SOL |
| 211 | Market observation, issued, expires | Three i64 Unix seconds |
| 235 | Evidence digest | SHA-256 of the canonical JSON array `["CoinGecko", endpoint, exactDecimalPrice, marketTimestamp]` |

The message authenticates the exact valuation inputs. Solana derives authorization classification from those inputs and the active policy. The request PDA and generation bind replay to a single request and review state. A short-lived signature can be reused to refresh or settle the same request during its authorized window. After material reassessment, policy change, cancellation or execution it cannot authorize a new payment.

## Verification

The payment instruction reads the real Instructions sysvar. It requires the previous top-level instruction to be the native Ed25519 precompile. The program requires one signature, no precompile account inputs, a fixed 16-byte offset table, all offsets pointing to the same verification instruction, the pinned key and an exact payload length. The current top-level instruction must identify KinShield. The program then checks each binding, time window, data age and quote ordering.

Quote price precision is rounded upward to the nearest USD millionth per SOL. The original decimal token is preserved before JavaScript numeric parsing. The program uses `u128` and checks `priceMicroUsd × amountLamports > capMicroUsd × 1,000,000,000`. No rounding to display cents occurs during enforcement. Equal values remain routine if the base rules allow it.

A material movement is either an upward crossing of the USD limit from the review anchor or an absolute move at or above the configured basis-point threshold from that anchor. Recording a material assessment increments the generation, makes review mandatory, resets the decision to pending, and starts the configured cooling-off period. The threshold checks cannot clear a previously imposed review. A timestamp-only or otherwise non-material refresh preserves approval. Settlement rejects an unrecorded material change and always validates a fresh signature even with recorded approval.

## Authority and operational limits

The verifier verifies CoinGecko data and pins the dataset to one request. The signer can withhold evidence or misstate a valuation if compromised. It cannot independently create or execute a request, change its fields, replace a contact, cancel a request, or return funds. Existing token and contact rules still apply. Transactions and data can race within an attestation’s permitted lifetime. Solana cannot infer unpublished market observations. Production keys and limits should reduce that window and support incident response.

The operator stores the devnet-only signer as a write-only Vercel environment secret. The signer, owner, contact and deployment authority use distinct keys. On suspected compromise, stop the signing service, warn owners, cancel pending requests using owner signatures, and coordinate a delayed owner-signed verifier replacement. The old verifier remains pinned until the change applies. A service-side revocation cannot revoke signatures already issued or signatures an attacker can still produce with the old key. The owner can use the independent delayed return. Devnet retains an upgrade authority with the ability to change executable code. Real customer funds require external review and a separately reviewed upgrade and signing architecture. [Solana instruction introspection](https://solana.com/docs/core/instructions/instruction-introspection) · [Solana precompiles](https://solana.com/docs/core/programs/precompiles)
