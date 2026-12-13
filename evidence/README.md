# Verification evidence

Use `solana-test-validator` or Solana devnet for RPC records and LiteSVM for controlled clock scenarios. Signatures from the local runtime and local validator cannot be inspected on the public explorer. Devnet evidence links directly to the corresponding transaction and identifies the program, accounts, fees, result and observed balances. A failed local test or a simulation must never be shown as a submitted devnet transaction.

`KINSHIELD_EVIDENCE=evidence/local-runtime.json npm run test:program` writes a dedicated-account proof from the compiled SBF program. `KINSHIELD_EVIDENCE=evidence/local-validator.json node scripts/prove-rpc.ts` writes a local validator receipt set after the validator starts. Running the same script against devnet requires a deployed test program and funded dedicated test signer.
