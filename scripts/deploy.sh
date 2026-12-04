#!/usr/bin/env bash
# Compila, despliega Selva Brava en Testnet y fondea el pozo de premios.
# Uso: ./scripts/deploy.sh [identidad] [fondo_xlm]
set -euo pipefail

SOURCE="${1:-selva-admin}"
FUND_XLM="${2:-9000}"
NETWORK=testnet
ENTRY_FEE=10000000 # 1 XLM en stroops

if ! stellar keys address "$SOURCE" >/dev/null 2>&1; then
  stellar keys generate "$SOURCE" --network "$NETWORK" --fund
fi

XLM=$(stellar contract id asset --asset native --network "$NETWORK")
stellar contract build

CONTRACT_ID=$(stellar contract deploy \
  --wasm target/wasm32v1-none/release/selva.wasm \
  --source "$SOURCE" --network "$NETWORK" --alias selva \
  -- --admin "$SOURCE" --token "$XLM" --entry_fee "$ENTRY_FEE")
echo "✅ Contrato: $CONTRACT_ID"

stellar contract invoke --id "$CONTRACT_ID" --source "$SOURCE" --network "$NETWORK" \
  -- fund --from "$SOURCE" --amount "$((FUND_XLM * 10000000))"
echo "💰 Pozo fondeado con $FUND_XLM XLM"
echo "VITE_CONTRACT_ID=$CONTRACT_ID" > frontend/.env.production.local
