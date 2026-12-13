# Engineering decisions

## Native SOL, explicit requests, delayed owner exit

Squads v4 offers evaluated multisig primitives, destination-scoped spending limits and time locks. A symmetric threshold with an immutable configuration cannot simultaneously require the owner's signature for each reviewed payment, let the owner exit independently after a delay, and limit a contact to approving a specific SOL transfer without additional signing logic. An external configuration authority would introduce another control plane. Use a small native Rust program with one kind of payment and no arbitrary CPI execution. Reserve SPL support until mint, account authority and token behavior can be independently verified. [Squads spending limits](https://docs.squads.so/main/development/reference/spending-limits) · [Squads configuration](https://docs.squads.so/main/development/typescript/instructions/create-config-transaction) · [Squads v4 audit](https://neodyme.io/reports/SQD03.pdf)

Versioned configurations take 48 hours to replace. The owner can separately request a 48-hour exit back to the owner's wallet. A contact can consent, approve or decline an individual review. Owner signatures authorize request creation and settlement. Limits use lamports and a UTC daily routine allowance. CoinGecko is an independent off-chain reference.
