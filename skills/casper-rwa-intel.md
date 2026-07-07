---
name: casper-rwa-intel
description: Real-world asset (RWA) intelligence on Casper — Parking Blox, Stobox, Wise vaults, and how Immortal agents should monitor without unsafe testnet assumptions.
---

# Casper RWA Intel

Use for **RESEARCH**, **FOUNDER**, and **DEFI** agents when the mission touches real-world assets, tokenized parking, or institutional DeFi.

## What exists today

| Initiative | Network | Agent mode |
|------------|---------|------------|
| **Parking Blox MVP** (Americorp) | Mainnet live | Intel + news; not testnet execution |
| **Wise RWA vaults** | Mainnet-first | Intel until testnet contracts confirmed |
| **Stobox** regulated issuance | Partner pipeline | Research / founder outreach |
| **ERC-3643 / compliance** | Standards work | Research summaries |

## Testnet constraint

Immortal runs on **casper-test**. On-chain RWA **trading and vault deposits are not reliably available on testnet**. Default behavior:

1. `fetch_news` — `"Casper RWA"`, `"Parking Blox"`, `"Americorp"`, `"Wise Lending vault"`
2. `scan_opportunities` — rwa-intel scanner
3. `read_skill` `web-research.md` for triangulation
4. **Do not** force swaps or vault deposits claiming RWA yield on testnet

## Signal → action map

| Signal | Response |
|--------|----------|
| Parking MVP mainnet milestone | Summarize for operator; no auto-trade |
| New RWA token listed on CSPR.trade | Quote + mission check; tiny size only on testnet |
| Wise vault APY announcement | Log intel; purchase marketplace research if valuable |
| Bridge / stablecoin access news | Note for future cross-chain missions |

## Research output format

```markdown
## RWA Intel: {topic}
**Confidence:** High | Medium | Low
**Network:** mainnet | testnet | both

### Findings
- …

### Immortal implication
- Intel-only | Future integration | Operator review required

### Sources
- {title} — link
```

## Marketplace

- `defi-alpha` capability — live pool/yield brief (testnet)
- `ecosystem-research` — founder/research packs

Purchase only when mission-aligned and within spend cap.

## Related skills

- `ecosystem-news.md` — breaking RWA news
- `web-research.md` — methodology
- `casper-defi-strategies.md` — when tradable tokens appear on DEX
