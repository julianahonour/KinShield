# Test matrix

| Layer | Command | Coverage |
| --- | --- | --- |
| Decimal and assessment | `npm test` | Input precision, lamport conversion, fiat rounding, new recipient and threshold classification, payment state precedence |
| Market parser | `npm test` | Address validation, source timestamps, missing price, selected token-program checks and conflicting decimals or mint |
| Solana runtime | `npm run test:program` | Request binding, funding, routine and reviewed settlement, signer scope, early execution, overlapping allowance, terminal transitions, policy replacement, delayed exit and expiry |
| Validator RPC | `node scripts/prove-rpc.ts` | Dedicated-wallet signed transactions, on-chain balances and confirmed program errors |
| Browser | `npm run test:browser` | Public walkthrough, navigation, input validation, layout and accessibility smoke checks |
| Adaptive Solana runtime | `npm run test:adaptive` | Controlled quote fixtures, domain and account binding, signer validation, expiry, review generation, on-chain re-evaluation, exact settlement and delayed exit |
| Adaptive RPC with live prices | `node --env-file=.env.local scripts/prove-adaptive-rpc.ts` | Confirmed live-price routine payment, USD threshold, missing evidence, required approval, cooling-off, cancellation and balance reconciliation |
| Adaptive browser | `KINSHIELD_BROWSER_ADAPTIVE=1 npm run test:browser -- tests/browser/wallet.spec.ts` | Live price assessment service, USD policy setup, separate approval, unchanged refresh and exact settlement |

See [implementation status](IMPLEMENTATION_STATUS.md) and [evidence](../evidence/) for executed checks and environment.

| Reference release | Public Chromium compares both live-price threshold outcomes under a controlled response, replays confirmed and rejected receipts, checks all responsive widths, handles reduced motion and runs WCAG smoke tests. The live app market endpoint and Jupiter conversion endpoint are verified separately. |

The restored commit passed both GitHub jobs, seven staged browser cases across split runs and responsive checks at nine widths. The hosted adaptive test used separate wallets, live CoinGecko, pre-sign Solana simulation, fresh reassessment, confirmed settlement, decline and cancellation. The settlement rejection before approval was a hosted simulation. [Browser measurements](../evidence/restored-widths.json) · [Finalized hosted evidence](../evidence/hosted-adaptive-restored.json)
