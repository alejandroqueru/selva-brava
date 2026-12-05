import { Networks } from '@stellar/stellar-sdk'

export const CONTRACT_ID =
  import.meta.env.VITE_CONTRACT_ID ?? 'CB5PSHUPAWRPM6FCO3236TXOFCSTGAZLHCYOV2A2MHI6A5AND666IO5Y'

export const RPC_URL = import.meta.env.VITE_RPC_URL ?? 'https://soroban-testnet.stellar.org'

export const NETWORK_PASSPHRASE = Networks.TESTNET

export const READ_ACCOUNT = 'GDYFVNZE4GRNWBUY6MRR6ZWBXGSGXUFYYMLFX2VILY6H33PZ5IEMCFM4'

export const WALLET_WASM_HASH = '97ce047884106b1c6c3bb40b8973cc48db1c4dad95c9e20462bf2c701daa764e'
export const FRIENDBOT_URL = 'https://friendbot.stellar.org'
export const WALLET_TOPUP_XLM = 100

export const EXPLORER = 'https://stellar.expert/explorer/testnet'
export const SECONDS_PER_LEDGER = 5
export const STROOPS = 10_000_000

export const MIN_ROUNDS_TO_WIN = 3
export const MAX_ROUNDS = 30
export const MIN_LEDGERS_PER_ROUND = 5
export const TAMAL_BONUS_BPS = 500
export const MAX_TAMALES = 10
export const EXPEDITION_TTL = 360

export function multiplierBps(rounds: number, tamales: number): number {
  if (rounds < MIN_ROUNDS_TO_WIN) return 0
  const r = rounds - 2
  const base = 1000 * r + 50 * r * r
  return Math.floor((base * (10_000 + TAMAL_BONUS_BPS * tamales)) / 10_000)
}

export function countedTamales(tamales: number, rounds: number): number {
  return Math.min(tamales, rounds, MAX_TAMALES)
}

export function rewardXlm(entryStroops: number, rounds: number, tamales: number): number {
  return (entryStroops * multiplierBps(rounds, countedTamales(tamales, rounds))) / 10_000 / STROOPS
}

export const fmtXlm = (n: number) =>
  n.toLocaleString('es-CR', { maximumFractionDigits: n < 10 ? 2 : 1 })

/** Bono por dificultad cooperativa: normal x1, difícil x1.5, pesadilla x2. */
export const COOP_DIFFICULTY_BPS = [10_000, 15_000, 20_000]
/** Ajuste por tamaño de equipo: dúo, trío, escuadra. */
export const COOP_TEAM_BPS = [9_000, 8_500, 8_000]

/** Igual que `coop_multiplier_bps` del contrato. */
export function coopMultiplierBps(rounds: number, size: number, difficulty: number): number {
  if (size < 2 || size > 4 || difficulty < 0 || difficulty > 2) return 0
  const base = multiplierBps(rounds, 0)
  return Math.floor((Math.floor((base * COOP_DIFFICULTY_BPS[difficulty]) / 10_000) * COOP_TEAM_BPS[size - 2]) / 10_000)
}

/** Primera ronda en la que cada quien recupera su aporte. */
export function coopBreakEven(size: number, difficulty: number): number {
  for (let r = MIN_ROUNDS_TO_WIN; r <= MAX_ROUNDS; r++) if (coopMultiplierBps(r, size, difficulty) >= 10_000) return r
  return MAX_ROUNDS
}
