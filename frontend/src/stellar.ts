import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk'
import { StellarWalletsKit } from '@creit.tech/stellar-wallets-kit/sdk'
import { CONTRACT_ID, NETWORK_PASSPHRASE, READ_ACCOUNT, RPC_URL } from './config'

export const server = new rpc.Server(RPC_URL)
const contract = new Contract(CONTRACT_ID)

// ------------------------------------------------------------------ tipos
// Los i128 llegan como bigint; los convertimos a number (stroops caben de sobra).

export interface Expedition {
  seed: string
  entry_fee: number
  started_at: number
  expires_at: number
}

export interface PlayerStats {
  best_rounds: number
  expeditions: number
  claims: number
  total_rounds: number
  total_tamales: number
  total_paid: number
  total_won: number
  best_reward: number
}

export interface BraveEntry {
  player: string
  rounds: number
  reward: number
}

export interface GlobalStats {
  expeditions: number
  claims: number
  total_rounds: number
  total_collected: number
  total_paid_out: number
}

export interface Config {
  admin: string
  token: string
  entry_fee: number
}

export interface ClaimResult {
  rounds: number
  tamales: number
  multiplier_bps: number
  reward: number
  capped: boolean
}

// ---------------------------------------------------------------- errores

const CONTRACT_ERRORS: Record<number, string> = {
  1: '🍂 No hay expedición activa: nunca pagaste o expiró (la selva se quedó la entrada).',
  2: '🌿 Ya tenés una expedición pagada: jugala y cobrala primero.',
  3: 'Número de rondas inválido.',
  4: 'Demasiados tamales: cuenta máximo uno por ronda y 10 en total.',
  5: '⏳ La red todavía no registra tiempo suficiente para esas rondas. Esperá unos segundos.',
  6: 'Monto inválido.',
}

export class GameError extends Error {
  code?: number
  constructor(message: string, code?: number) {
    super(message)
    this.code = code
  }
}

function toGameError(raw: unknown): GameError {
  if (raw instanceof GameError) return raw
  const text = typeof raw === 'string' ? raw : ((raw as Error)?.message ?? String(raw))
  const m = text.match(/Error\(Contract, #(\d+)\)/)
  if (m) {
    const code = Number(m[1])
    return new GameError(CONTRACT_ERRORS[code] ?? `Error del contrato #${code}`, code)
  }
  if (/balance|insufficient|underfunded/i.test(text)) {
    return new GameError('No tenés suficiente XLM de Testnet. Fondeá tu cuenta con Friendbot.')
  }
  if (/reject|declin|cancel|denied|closed/i.test(text)) {
    return new GameError('Firma cancelada en la wallet.')
  }
  if (/not found/i.test(text)) {
    return new GameError('Tu cuenta no existe en Testnet. Fondeala con Friendbot primero.')
  }
  return new GameError(text.length > 220 ? text.slice(0, 220) + '…' : text)
}

const addr = (a: string) => new Address(a).toScVal()
const u32 = (n: number) => nativeToScVal(n, { type: 'u32' })

function normalize<T>(value: unknown): T {
  return JSON.parse(
    JSON.stringify(value, (k, v) =>
      typeof v === 'bigint' ? (k === 'seed' ? v.toString() : Number(v)) : v,
    ),
  ) as T
}

// ---------------------------------------------------------------- lectura

async function read<T>(method: string, ...args: xdr.ScVal[]): Promise<T> {
  const tx = new TransactionBuilder(new Account(READ_ACCOUNT, '0'), {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(contract.call(method, ...args))
    .setTimeout(30)
    .build()
  const sim = await server.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(sim)) throw toGameError(sim.error)
  return normalize<T>(sim.result ? scValToNative(sim.result.retval) : null)
}

export const getConfig = () => read<Config>('config')
export const getPool = () => read<number>('pool')
export const getExpedition = (p: string) => read<Expedition | null>('get_expedition', addr(p))
export const getPlayer = (p: string) => read<PlayerStats>('get_player', addr(p))
export const getLeaderboard = () => read<BraveEntry[]>('leaderboard')
export const getStats = () => read<GlobalStats>('stats')

export async function getLatestLedger(): Promise<number> {
  return (await server.getLatestLedger()).sequence
}

// -------------------------------------------------------------- escritura

async function invoke<T>(
  source: string,
  method: string,
  args: xdr.ScVal[],
  onStatus?: (s: string) => void,
): Promise<{ value: T; hash: string }> {
  try {
    onStatus?.('Preparando transacción…')
    const account = await server.getAccount(source)
    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(contract.call(method, ...args))
      .setTimeout(60)
      .build()

    const sim = await server.simulateTransaction(tx)
    if (rpc.Api.isSimulationError(sim)) throw sim.error

    // Margen: la semilla aleatoria de `enter` cambia entre simulación y ejecución.
    const res = sim.transactionData.build().resources
    const fee = Math.ceil(Number(sim.minResourceFee) * 1.25) + 10_000
    sim.transactionData
      .setResources(Math.ceil(res.instructions * 1.2), res.diskReadBytes, res.writeBytes + 64)
      .setResourceFee(fee)
    sim.minResourceFee = String(fee)
    const prepared = rpc.assembleTransaction(tx, sim).build()

    onStatus?.('Firmá en tu wallet…')
    const { signedTxXdr } = await StellarWalletsKit.signTransaction(prepared.toXDR(), {
      networkPassphrase: NETWORK_PASSPHRASE,
      address: source,
    })

    onStatus?.('Enviando a Testnet…')
    const sent = await server.sendTransaction(
      TransactionBuilder.fromXDR(signedTxXdr, NETWORK_PASSPHRASE),
    )
    if (sent.status === 'ERROR') {
      throw new Error('La red rechazó la transacción. Revisá tu saldo de XLM en Testnet.')
    }

    onStatus?.('Esperando confirmación…')
    const final = await server.pollTransaction(sent.hash, {
      attempts: 30,
      sleepStrategy: () => 1000,
    })
    if (final.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      throw new Error(`La transacción falló (${final.status}). Hash: ${sent.hash}`)
    }
    const value = final.returnValue ? scValToNative(final.returnValue) : null
    return { value: normalize<T>(value), hash: sent.hash }
  } catch (e) {
    throw toGameError(e)
  }
}

export const enter = (player: string, onStatus?: (s: string) => void) =>
  invoke<Expedition>(player, 'enter', [addr(player)], onStatus)

export const claim = (
  player: string,
  rounds: number,
  tamales: number,
  onStatus?: (s: string) => void,
) => invoke<ClaimResult>(player, 'claim', [addr(player), u32(rounds), u32(tamales)], onStatus)
