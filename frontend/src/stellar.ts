import {
  Account,
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  StrKey,
  Transaction,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from '@stellar/stellar-sdk'
import { StellarWalletsKit } from '@creit.tech/stellar-wallets-kit/sdk'
import {
  CONTRACT_ID,
  FRIENDBOT_URL,
  NETWORK_PASSPHRASE,
  READ_ACCOUNT,
  RPC_URL,
  STROOPS,
  WALLET_TOPUP_XLM,
  WALLET_WASM_HASH,
} from './config'
import type { WalletCandidate } from 'passkey-kit'
import {
  connectPasskey,
  createWalletCarrier,
  finishWalletCreation,
  gasKeypair,
  passkeySession,
  signEntryWithPasskey,
  type PasskeySession,
} from './passkey'

export const server = new rpc.Server(RPC_URL)
const contract = new Contract(CONTRACT_ID)
const nativeSac = new Contract(Asset.native().contractId(NETWORK_PASSPHRASE))
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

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

export interface CoopEntry {
  host: string
  mates: string[]
  rounds: number
  scared: number
  ledger: number
}

export interface CoopRun {
  mates: string[]
  size: number
  difficulty: number
  started_at: number
}

export interface CoopPot {
  host: string
  size: number
  difficulty: number
  stake: number
  players: string[]
  opened_at: number
  started_at: number
  expires_at: number
}

export interface PotResult {
  rounds: number
  multiplier_bps: number
  each: number
  capped: boolean
  rank: number
}

export interface CoopStats {
  runs: number
  finished: number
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

const CONTRACT_ERRORS: Record<number, string> = {
  1: '🍂 No hay expedición activa: nunca pagaste o expiró (la selva se quedó la entrada).',
  2: '🌿 Ya tenés una expedición pagada: jugala y cobrala primero.',
  3: 'Número de rondas inválido.',
  4: 'Demasiados tamales: cuenta máximo uno por ronda y 10 en total.',
  5: '⏳ La red todavía no registra tiempo suficiente para esas rondas. Esperá unos segundos.',
  6: 'Monto inválido.',
  7: 'No hay partida cooperativa abierta (expiró o ya se registró).',
  8: 'Equipo inválido: de 2 a 4 jugadores, sin repetidos.',
  9: 'Dificultad inválida.',
  10: 'Ya tenés un fondo cooperativo abierto.',
  11: 'La partida ya arrancó: ya no se puede devolver la plata.',
  12: 'Ese fondo ya no existe (se repartió, se canceló o expiró).',
  13: 'El fondo ya está completo o ya pusiste tu parte.',
  14: 'Todavía faltan aportes: la partida no ha arrancado.',
  15: 'Aporte inválido: 1, 2 o 5 veces la entrada.',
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
  if (/NotAllowedError|not allowed|timed out/i.test(text)) {
    return new GameError('🔑 Passkey cancelado o se acabó el tiempo. Intentalo de nuevo.')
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

const i128 = (n: bigint) => nativeToScVal(n, { type: 'i128' })

async function read<T>(method: string, ...args: xdr.ScVal[]): Promise<T> {
  return readFrom<T>(contract, method, ...args)
}

async function readFrom<T>(target: Contract, method: string, ...args: xdr.ScVal[]): Promise<T> {
  const tx = new TransactionBuilder(new Account(READ_ACCOUNT, '0'), {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(target.call(method, ...args))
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

export const getXlmBalance = (a: string) => readFrom<number>(nativeSac, 'balance', addr(a))

export async function getLatestLedger(): Promise<number> {
  return (await server.getLatestLedger()).sequence
}

type Status = ((s: string) => void) | undefined

function buildTx(account: Account, op: xdr.Operation): Transaction {
  return new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(op)
    .setTimeout(60)
    .build()
}

async function prepare(tx: Transaction): Promise<Transaction> {
  const sim = await server.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(sim)) throw sim.error
  const res = sim.transactionData.build().resources
  const fee = Math.ceil(Number(sim.minResourceFee) * 1.25) + 10_000
  sim.transactionData
    .setResources(Math.ceil(res.instructions * 1.2), res.diskReadBytes, res.writeBytes + 64)
    .setResourceFee(fee)
  sim.minResourceFee = String(fee)
  return rpc.assembleTransaction(tx, sim).build()
}

async function submit<T>(signedXdr: string, onStatus: Status): Promise<{ value: T; hash: string }> {
  onStatus?.('Enviando a Testnet…')
  const sent = await server.sendTransaction(TransactionBuilder.fromXDR(signedXdr, NETWORK_PASSPHRASE))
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
}

async function ensureGas(onStatus: Status): Promise<Keypair> {
  const gas = gasKeypair()
  try {
    await server.getAccount(gas.publicKey())
    return gas
  } catch {
    onStatus?.('Preparando la cuenta que paga las comisiones (Friendbot)…')
  }
  const res = await fetch(`${FRIENDBOT_URL}?addr=${gas.publicKey()}`)
  if (!res.ok && res.status !== 400) throw new Error('Friendbot no respondió. Intentalo en un momento.')
  for (let i = 0; i < 15; i++) {
    try {
      await server.getAccount(gas.publicKey())
      return gas
    } catch {
      await sleep(1000)
    }
  }
  throw new Error('No se pudo fondear la cuenta de comisiones con Friendbot.')
}

async function sendAsGas<T>(op: xdr.Operation, gas: Keypair, onStatus: Status) {
  onStatus?.('Preparando transacción…')
  const prepared = await prepare(buildTx(await server.getAccount(gas.publicKey()), op))
  prepared.sign(gas)
  return submit<T>(prepared.toXDR(), onStatus)
}

function authAddress(entry: xdr.SorobanAuthorizationEntry): string | null {
  const creds = entry.credentials
  if (creds.type !== 'sorobanCredentialsAddress' && creds.type !== 'sorobanCredentialsAddressV2') return null
  return Address.fromScAddress(creds.value.address).toString()
}

async function invokeWithPasskey<T>(session: PasskeySession, op: xdr.Operation, onStatus: Status) {
  const gas = await ensureGas(onStatus)
  onStatus?.('Preparando transacción…')
  const tx = buildTx(await server.getAccount(gas.publicKey()), op)
  const sim = await server.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(sim)) throw sim.error
  const expiration = (await getLatestLedger()) + 120
  const auth: xdr.SorobanAuthorizationEntry[] = []
  for (const entry of sim.result?.auth ?? []) {
    if (authAddress(entry) !== session.contractId) {
      auth.push(entry)
      continue
    }
    onStatus?.('🔑 Confirmá con tu passkey (huella, cara o PIN)…')
    const signed = await signEntryWithPasskey(session, entry.toXDR('base64'), expiration)
    auth.push(xdr.SorobanAuthorizationEntry.fromXDR(signed, 'base64'))
  }
  const { func } = tx.operations[0] as Operation.InvokeHostFunction
  return sendAsGas<T>(Operation.invokeHostFunction({ func, auth }), gas, onStatus)
}

async function invoke<T>(
  source: string,
  method: string,
  args: xdr.ScVal[],
  onStatus?: (s: string) => void,
): Promise<{ value: T; hash: string }> {
  try {
    const op = contract.call(method, ...args)
    if (StrKey.isValidContract(source)) {
      const session = passkeySession()
      if (!session || session.contractId !== source) throw new Error('Volvé a entrar con tu passkey.')
      return await invokeWithPasskey<T>(session, op, onStatus)
    }

    onStatus?.('Preparando transacción…')
    const prepared = await prepare(buildTx(await server.getAccount(source), op))

    onStatus?.('Firmá en tu wallet…')
    const { signedTxXdr } = await StellarWalletsKit.signTransaction(prepared.toXDR(), {
      networkPassphrase: NETWORK_PASSPHRASE,
      address: source,
    })
    return await submit<T>(signedTxXdr, onStatus)
  } catch (e) {
    throw toGameError(e)
  }
}

export async function fundPasskeyWallet(contractId: string, onStatus?: Status) {
  try {
    let gas = await ensureGas(onStatus)
    const gasBalance = await getXlmBalance(gas.publicKey()).catch(() => 0)
    if (gasBalance < (WALLET_TOPUP_XLM + 5) * STROOPS) {
      localStorage.removeItem('selva:gas')
      gas = await ensureGas(onStatus)
    }
    onStatus?.(`Cargando ${WALLET_TOPUP_XLM} XLM de prueba a tu wallet…`)
    const op = nativeSac.call('transfer', addr(gas.publicKey()), addr(contractId), i128(BigInt(WALLET_TOPUP_XLM * STROOPS)))
    return await sendAsGas<null>(op, gas, onStatus)
  } catch (e) {
    throw toGameError(e)
  }
}

async function findWalletBirth(contractId: string): Promise<WalletCandidate | null> {
  const filters: rpc.Api.EventFilter[] = [{ type: 'contract', contractIds: [contractId] }]
  const { oldestLedger } = await server.getHealth()
  let res = await server.getEvents({ startLedger: oldestLedger + 1, filters, limit: 1 })
  for (let page = 0; page < 30; page++) {
    const first = res.events[0]
    if (first?.txHash) {
      return {
        contractId,
        birthWasmHash: WALLET_WASM_HASH,
        creationTransactionHash: first.txHash,
        creationLedger: first.ledger,
      }
    }
    const scanned = res.cursor ? Number(BigInt(res.cursor.split('-')[0]) >> 32n) : Infinity
    if (scanned >= res.latestLedger) return null
    res = await server.getEvents({ cursor: res.cursor, filters, limit: 1 })
  }
  return null
}

export async function loginWithPasskey(): Promise<PasskeySession> {
  try {
    return await connectPasskey(findWalletBirth)
  } catch (e) {
    const msg = (e as Error)?.message ?? ''
    if (/resolve a wallet|incomplete or stale/i.test(msg)) {
      throw new GameError('No encontramos una wallet para ese passkey. Si es nuevo, creá tu wallet primero.')
    }
    throw toGameError(e)
  }
}

export async function createPasskeyWallet(user: string, onStatus?: Status): Promise<PasskeySession> {
  try {
    const gas = await ensureGas(onStatus)
    onStatus?.('🔑 Creá tu passkey (huella, cara o PIN)…')
    const created = await createWalletCarrier(user)
    onStatus?.('Creando tu smart wallet en Testnet…')
    const carrier = TransactionBuilder.fromXDR(created.signedTx, NETWORK_PASSPHRASE) as Transaction
    const { func, auth } = carrier.operations[0] as Operation.InvokeHostFunction
    const { hash } = await sendAsGas<null>(Operation.invokeHostFunction({ func, auth: auth ?? [] }), gas, onStatus)
    onStatus?.('Verificando tu wallet…')
    const session = await finishWalletCreation(created, hash)
    await fundPasskeyWallet(session.contractId, onStatus)
    return session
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

export const getCoopBoard = (size: number, difficulty: number) =>
  read<CoopEntry[]>('coop_board', u32(size), u32(difficulty))
export const getCoopStats = () => read<CoopStats>('coop_stats')

export const coopStart = (
  host: string,
  mates: string[],
  size: number,
  difficulty: number,
  onStatus?: (s: string) => void,
) =>
  invoke<CoopRun>(
    host,
    'coop_start',
    [addr(host), xdr.ScVal.scvVec(mates.map(addr)), u32(size), u32(difficulty)],
    onStatus,
  )

export const coopFinish = (host: string, rounds: number, scared: number, onStatus?: (s: string) => void) =>
  invoke<number>(host, 'coop_finish', [addr(host), u32(rounds), u32(scared)], onStatus)

export const getPot = (host: string) => read<CoopPot | null>('get_pot', addr(host))

export const potOpen = (
  host: string,
  size: number,
  difficulty: number,
  stake: number,
  onStatus?: (s: string) => void,
) => invoke<CoopPot>(host, 'pot_open', [addr(host), u32(size), u32(difficulty), i128(BigInt(stake))], onStatus)

export const potJoin = (player: string, host: string, onStatus?: (s: string) => void) =>
  invoke<CoopPot>(player, 'pot_join', [addr(player), addr(host)], onStatus)

export const potLeave = (player: string, host: string, onStatus?: (s: string) => void) =>
  invoke<CoopPot>(player, 'pot_leave', [addr(player), addr(host)], onStatus)

export const potCancel = (host: string, onStatus?: (s: string) => void) =>
  invoke<null>(host, 'pot_cancel', [addr(host)], onStatus)

export const potSettle = (
  caller: string,
  host: string,
  rounds: number,
  scared: number,
  onStatus?: (s: string) => void,
) => invoke<PotResult>(caller, 'pot_settle', [addr(caller), addr(host), u32(rounds), u32(scared)], onStatus)
