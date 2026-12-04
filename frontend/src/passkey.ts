import { Keypair } from '@stellar/stellar-sdk'
import {
  MercuryIndexer,
  PasskeyKit,
  PasskeySigner,
  SignerKey,
  type CreateWalletResult,
  type WalletCandidate,
  type WalletCandidateLookup,
} from 'passkey-kit'
import { LocalStorageAdapter } from 'passkey-kit/storage'
import { xdr as xdr16 } from 'stellar-sdk-v16'
import { NETWORK_PASSPHRASE, RPC_URL, WALLET_WASM_HASH } from './config'

const SESSION_KEY = 'selva:passkey'
const GAS_KEY = 'selva:gas'

export interface PasskeySession {
  keyId: string
  contractId: string
}

let kit: PasskeyKit | null = null

function getKit(): PasskeyKit {
  kit ??= new PasskeyKit({
    rpcUrl: RPC_URL,
    networkPassphrase: NETWORK_PASSPHRASE,
    walletWasmHash: WALLET_WASM_HASH,
    storage: new LocalStorageAdapter(),
  })
  return kit
}

export function passkeySession(): PasskeySession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    return raw ? (JSON.parse(raw) as PasskeySession) : null
  } catch {
    return null
  }
}

function saveSession(s: PasskeySession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(s))
}

export function forgetPasskey() {
  localStorage.removeItem(SESSION_KEY)
  kit?.disconnect()
}

export function gasKeypair(): Keypair {
  const secret = localStorage.getItem(GAS_KEY)
  if (secret) return Keypair.fromSecret(secret)
  const kp = Keypair.random()
  localStorage.setItem(GAS_KEY, kp.secret())
  return kp
}

export async function createWalletCarrier(user: string): Promise<CreateWalletResult> {
  return getKit().createWallet('Selva Brava', user)
}

export async function finishWalletCreation(created: CreateWalletResult, hash: string): Promise<PasskeySession> {
  await getKit().confirmWalletCreation(created, hash)
  const session = { keyId: created.keyIdBase64, contractId: created.contractId }
  saveSession(session)
  return session
}

export type BirthFinder = (contractId: string) => Promise<WalletCandidate | null>

async function lookupWallets(keyId: string, findBirth: BirthFinder): Promise<WalletCandidateLookup> {
  const indexer = MercuryIndexer.forNetwork({}, NETWORK_PASSPHRASE)
  if (!indexer) return { complete: false, candidates: [] }
  const lookup = await indexer.findWallets(SignerKey.Secp256r1(keyId))
  if (lookup.complete || lookup.schema !== 2 || lookup.incompleteReasons?.length) return lookup
  const candidates: WalletCandidate[] = []
  for (const c of lookup.candidates) {
    if (c.incompleteReasons?.some((r) => r !== 'missing_birth')) return lookup
    const birth = await findBirth(c.contractId)
    if (!birth) return lookup
    candidates.push(birth)
  }
  return { schema: 2, complete: true, indexedThroughLedger: lookup.indexedThroughLedger ?? 0, candidates }
}

export async function connectPasskey(findBirth: BirthFinder): Promise<PasskeySession> {
  const k = getKit()
  const res = await k.connectWallet({ getWalletCandidates: (keyId) => lookupWallets(keyId, findBirth) })
  const session = { keyId: res.keyIdBase64, contractId: res.contractId }
  saveSession(session)
  return session
}

export async function signEntryWithPasskey(session: PasskeySession, entryXdr: string, expiration: number): Promise<string> {
  const k = getKit()
  if (k.contractId !== session.contractId) await k.connectWallet({ keyId: session.keyId })
  const entry = xdr16.SorobanAuthorizationEntry.fromXDR(entryXdr, 'base64')
  const signed = await k.signAuthEntry(entry, new PasskeySigner(session.keyId), { expiration })
  return signed.toXDR('base64')
}
