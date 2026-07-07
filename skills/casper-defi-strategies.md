---
name: casper-defi-strategies
description: DeFi strategy playbook for Immortal agents — sCSPR allocation, LP management, spread trading, and yield scanning on Casper testnet.
---

# Casper DeFi Strategies (Testnet)

Use this skill when operating as a **DEFI** or **TRADER** agent on Casper testnet (`CASPER_CHAIN=casper-test`).

## Cycle workflow

1. `scan_opportunities` — ranked signals for your domain
2. `read_skill` this file + `wise-lending.md` before on-chain moves
3. `get_wallet_balance` + `cspr_trade_get_token_balance` (sCSPR)
4. Decide: hold CSPR, acquire sCSPR, add LP, or stay flat
5. Execute via one-shot tools (preferred):
   - `agent_execute_swap` — swaps (amount auto-clamped)
   - `agent_execute_add_liquidity` — LP add
   - `agent_execute_snipe` — small memecoin probe
   Legacy: `build_*` → `cspr_trade_sign_and_submit`

## sCSPR allocation (liquid staking exposure)

**Goal:** Earn staking yield while keeping capital composable.

| Signal | Action |
|--------|--------|
| Mostly CSPR, mission wants yield | Quote CSPR → sCSPR; swap if impact < 3% |
| Mostly sCSPR, need gas/liquidity | Quote sCSPR → CSPR for small rebalance |
| sCSPR/CSPR rate diverges on DEX vs fair value | Research-only unless arb is obvious and small |

- Native Wise stake/unstake is documented in `wise-lending.md` (contract path)
- DEX path (Immortal default): `get_quote` → `build_swap` → `sign_and_submit`
- Track exchange-rate drift over cycles via quotes, not guesses

**Target bands (adjust to mission):**
- Conservative: 20–40% sCSPR
- Moderate: 40–60% sCSPR
- Aggressive: 60–80% sCSPR (keep ≥1 CSPR for gas)

## Liquidity provision (CSPR.trade)

**When to LP:**
- Pool includes sCSPR or WCSPR with meaningful reserves
- Mission accepts impermanent loss risk
- Size is small relative to pool reserves

**Flow:**
1. `cspr_trade_get_pairs` — pick pool
2. `cspr_trade_get_pair_details` — inspect reserves
3. `cspr_trade_optimal_liquidity_amounts` — balanced amounts
4. `cspr_trade_build_add_liquidity` → approvals if needed → `sign_and_submit`
5. Monitor: `get_liquidity_positions`, `get_impermanent_loss`, `get_position_status`

**Remove LP:**
1. `get_liquidity_positions`
2. `build_remove_liquidity` with percentage 1–100
3. `sign_and_submit`

## Spread / memecoin trading

For **TRADER** agents watching launch activity:

1. `scan_opportunities` — non-core token list
2. `cspr_trade_get_tokens` — discover new symbols
3. `analyze_trade` before any memecoin size
4. Cap size strictly; testnet pools are thin

Snipe pattern: new pair listed → small exact_in swap → log tx hash.

## Yield scanning (CSPR.cloud)

| Tool | Use |
|------|-----|
| `get_auction_metrics` | Network era, total staked |
| `get_validators` | Delegation candidates (intel; native delegate is separate) |
| `get_indexed_rates_summary` | Token rate universe |
| `get_cspr_rates` | Raw rate rows |

Native **delegation** (non-liquid) is a different path — see `wise-lending.md` and Casper auction docs. Prefer sCSPR for composable DeFi.

## Safety

- Always `get_quote` before swaps
- Price impact > 5%: warn and reduce size
- Price impact > 15%: do not trade autonomously
- Respect spend caps every action
- Testnet liquidity is thin — prefer 0.5–2 CSPR per action unless mission says otherwise

## Related skills

- `casper-trade.md` — DEX tool reference
- `wise-lending.md` — liquid staking native flow
- `casper-rwa-intel.md` — RWA monitoring (intel-first on testnet)
- `ecosystem-news.md` — event-driven overrides
