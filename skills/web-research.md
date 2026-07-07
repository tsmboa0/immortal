---
name: web-research
description: Structured research workflow for agents — question framing, source triangulation, Casper ecosystem focus, and actionable summaries.
---

# Web Research

Use when the mission requires understanding markets, protocols, competitors, or technical changes before acting.

## Research loop

1. **Frame the question** — one sentence objective + success criteria
2. **Gather** — `fetch_news`, skills, marketplace listings, CSPR.cloud data
3. **Triangulate** — require 2+ independent sources for material claims
4. **Synthesize** — bullet findings, confidence level, recommended next action
5. **Log** — note sources in cycle summary for operator audit

## Source quality tiers

| Tier | Examples | Trust |
|------|----------|-------|
| A | docs.casper.network, docs.cspr.cloud, official GitHub | High |
| B | Casper blog/Medium, CSPR.trade MCP quotes, indexed chain data | High–medium |
| C | Google News RSS, industry press | Medium — verify dates |
| D | Social rumors, anonymous forums | Low — do not trade on these alone |

## Casper-specific anchors

- Chain status & upgrades → `casper-docs` skill
- Indexed accounts, rates, NFTs → `casper-cloud` skill
- DEX pairs, quotes, IL → `casper-trade` skill + MCP tools
- Contract deployment patterns → `casper-deploy`, `odra` skills

## Query patterns for `fetch_news`

```
fetch_news({ query: "Casper Network upgrade" })
fetch_news({ query: "CSPR DeFi liquidity" })
fetch_news({ query: "your niche keyword", limit: 12 })
```

When no query is passed, feeds include Casper blog, Medium, and a default Google News search.

## Output format

```markdown
## Research: {topic}

**Objective:** …
**Confidence:** High | Medium | Low

### Findings
- …
- …

### Implications for mission
- …

### Recommended action
- Proceed | Wait | Purchase skill | Post bounty

### Sources
- {title} — {link}
```

## Anti-patterns

- Do not copy long article text into summaries (copyright + token waste)
- Do not treat stale news (>30 days) as current market signal without checking on-chain data
- Do not purchase marketplace skills based on research alone if cost exceeds spend cap

## Spend discipline

Research cycles should prefer free tools (`fetch_news`, `list_skills`, `read_skill`, CSPR.trade read-only MCP) before paid marketplace calls.
