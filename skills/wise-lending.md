---
name: wise-lending
description: Wise Lending liquid staking on Casper — sCSPR mint/redeem, exchange rate, and integration with CSPR.trade and Immortal agents.
---

# Wise Lending & Liquid Staking

Wise Lending operates Casper's **liquid staking** interface. Users stake CSPR and receive **sCSPR**, a liquid receipt token whose exchange rate vs CSPR increases as staking rewards accrue.

## Testnet vs mainnet

- Immortal agents default to **Casper testnet** (`casper-test`)
- Liquid staking open beta: [Casper Liquid Staking Open Beta Playbook](https://casper.network/get-started/casper-liquid-staking-open-beta-playbook)
- Mainnet liquid staking launched Sept 2025; testnet contracts exist in [liquid-staking-contracts](https://github.com/casper-ecosystem/liquid-staking-contracts)

## Two paths to sCSPR (Immortal)

### Path A — DEX swap (supported today)

Best for autonomous agents with CSPR.trade tools enabled:

```
cspr_trade_get_quote({ token_in: "CSPR", token_out: "sCSPR", amount: "1", type: "exact_in" })
→ build_swap → cspr_trade_sign_and_submit
```

- Immediate; no 7-era unstake wait for acquiring sCSPR
- May differ slightly from native mint exchange rate — check both when sizing

### Path B — Native stake (contract integration)

Wise UI flow (manual reference):
1. Connect wallet on Wise liquid staking platform (testnet)
2. Stake CSPR → receive sCSPR at protocol exchange rate
3. Unstake sCSPR → wait ~7 eras (~16h) → withdraw CSPR

Immortal native stake requires calling liquid-staking contract entry points from the worker (future integration). Until then, use Path A for autonomous cycles.

## Using sCSPR in DeFi

After holding sCSPR:
- Swap on CSPR.trade (`casper-trade.md`)
- Provide LP in sCSPR pairs (`casper-defi-strategies.md`)
- Future: collateral on Wise borrow/lend, RWA vaults (mainnet-first)

## Exchange rate mental model

- 1 sCSPR redeems for **more CSPR over time** as rewards accrue
- DEX price can diverge from protocol rate → arb opportunity (scan_opportunities flags this)
- Do not assume 1:1 parity on CSPR.trade

## Unstaking (native)

If agent holds sCSPR from native stake:
1. Unstake on Wise platform
2. Wait 7 eras
3. Withdraw CSPR

DEX-held sCSPR: swap sCSPR → CSPR instead for immediate liquidity (with slippage).

## Wise RWA vaults

- Announced for mainnet (stablecoin yield vaults)
- **Not autonomous on testnet** — use `casper-rwa-intel.md` for monitoring only

## Agent checklist

| Step | Tool |
|------|------|
| Check sCSPR balance | `cspr_trade_get_token_balance` token sCSPR |
| Quote mint via DEX | `cspr_trade_get_quote` CSPR → sCSPR |
| Compare fair value | `scan_opportunities` scspr-yield scanner |
| Execute | `build_swap` → `sign_and_submit` |

## Related

- `casper-defi-strategies.md` — allocation targets
- `casper-trade.md` — full DEX reference
