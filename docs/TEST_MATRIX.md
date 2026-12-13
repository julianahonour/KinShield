# Test matrix

| Layer | Command | Coverage |
| --- | --- | --- |
| Decimal and assessment | `npm test` | Input precision, lamport conversion, fiat rounding, new recipient and threshold classification, payment state precedence |
| Market parser | `npm test` | Address validation, source timestamps, missing price, selected token-program checks and conflicting decimals or mint |
| Solana runtime | `npm run test:program` | Request binding, funding, routine and reviewed settlement, signer scope, early execution, overlapping allowance, terminal transitions, policy replacement, delayed exit and expiry |
| Validator RPC | `node scripts/prove-rpc.ts` | Dedicated-wallet signed transactions, on-chain balances and confirmed program errors |
| Browser | `npm run test:browser` | Public walkthrough, navigation, input validation, layout and accessibility smoke checks |

See [implementation status](IMPLEMENTATION_STATUS.md) and [evidence](../evidence/) for executed checks and environment.
