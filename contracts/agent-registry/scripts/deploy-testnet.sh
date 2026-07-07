#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
CONTRACT="$ROOT/contracts/agent-registry"
WASM="$CONTRACT/wasm/AgentRegistry.wasm"
KEY="${AGENT_REGISTRY_SECRET_KEY:-$ROOT/data/keys/registry_deploy.pem}"

echo "Building Agent Registry (Odra)..."
cd "$CONTRACT"
cargo odra build

if [[ ! -f "$KEY" ]]; then
  echo "Missing deploy key at $KEY — set AGENT_REGISTRY_SECRET_KEY or run npm run registry:deploy"
  exit 1
fi

echo "Deploying to Casper Testnet..."
casper-client put-transaction session \
  --node-address "${CASPER_NODE:-https://node.testnet.casper.network}" \
  --chain-name "${CASPER_CHAIN:-casper-test}" \
  --secret-key "$KEY" \
  --wasm-path "$WASM" \
  --payment-amount "${CASPER_REGISTRY_INSTALL_MOTES:-400000000000}" \
  --gas-price-tolerance 10 \
  --standard-payment true \
  --session-arg "odra_cfg_package_hash_key_name:string:'immortal_agent_registry'" \
  --session-arg "odra_cfg_allow_key_override:bool:'true'" \
  --session-arg "odra_cfg_is_upgradable:bool:'true'" \
  --session-arg "odra_cfg_is_upgrade:bool:'false'"

echo "Done. Save package hash from account named key immortal_agent_registry."
