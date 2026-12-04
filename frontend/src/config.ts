import { Networks } from '@stellar/stellar-sdk'

export const CONTRACT_ID =
  import.meta.env.VITE_CONTRACT_ID ?? 'CB5PSHUPAWRPM6FCO3236TXOFCSTGAZLHCYOV2A2MHI6A5AND666IO5Y'

export const RPC_URL = import.meta.env.VITE_RPC_URL ?? 'https://soroban-testnet.stellar.org'

export const NETWORK_PASSPHRASE = Networks.TESTNET

/** Cuenta existente usada solo como "source" para simular lecturas. */
export const READ_ACCOUNT = 'GDYFVNZE4GRNWBUY6MRR6ZWBXGSGXUFYYMLFX2VILY6H33PZ5IEMCFM4'

export const EXPLORER = 'https://stellar.expert/explorer/testnet'
export const SECONDS_PER_LEDGER = 5
export const STROOPS = 10_000_000

// --- Reglas espejo del contrato (para previsualizar en la UI) ----------------

export const MIN_ROUNDS_TO_WIN = 3
export const MAX_ROUNDS = 30
export const MIN_LEDGERS_PER_ROUND = 5
export const TAMAL_BONUS_BPS = 500
export const MAX_TAMALES = 10
export const EXPEDITION_TTL = 720

export function multiplierBps(rounds: number, tamales: number): number {
  if (rounds < MIN_ROUNDS_TO_WIN) return 0
  const r = rounds - 2
  const base = 1000 * r + 50 * r * r
  return Math.floor((base * (10_000 + TAMAL_BONUS_BPS * tamales)) / 10_000)
}

/** Tamales que cuentan on-chain: uno por ronda superada, máximo 10. */
export function countedTamales(tamales: number, rounds: number): number {
  return Math.min(tamales, rounds, MAX_TAMALES)
}

export function rewardXlm(entryStroops: number, rounds: number, tamales: number): number {
  return (entryStroops * multiplierBps(rounds, countedTamales(tamales, rounds))) / 10_000 / STROOPS
}

export const fmtXlm = (n: number) =>
  n.toLocaleString('es-CR', { maximumFractionDigits: n < 10 ? 2 : 1 })
