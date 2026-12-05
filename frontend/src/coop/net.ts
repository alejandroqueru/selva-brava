import { joinRoom, type Room, type UserState, type SharedState, type MessageAction } from 'trystero'
import type { NetMsg } from '../game/engine'

const APP_ID = 'selva-brava.coop.v1'
const BASE = { appId: APP_ID, identity: 'none' as const }
export const MAX_PLAYERS = 4
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export type Difficulty = 0 | 1 | 2
export const DIFFICULTY_NAMES = ['Normal', 'Difícil', 'Pesadilla']
export const TEAM_NAMES: Record<number, string> = { 2: 'Dúo', 3: 'Trío', 4: 'Escuadra' }

export interface RoomInfo {
  code: string
  host: string
  players: number
  max: number
  difficulty: Difficulty
  open: boolean
  /** Aporte por persona en veces la entrada (0 = gratis). Puede faltar en versiones viejas. */
  stake?: number
}

export interface Presence {
  name: string
  address: string | null
  room: RoomInfo | null
  searching: boolean
}

export interface LobbyPeer extends Presence {
  userId: string
  peerId: string
}

export interface Invite {
  code: string
  from: string
  fromAddress: string | null
  difficulty: Difficulty
  players: number
  max: number
  stake?: number
  at: number
}

export interface Member {
  name: string
  address: string | null
  host: boolean
}

export interface RoomSettings {
  difficulty: Difficulty
  max: number
  open: boolean
  match: boolean
  /** Aporte por persona en veces la entrada (0 = gratis). */
  stake: number
  /** lobby → funding (cada quien pone su parte) → playing */
  phase: 'lobby' | 'funding' | 'playing'
  seed: string
  order: string[]
}

/** Aviso a la sala de que alguien repartió el fondo. */
export interface Payout {
  by: string
  rounds: number
  each: number
  rank: number
  capped: boolean
}

export const STAKE_STEPS = [1, 2, 5]

export function randomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  return Array.from(bytes, (b) => CODE_CHARS[b % CODE_CHARS.length]).join('')
}

export function cleanCode(raw: string) {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 4)
}

export class LobbyNet {
  private room: Room
  private presence: UserState<Presence>
  private invite: MessageAction<Invite>

  constructor(me: Presence) {
    this.room = joinRoom(BASE, 'lobby')
    this.presence = this.room.makeUserState<Presence>('presence', me)
    this.invite = this.room.makeAction<Invite>('invite')
    this.presence.set(me).catch(() => {})
  }

  peers(): LobbyPeer[] {
    const all = this.presence.getAll()
    const out: LobbyPeer[] = []
    for (const [userId, p] of Object.entries(all)) {
      const meta = this.presence.getMeta(userId)
      if (!p || !meta || meta.self || !meta.online) continue
      out.push({ ...p, userId, peerId: meta.peerId })
    }
    return out
  }

  onChange(fn: () => void) {
    const a = this.presence.onChange(() => fn())
    const b = this.room.onUserLeave(() => fn())
    return () => {
      a()
      b()
    }
  }

  update(patch: Partial<Presence>) {
    return this.presence.set((prev) => ({ ...prev, ...patch }))
  }

  sendInvite(peerId: string, invite: Invite) {
    return this.invite.send(invite, { target: peerId })
  }

  onInvite(fn: (invite: Invite) => void) {
    return this.invite.onMessage((inv) => fn(inv))
  }

  leave() {
    return this.room.leave()
  }
}

const activeRooms = new Map<string, RoomNet>()

export class RoomNet {
  readonly code: string
  private room: Room
  private profile: UserState<Member>
  private cfg: SharedState<RoomSettings | null>
  private game: MessageAction<NetMsg>
  private bye: MessageAction<string>
  private paid: MessageAction<Payout>
  selfId = ''

  constructor(code: string, me: Member) {
    this.code = code
    activeRooms.get(code)?.leave()
    activeRooms.set(code, this)
    this.room = joinRoom({ ...BASE, maxUsers: MAX_PLAYERS }, `sala-${code}`)
    this.profile = this.room.makeUserState<Member>('member', me)
    this.profile.set(me).catch(() => {})
    this.cfg = this.room.makeState<RoomSettings>('settings', null)
    this.game = this.room.makeAction<NetMsg>('game')
    this.bye = this.room.makeAction<string>('bye')
    this.paid = this.room.makeAction<Payout>('paid')
    this.room.getSelf().then((s) => (this.selfId = s.userId))
  }

  ready() {
    return this.room.getSelf().then((s) => {
      this.selfId = s.userId
      return s.userId
    })
  }

  members(): Record<string, Member> {
    const out: Record<string, Member> = {}
    for (const [id, m] of Object.entries(this.profile.getAll())) {
      const meta = this.profile.getMeta(id)
      if (m && meta && (meta.self || meta.online)) out[id] = m
    }
    return out
  }

  hostId(): string | null {
    return Object.entries(this.members()).find(([, m]) => m.host)?.[0] ?? null
  }

  settings() {
    return this.cfg.get()
  }

  setSettings(next: RoomSettings) {
    return this.cfg.set(next)
  }

  onChange(fn: () => void) {
    const a = this.profile.onChange(() => fn())
    const b = this.cfg.onChange(() => fn())
    const c = this.room.onUserLeave(() => fn())
    const d = this.room.onUserJoin(() => fn())
    return () => {
      a()
      b()
      c()
      d()
    }
  }

  onLeave(fn: (userId: string) => void) {
    return this.room.onUserLeave(({ userId }) => fn(userId))
  }

  onFull(fn: () => void) {
    return this.room.onError((err) => {
      if (err.code === 'room-full') fn()
    })
  }

  send(msg: NetMsg, toUserId?: string) {
    const target = toUserId ? (this.profile.getMeta(toUserId)?.peerId ?? null) : null
    if (toUserId && !target) return
    this.game.send(msg, target ? { target } : undefined).catch(() => {})
  }

  onGame(fn: (msg: NetMsg, fromUserId: string) => void) {
    return this.game.onMessage((msg, ctx) => fn(msg, ctx.userId))
  }

  kick(userId: string, reason: string) {
    const target = this.profile.getMeta(userId)?.peerId
    if (target) this.bye.send(reason, { target }).catch(() => {})
  }

  onKicked(fn: (reason: string) => void) {
    return this.bye.onMessage((reason) => fn(reason))
  }

  sendPayout(payout: Payout) {
    this.paid.send(payout).catch(() => {})
  }

  onPayout(fn: (payout: Payout) => void) {
    return this.paid.onMessage((payout) => fn(payout))
  }

  leave() {
    if (activeRooms.get(this.code) === this) activeRooms.delete(this.code)
    return this.room.leave()
  }
}
