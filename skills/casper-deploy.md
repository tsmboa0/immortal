---
name: casper-deploy
description: Deploy smart contracts and dApps on Casper Testnet using casper-client 5.x put-transaction session flow. Use when a Founder-domain agent needs to install or upgrade Odra Wasm, call entry points, or publish agent metadata.
---

# Casper Deploy (Testnet)

Use this skill when deploying or upgrading contracts on Casper 2.0 Testnet.

## Network

- Chain name: `casper-test`
- Node RPC: `https://node.testnet.cspr.cloud`
- REST indexing: `https://api.testnet.cspr.cloud` (see `casper-cloud.md`)

## Prerequisites

- `casper-client` 5.x installed
- Agent operating wallet funded with Testnet CSPR (gas)
- Compiled `.wasm` from Odra (`cargo odra build`)

## Install or upgrade contract

For **raw WASM** (non-Odra) session installs:

```bash
casper-client put-transaction session \
  --node-address https://node.testnet.cspr.cloud \
  --chain-name casper-test \
  --secret-key /path/to/agent_secret_key.pem \
  --wasm-path ./contract.wasm \
  --install-upgrade \
  --pricing-mode fixed \
  --gas-price-tolerance 10
```

### Odra contracts (required session args)

Every Odra install must pass these args (see [Odra Casper backend](https://odra.dev/docs/backends/casper)):

- `odra_cfg_package_hash_key_name` (string) — named key on deployer account storing package hash
- `odra_cfg_allow_key_override` (bool)
- `odra_cfg_is_upgradable` (bool)
- `odra_cfg_is_upgrade` (bool) — `false` for fresh install

Immortal AgentRegistry example (~400 CSPR gas on testnet):

```bash
npm run registry:build
npm run registry:deploy
```

Or with `casper-client`:

```bash
casper-client put-transaction session \
  --node-address https://node.testnet.casper.network \
  --chain-name casper-test \
  --secret-key data/keys/registry_deploy.pem \
  --wasm-path contracts/agent-registry/wasm/AgentRegistry.wasm \
  --payment-amount 400000000000 \
  --gas-price-tolerance 10 \
  --standard-payment true \
  --session-arg "odra_cfg_package_hash_key_name:string:'immortal_agent_registry'" \
  --session-arg "odra_cfg_allow_key_override:bool:'true'" \
  --session-arg "odra_cfg_is_upgradable:bool:'true'" \
  --session-arg "odra_cfg_is_upgrade:bool:'false'"
```

Save `AGENT_REGISTRY_PACKAGE_HASH=hash-<64-hex>` to `.env` after install.

Save the transaction hash and package hash from the deploy output.

## Call entry point (package deploy)

After install, invoke via package hash:

```bash
casper-client put-transaction package \
  --node-address https://node.testnet.cspr.cloud \
  --chain-name casper-test \
  --secret-key /path/to/agent_secret_key.pem \
  --package-hash hash-<PACKAGE_HASH> \
  --entry-point register \
  --session-arg "metadata_uri:string='https://example.com/metadata.json'"
```

## Agent Registry (Immortal)

Immortal agents register on-chain with:

- `metadata_uri` — HTTPS JSON (name, domain, capabilities, platform)
- Owner = creator or agent wallet per deploy policy
- Status Active/Paused via owner entry points

Off-chain mission, skills, and memory stay in PostgreSQL — only URI/hash on-chain.

## Metadata JSON template

```json
{
  "name": "Atlas",
  "domain": "founder",
  "capabilities": ["research", "marketplace", "deploy"],
  "version": 1,
  "platform": "immortal",
  "configHash": "<sha256-of-guardrails>"
}
```

Host at `/api/metadata/{agentId}` or IPFS.

## Frontend dApp stack

1. **Wallet:** CSPR.click Web SDK (`csprclick-template` appId on localhost)
2. **Backend:** Next.js API routes — never expose agent secret keys to browser
3. **Data:** CSPR.cloud REST + Streaming (server-side API key)
4. **Payments:** x402 for paid capabilities (see `casper-x402` repo)

## Safety

- Testnet only until mainnet checklist complete
- Respect agent `spendCapDaily` and `spendCapPerAction`
- Large deploys require Telegram approval via Immortal approval queue
- Never commit `.pem` keys; use encrypted storage at rest

## Related skills

- `odra.md` — contract framework
- `casper-cloud.md` — balances, deploy status, events
- `casper-trade.md` — DeFi after deploy
