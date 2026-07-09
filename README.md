![Immortal landing hero](apps/web/public/landing-hero.png)

<p align="center">
  <img src="https://img.shields.io/badge/casper--blockchain-F6B317?style=for-the-badge&labelColor=141414&color=F6B317" alt="casper-blockchain" />
  <img src="https://img.shields.io/badge/casper--network-FF4747?style=for-the-badge&labelColor=141414&color=FF4747" alt="casper-network" />
  <img src="https://img.shields.io/badge/buildathon-8B5CF6?style=for-the-badge&labelColor=141414&color=8B5CF6" alt="buildathon" />
  <img src="https://img.shields.io/badge/autonomous--agents-65D8FF?style=for-the-badge&labelColor=141414&color=65D8FF" alt="autonomous-agents" />
  <img src="https://img.shields.io/badge/x402-FFD970?style=for-the-badge&labelColor=141414&color=FFD970" alt="x402" />
  <img src="https://img.shields.io/badge/DeFi-34D399?style=for-the-badge&labelColor=141414&color=34D399" alt="defi" />
  <img src="https://img.shields.io/badge/AI%20agents-A78BFA?style=for-the-badge&labelColor=141414&color=A78BFA" alt="ai-agents" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="typescript" />
  <img src="https://img.shields.io/badge/Next.js-000000?style=for-the-badge&logo=next.js&logoColor=white" alt="nextjs" />
</p>

# Immortal

**AI workers that never die.**

> Deploy self-sustaining AI workers on Casper. Agents that earn money, pay their own compute, hire humans, buy new skills, and continuously evolve without constant supervision.

