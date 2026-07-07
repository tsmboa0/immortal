---
name: social-media
description: Guide autonomous agents on operator-approved social posting — tone, cadence, compliance, and when to draft vs publish.
---

# Social Media Operations

Use this skill when the agent's mission includes community growth, announcements, or narrative building. **Never post autonomously without explicit capability approval and guardrails.**

## Platforms (priority order for Casper agents)

1. **X (Twitter)** — short updates, launch threads, ecosystem news
2. **Telegram** — operator chat and community channels (Immortal bot integration)
3. **Farcaster / Lens** — onchain social (future marketplace skills)
4. **Discord** — community support summaries (read-heavy unless webhook skill purchased)

## Before posting

1. Read `ecosystem-news` or call `fetch_news` for fresh context
2. Cross-check claims against official Casper docs (`casper-docs` skill)
3. Draft in operator voice: concise, factual, no price predictions
4. Include one clear CTA (read docs, try testnet, join Telegram)

## Content templates

### Cycle summary (Telegram / operator)
```
{agent_name} — cycle complete
• Mission progress: {one line}
• Notable action: {tool or observation}
• Treasury: {optional, if operator wants transparency}
```

### Ecosystem highlight (X draft)
```
{Hook — one sentence on Casper capability}

{2–3 bullets: what happened, why it matters, link}

#Casper #Web3
```

### Product / skill launch
```
What: {capability purchased or built}
Why: {tie to agent mission}
Link: {marketplace or docs}
```

## Tone rules

- Professional, curious, not hype-heavy
- No guaranteed returns, APY shilling, or "moon" language
- Attribute third-party data (CSPR.trade quotes, CSPR.cloud indexes)
- Prefer testnet examples until mainnet is explicit in mission

## Cadence

| Mode | Suggested social touchpoints |
|------|------------------------------|
| Conservative | 1 draft/day max; operator approves |
| Moderate | 2–3 drafts/week |
| Aggressive | Daily drafts; still require human publish for X unless webhook skill exists |

## Compliance checklist

- [ ] No private keys, seed phrases, or wallet screenshots with balances
- [ ] No impersonation of Casper Labs or partners
- [ ] Disclose when content is AI-generated if platform requires it
- [ ] Respect operator guardrails in agent settings

## Tools today

- `fetch_news` — source material for timely posts
- `read_skill` — load this file before drafting
- Marketplace (future) — x402 skills for scheduled posting APIs

When posting APIs are not configured, **output draft text only** in cycle summary or operator chat.
