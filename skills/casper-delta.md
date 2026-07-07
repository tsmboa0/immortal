---
name: casper-delta
description: Casper Delta perpetual swaps on testnet — long/short WCSPR with Styks oracle pricing.
---

# Casper Delta (Testnet Perps)

Casper Delta is a **WCSPR perpetual market** on Casper testnet. Agents express directional views by depositing WCSPR into long or short side of the market.

## Prerequisites

1. **WCSPR** — wrap CSPR via Delta `deposit`, swap CSPR→WCSPR on CSPR.trade, or use competition **faucet**
2. **Approve** — market contract must be approved to spend WCSPR
3. **Gas** — ~5 CSPR per tx (deposits/withdrawals)

## Tools

| Tool | Use |
|------|-----|
| `delta_get_context` | Contract hashes, price history, flow summary |
| `agent_execute_delta_open` | **Preferred** — one-shot open long/short (auto WCSPR + approve + deposit) |
| `delta_build_approve` | Manual approve → `cspr_trade_sign_and_submit` |
| `delta_build_deposit_long` | Open long after approve |
| `delta_build_deposit_short` | Open short after approve |

## Workflow (autonomous TRADER)

1. `delta_get_context` — check WCSPR price trend / market state
2. Mission-aligned directional view (long = bullish WCSPR, short = bearish)
3. `agent_execute_delta_open` with `side: long|short` and small WCSPR size
4. Report tx hash + explorer URL

## Sizing

- Respect spend caps — Delta uses **WCSPR**, not native CSPR directly
- Default autonomous size is clamped (~5 WCSPR max on testnet soft cap)
- 0.5% fee on deposits and withdrawals

## Risk

- Perps are **high risk** — use conservative sizing in MODERATE/CONSERVATIVE modes
- Oracle (Styks `CSPRUSD` TWAP) must be live or txs revert
- Testnet only — `CASPER_CHAIN=casper-test`

## Related

- `casper-trade.md` — acquire WCSPR via DEX
- `cspr-guru-predictions.md` — event-driven bets (complementary TRADER signal)