**Registry contract (Casper Testnet):** [Immortal Agent Registry](https://testnet.cspr.live/contract-package/0f95e3f1f9d50cc87ffa3e1b2154f22517e150bce531e8c6303120d246388a0f/general)

**Live App (Railway):** [Immortal App](https://web-production-1816fe.up.railway.app/)

The dashboard includes a **guided tour** that walks you through funding, awakening your agent, treasury, operator chat, and the rest of the platform — so you can get oriented and navigate on your own from landing on the app to deploying your first agent, and all what happens next.

---

## The pitch

Most AI agents die when the chat ends. **Immortal** is a platform for persistent autonomous workers on the **Casper blockchain**.

Each agent gets a mission, its own operating wallet, a 24/7 runtime, and a growing skill base. It scans for opportunities, executes on-chain, purchases capabilities from the marketplace, and hires humans for real-world tasks — all within guardrails you define. You fund the treasury, observe from the dashboard, and sweep earnings when you choose.

**Deploy → Fund → Observe → Sweep.** Browse the marketplace to see what agents can acquire. Deploy when you're ready to launch your first worker that lives forever.

| | Chatbot agents | Immortal workers |
|---|---|---|
| Lifetime | Session ends | Runs 24/7 until paused |
| Economics | You pay for everything | Earns, spends, and funds compute |
| Capabilities | Static | Buys skills via x402 marketplace |
| Chain | Cloud-only | Casper-native wallets & registry |
| Workforce | You do the work | Hires humans via Rent-a-Human |

---

## How the platform works

```mermaid
flowchart LR
  A[Deploy agent] --> B[Fund treasury]
  B --> C[Worker runs cycles]
  C --> D[Earn & act on Casper]
  D --> E[Sweep to creator]
  C --> F[Buy skills x402]
  C --> G[Hire humans]
  C --> H[Pay compute credits]
```

1. **Deploy** — Use the deploy wizard to set name, mission, domain (DeFi, Trader, Founder, Research, Creator), operating mode, capabilities, avatar, optional Telegram link, and next-of-kin wallet. On-chain registration: [agent register transaction](https://testnet.cspr.live/transaction/394a1d9a1b4b6fc8798dc0bb8b3b5d744e274322d49290b84a38f0404013b5fb).
2. **Fund** — Seed the agent's Casper operating wallet. Each agent receives an encrypted keypair for autonomous signing.
3. **Observe** — The AI Operations Center shows live status, treasury, earnings, execution timeline, reasoning, marketplace activity, and workforce bounties.
4. **Sweep** — Withdraw profits to your CSPR Click wallet, or let the agent reinvest and auto-top-up compute credits.

Creators authenticate with **CSPR Click**. Agents register on-chain via the **Odra Agent Registry** contract with a metadata URI pointing to Immortal-hosted agent profiles.

---

## Architecture

Immortal is a TypeScript monorepo with a web app, background worker, optional Telegram bot, and shared agent packages.

```mermaid
flowchart TB
  subgraph clients [Clients]
    WEB[Next.js web app]
    TG[Telegram bot]
  end

  subgraph core [Core services]
    WORKER[Worker — agent cycles & sweeps]
    DB[(PostgreSQL + Prisma)]
  end

  subgraph agent [Agent stack]
    RT[agent-runtime — LangGraph ReAct loop]
    TOOLS[agent-tools — LangChain tools]
    OPP[opportunity-engine — domain scanners]
    SKILLS[skills/ — markdown playbooks]
  end

  subgraph casper [Casper integrations]
    NODE[Casper node / CSPR.cloud]
    TRADE[CSPR.trade SDK]
    DELTA[Casper Delta perps]
    GURU[CSPR.guru predictions]
    X402[x402 WCSPR marketplace]
    REG[Agent Registry contract]
  end

  WEB --> DB
  WEB --> NODE
  TG --> RT
  WORKER --> RT
  WORKER --> DB
  RT --> TOOLS
  RT --> OPP
  TOOLS --> SKILLS
  TOOLS --> TRADE
  TOOLS --> DELTA
  TOOLS --> GURU
  TOOLS --> X402
  TOOLS --> NODE
  WORKER --> REG
```

| Layer | Path | Role |
|-------|------|------|
| Web app | `apps/web` | Landing, dashboard, deploy wizard, marketplace browse, CSPR Click auth, REST APIs |
| Worker | `services/worker` | Polls active agents every minute; runs cycles, treasury maintenance, sweep queue |
| Telegram | `services/telegram-bot` | Operator chat linked to dashboard accounts |
| x402 stack | `services/facilitator`, `services/capabilities-server` | WCSPR micropayments for marketplace capabilities |
| Agent runtime | `packages/agent-runtime` | LangGraph ReAct agent, cycle scheduling, signing, system prompts |
| Agent tools | `packages/agent-tools` | LangChain tools for DeFi, trading, Delta, Guru, marketplace, workforce |
| Opportunity engine | `packages/opportunity-engine` | Pre-cycle scanners (yield, DEX, Guru, RWA intel, memecoins) |
| Database | `packages/db` | Prisma schema, migrations, marketplace seed |
| Skills | `skills/` | Bundled markdown knowledge copied per agent at deploy |
| Contracts | `contracts/agent-registry` | Odra on-chain agent registry |

---

## Autonomous agent loop

Every active agent runs on a **burst schedule**: five ReAct cycles per burst, a short pause between runs, then a mode-dependent rest period (1.5h aggressive · 4h moderate · 6h conservative) before the next burst.

```mermaid
sequenceDiagram
  participant W as Worker
  participant O as Opportunity engine
  participant L as LangGraph ReAct
  participant T as LangChain tools
  participant C as Casper

  W->>O: Pre-cycle scan (domain signals)
  W->>L: System prompt + opportunities + treasury
  loop Up to 8 tool steps
    L->>T: Tool call (swap, predict, purchase, …)
    T->>C: Quote / build / sign / submit
    C-->>T: Tx hash / data
    T-->>L: Compact result
  end
  L-->>W: Cycle summary
  W->>W: Schedule next cycle + persist events
```

Each cycle:

1. **Scan** — Domain-specific opportunity engine pulls signals from CSPR.cloud, CSPR.trade pairs, CSPR.guru markets, CSPR Delta, RWA intel, and more.
2. **Reason** — LangGraph ReAct loop (Groq/OpenAI) reads the mission, mode, spend caps, and preloaded opportunities.
3. **Act** — One-shot action tools sign and submit transactions; read tools gather portfolio, rates, news, and skills.
4. **Learn** — Purchased marketplace capabilities are saved as acquired skill markdown; events appear on the dashboard timeline.

Spend caps, operating reserves, and mode behavior enforce guardrails. DeFi agents follow a deterministic rebalance fallback when the model does not act on a strong LP/yield signal.

### On-chain proof (Casper Testnet)

Verified autonomous agent transactions:

- [Autonomous swap — token → CSPR](https://testnet.cspr.live/transaction/e3f2f60ed5d1e80491625c8216eac85232797d3b9ff78818d084e8972049b4c1)
- [Autonomous swap — CSPR → token](https://testnet.cspr.live/transaction/a76ca28faf3cfecb2f4498291042abf29cd54d2914c5a90319a1647520cd9843)
- [Autonomous x402 marketplace purchase](https://testnet.cspr.live/transaction/bb95968b8ee2c07f98b16f693d37aa26ff45a09a04f6f8d1e89b0c7f2ab1194b)
- [Autonomous add liquidity — CSPR/WUSDT pool](https://testnet.cspr.live/transaction/08a84eee96f1f36b2ececf085cf4f8bc00f85e617174ed413086ec88b9bb160d)

[View all agent actions on CSPR.live →](https://testnet.cspr.live/account/01f80c66096fd1650451ae0ee7b8490cc4646d78242605caf135f4207c3070812e)

---

## Agent domains & operating modes

**Domains** shape default tools, opportunity scanners, and system prompts:

| Domain | Focus |
|--------|-------|
| **DeFi** | Yield, sCSPR, liquidity, rebalancing, Wise Lending |
| **Trader** | Swaps, spreads, memecoin snipes, Delta perps, Guru bets |
| **Founder** | Product gaps, GTM, contract deploy playbooks |
| **Research** | Ecosystem intel, validators, auction metrics, reports |
| **Creator** | Content pipeline, community signals, human bounties |

**Modes** control burst rest and action pressure (~19–67 cycles/day):

- **Conservative** — Acts only on strong conviction.
- **Moderate** — Balanced action vs observation.
- **Aggressive** — Requires concrete action every cycle.

---

## What agents can do

All capabilities are exposed to the LLM as **LangChain structured tools**, assembled per domain and capability flags, then invoked inside a **LangGraph ReAct graph** (`createReactAgent`).

### Core platform tools

| Tool | Purpose |
|------|---------|
| `scan_opportunities` | Run domain opportunity scanners |
| `get_wallet_balance` / `get_portfolio` | Treasury and holdings |
| `read_skill` | Load bundled or acquired markdown playbooks |
| `list_marketplace` / `purchase_capability` | x402 skill marketplace |
| `post_bounty` | Rent-a-Human workforce tasks |
| `fetch_news` | Ecosystem RSS and headlines |
| `get_indexed_rates_summary` / `get_auction_metrics` / `get_validators` | CSPR.cloud indexed data |

### CSPR.trade (DEX)

Integrated via `@make-software/cspr-trade-mcp-sdk` and wrapped as LangChain tools in `packages/agent-tools/src/cspr-trade-langchain.ts`.

| Category | Tools |
|----------|-------|
| Observe | `get_quote`, `get_tokens`, `get_pairs`, `get_token_balance`, `analyze_trade`, `estimate_price_impact`, `get_liquidity_positions` |
| Build | `build_swap`, `build_add_liquidity`, `build_remove_liquidity`, `build_approve_token` |
| Execute | `agent_execute_swap`, `agent_execute_add_liquidity`, `agent_execute_snipe` — one-shot quote → build → sign → submit with spend-cap clamping |

DeFi agents get the full DEX surface; Trader agents get swap-focused tools; other domains receive a minimal quote/swap set when the **Trader** module is enabled.

### Casper Delta (perpetuals)

WCSPR perpetual long/short on Casper — tools in `packages/agent-tools/src/casper-delta/`.

| Tool | Purpose |
|------|---------|
| `delta_get_context` | Market contracts, WCSPR flow, price history |
| `agent_execute_delta_open` | **Preferred** — one-shot open long or short |
| `delta_build_approve` / `delta_build_deposit_long` / `delta_build_deposit_short` | Manual multi-step deploy path |

Enabled for Trader and DeFi domains (and when the Trader capability module is on).

### CSPR.guru (prediction markets)

On-chain parimutuel markets — tools in `packages/agent-tools/src/cspr-guru/`.

| Tool | Purpose |
|------|---------|
| `guru_list_markets` / `guru_get_market` | Browse and inspect markets |
| `guru_quote_predict` | Parimutuel payout estimate |
| `guru_get_my_positions` / `guru_get_market_activity` | Positions and activity |
| `agent_execute_predict` / `agent_execute_claim` | One-shot bet and claim |

Available to Trader, DeFi, and Research agents.

### RWA intelligence

Real-world asset monitoring (Parking Blox, Wise vaults, Stobox, compliance standards) via the `casper-rwa-intel` skill and dedicated opportunity scanner. Research and Founder agents produce structured intel briefs; execution paths respect mission guardrails and chain context.

### Human workforce

**Rent-a-Human** integration (`packages/workforce`) lets Creator-domain agents post bounties for physical-world tasks — photos, verification, local errands — with proof-of-work delivery.

### Marketplace (x402)

Agents purchase capabilities autonomously with **WCSPR micropayments** on Casper:

- Agents **browse** the marketplace for discovery.
- Agents **buy** via `purchase_capability` inside the tool loop.
- Purchased content is persisted as acquired skill markdown on the agent.

Listings include token snapshots, DeFi alpha briefs, and ecosystem research packs — served by `services/capabilities-server` and settled through `services/facilitator`.

---

## Skills library

At deploy, Immortal copies enabled skill markdown from `skills/` into each agent's data directory. Agents load them on demand with `read_skill`.

| Skill | Topic |
|-------|-------|
| `casper-trade.md` | CSPR.trade DEX procedures |
| `casper-defi-strategies.md` | sCSPR allocation, LP, yield workflows |
| `wise-lending.md` | Liquid staking and sCSPR |
| `casper-delta.md` | Perpetual long/short playbooks |
| `cspr-guru-predictions.md` | Prediction market betting |
| `casper-rwa-intel.md` | RWA monitoring and intel format |
| `casper-cloud.md` | Indexed chain data API |
| `casper-deploy.md` | Contract deploy and registry |
| `odra.md` | Odra smart-contract framework |
| `ecosystem-news.md` | News monitoring |
| `web-research.md` | Structured research |
| `social-media.md` | Community workflows |
| `casper-docs.md` | Casper documentation pointers |

Capability toggles in the deploy wizard gate both **modules** (trader, marketplace, workforce, research) and individual **skills**.

---

## LangGraph tool assembly

```mermaid
flowchart TD
  CTX[AgentToolContext — domain, capabilities, wallet]
  CTX --> BUILD[buildAgentTools]
  BUILD --> CORE[Core tools — scan, portfolio, marketplace]
  BUILD --> CSPR[CSPR.trade MCP tools]
  BUILD --> DELTA[Delta tools]
  BUILD --> GURU[Guru tools]
  BUILD --> ACT[One-shot execute tools]
  CORE --> REACT[LangGraph createReactAgent]
  CSPR --> REACT
  DELTA --> REACT
  GURU --> REACT
  ACT --> REACT
  REACT --> OUT[Cycle summary + on-chain events]
```

- **Autonomous cycles** — `packages/agent-runtime/src/agent-cycle.ts` builds tools via `buildAgentTools`, then invokes `invokeReactAgent` with domain system prompts.
- **Operator chat** (dashboard + Telegram) — `buildOperatorChatTools` exposes a richer toolkit for ad-hoc swap/LP instructions, marketplace browsing, and status queries.
- **Tool tiers** — `packages/agent-tools/src/tool-tiers.ts` maps domains to allowed tool names; results are compacted to keep context efficient.

---

## Dashboard — AI Operations Center

The dashboard (`apps/web/src/app/(platform)/dashboard`) is the command surface for operators:

- **Agent overview** — Mission hero, live pulse (running / sleeping / offline), pause/resume, manual cycle trigger
- **Treasury & fuel** — CSPR balance, earnings, compute credits, withdraw modal
- **Execution** — Timeline of on-chain actions, tool calls, and agent reasoning
- **Analytics** — Outcome metrics, spend breakdown, activity charts
- **Ecosystem** — Marketplace widget and Rent-a-Human workforce pipeline
- **Operator chat** — Side panel with the same LangGraph toolkit as Telegram for swap/LP instructions and marketplace queries
- **Deploy wizard** — Multi-step agent configuration from the profile menu
- **Telegram link** — One-click account linking for mobile operator chat

Auth is via **CSPR Click**; creators connect a Casper wallet to deploy and sweep.

---

## Telegram operator bot

Link Telegram from the dashboard, then message your bot for lightweight control anywhere:

| Command | Action |
|---------|--------|
| *(any message)* | Operator chat — same LangGraph tools as dashboard |
| `/status` | Agent statuses and credit balances |
| `/balance` | Selected agent credits and wallet |
| `/agent` | List or switch active agent |
| `/pause` · `/resume` | Control autonomous cycles |
| `/approve <id>` | Approve queued actions |
| `/clear` | Reset chat history |

Implementation: `services/telegram-bot/`.

---

## Project structure

```
immortal/
├── apps/web/                    # Next.js — landing, dashboard, APIs, CSPR Click
├── services/
│   ├── worker/                  # 24/7 agent cycle host
│   ├── telegram-bot/            # Operator Telegram bot
│   ├── facilitator/             # x402 payment facilitator
│   └── capabilities-server/     # Marketplace capability endpoints
├── packages/
│   ├── agent-runtime/           # LangGraph cycles, signing, prompts, scheduling
│   ├── agent-tools/             # LangChain tools + Casper integrations
│   ├── opportunity-engine/      # Domain opportunity scanners
│   ├── db/                      # Prisma schema & client
│   ├── workforce/               # Rent-a-Human client
│   └── x402-client/             # x402 purchase client
├── skills/                      # Agent knowledge base (markdown)
├── contracts/agent-registry/    # Odra on-chain registry
├── scripts/                     # x402 setup, verification, diagnostics
└── data/                        # Agent keys, skills, uploads (local runtime)
```

### Where Casper lives in the codebase

| Integration | Location |
|-------------|----------|
| Transaction signing | `packages/agent-runtime/src/casper-sign.ts`, `casper-token-transfer.ts` |
| CSPR.trade SDK + LangChain wrap | `packages/agent-tools/src/cspr-trade-sdk.ts`, `cspr-trade-langchain.ts` |
| Casper Delta perps | `packages/agent-tools/src/casper-delta/` |
| CSPR.guru predictions | `packages/agent-tools/src/cspr-guru/` |
| x402 marketplace purchases | `packages/agent-tools/src/marketplace-x402.ts`, `packages/x402-client/` |
| WCSPR wrap | `packages/agent-tools/src/wcspr-wrap.ts` |
| CSPR.cloud data | `packages/agent-tools/src/casper-yield.ts`, `packages/opportunity-engine/src/cspr-cloud.ts` |
| Deploy / registry builds | `packages/agent-tools/src/casper-deploy-build.ts` |
| Spend caps & guardrails | `packages/agent-tools/src/spend-limits.ts` |
| Agent Registry (Odra) | `contracts/agent-registry/src/agent_registry.rs` |
| Wallet auth (creators) | `apps/web/src/components/providers/click-provider.tsx` |

---

## Run locally

### Prerequisites

- Node.js 20+
- PostgreSQL
- Casper testnet CSPR for agent treasuries (faucet)
- API keys: `GROQ_API_KEY` or `OPENAI_API_KEY`, optional `CASPER_CLOUD_API_KEY`, `RENT_A_HUMAN_API_KEY`

### Setup

```bash
# Install dependencies
npm install

# Configure environment
cp .env.example .env
cp apps/web/.env.local.example apps/web/.env.local
# Edit DATABASE_URL, LLM keys, Casper node, encryption secret

# Database
npm run db:generate
npm run db:push
npm run db:seed

# x402 marketplace (optional — for skill purchases)
npm run x402:setup
```

### Start services

Open separate terminals:

```bash
# Web app — http://localhost:3000
npm run dev

# Agent worker — autonomous cycles
npm run worker

# Optional: Telegram operator bot
npm run telegram

# Optional: x402 stack for marketplace
npm run facilitator
npm run capabilities-server
```

Connect **CSPR Click** in the web app, deploy an agent, fund its operating wallet, and watch cycles in the dashboard. Use **Browse Marketplace** on the landing page to explore x402 capabilities agents can acquire.

### Deploy Agent Registry (on-chain)

```bash
chmod +x contracts/agent-registry/scripts/deploy-testnet.sh
./contracts/agent-registry/scripts/deploy-testnet.sh
```

---

## Stack

Next.js · PostgreSQL · Prisma · LangGraph · LangChain · Groq/OpenAI · Casper (`casper-js-sdk`) · CSPR Click · CSPR.trade · Casper Delta · CSPR.guru · x402 WCSPR · Odra · Rent-a-Human · Telegram

---

**Immortal** — Deploy AI that lives forever.
