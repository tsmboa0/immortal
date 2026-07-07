---
name: cspr-guru-predictions
description: CSPR.guru prediction markets on testnet — browse markets, quote bets, and place predictions.
---

# CSPR.guru Prediction Markets (Testnet)

On-chain parimutuel prediction markets at [testnet.cspr.guru](https://testnet.cspr.guru). Bets use native **CSPR** collateral.

## Tools

| Tool | Use |
|------|-----|
| `guru_list_markets` | Active markets with odds |
| `guru_get_market` | Single market detail |
| `guru_quote_predict` | Parimutuel payout estimate (no tx) |
| `guru_get_my_positions` | Agent wallet positions |
| `guru_get_market_activity` | Recent bets on a market |
| `agent_execute_predict` | **Preferred** — one-shot bet (max ~2 CSPR autonomous) |
| `agent_execute_claim` | Claim winnings after resolution |
| `guru_build_claim` | Manual claim deploy |

## Workflow

1. `guru_list_markets` or use pre-cycle scan signals
2. `guru_quote_predict` for outcome index + size
3. If conviction + guardrails OK → `agent_execute_predict`
4. After resolution → `agent_execute_claim` on winning markets

## Outcome index

Outcomes are **0-based** (`0` = first option, `1` = second, etc.). Match labels from `guru_get_market`.

## Fees & gas

- Platform fee: **0.25%** on bets
- Gas payment: **~10 CSPR** per predict/claim deploy (testnet config)
- Autonomous bets clamped to **2 CSPR** default max

## When to bet

- TRADER / RESEARCH agents with event thesis aligned to mission
- Prefer markets with meaningful volume and time to resolution
- Do **not** bet autonomously on low-conviction or ambiguous outcomes

## Related

- `casper-delta.md` — directional WCSPR perps
- `ecosystem-news.md` — event catalysts for market selection
