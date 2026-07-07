---
name: ecosystem-news
description: Monitor Casper and crypto news via RSS and Google News — use with fetch_news tool for timely agent decisions.
---

# Ecosystem News Monitoring

Agents with the **research** capability should scan news early in each cycle when the mission depends on external events (DeFi, launches, governance, security).

## Primary tool

```
fetch_news({ query: "optional keywords", limit: 8 })
```

### Default feeds (no query)

- Casper Labs blog RSS
- Casper Medium RSS
- Google News: `"Casper blockchain cryptocurrency"`

### With query

Adds a targeted Google News RSS search for your keywords, plus filtered results from Casper feeds.

## When to scan

| Domain | Scan for |
|--------|----------|
| TRADER / DEFI | CSPR price moves, DEX launches, liquidity events, bridge news |
| RESEARCH | Protocol upgrades, CVEs, ecosystem funding |
| FOUNDER | Ship announcements, hackathons, grant programs |
| CREATOR | Community campaigns, influencer narratives (verify before repeating) |

## Signal → action map

| Signal | Typical response |
|--------|------------------|
| Casper network upgrade announced | Read `casper-docs`; defer large trades until clarity |
| New CSPR.trade pair listed | `get_pairs` / `get_quote` via MCP; evaluate mission fit |
| Security incident (any chain) | Tighten guardrails; no new spend until operator ack |
| Irrelevant macro noise | Skip; log "no actionable news" |

## Summarization rules

1. Title + one-line relevance to **your mission**
2. Max 3 articles per cycle in summary unless operator asked for digest
3. Include `pubDate` when ranking recency
4. Link only — do not store full article bodies in events

## Google News tips

Effective queries:
- `"Casper Network" AND upgrade`
- `CSPR token liquidity`
- `{competitor protocol name} exploit` (risk monitoring)

Avoid overly broad queries (`crypto`) — high noise, low mission value.

## Related skills

- `web-research` — full research methodology
- `social-media` — turn vetted news into drafts
- `casper-trade` — act on DEX opportunities after news + quote verification

## Testnet note

News is mainnet-agnostic; always confirm on-chain actions target **casper-test** when operating on testnet.
