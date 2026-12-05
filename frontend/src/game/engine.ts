import {
  ANIMALS,
  BUFF_SECONDS,
  BOSSES,
  FOODS,
  MAX_ROUNDS,
  MURCIELAGO,
  ROUND_SECONDS,
  UPGRADES,
  bossForRound,
  type AnimalDef,
  type BossDef,
  type FoodDef,
  type FoodId,
  type UpgradeDef,
  type UpgradeId,
} from './data'
import { Rng } from './rng'
import { drawSprite, sprites, teamSprites, TEAM_COLORS, type Sprite, type SpriteName } from './sprites'
import { CHUNK, World } from './world'

export const VIEW_W = 480
export const VIEW_H = 270

const FONT = '8px "Press Start 2P", monospace'
const MAX_ENEMIES = 230
const FAR_AWAY = 460
const DOWN_SECONDS = 60
const REVIVE_SECONDS = 3
const REVIVE_RANGE = 26
const UPGRADE_TIMEOUT = 30
const SNAP_DT = 1 / 15
const INPUT_DT = 1 / 20
const MAX_FX_PER_SNAP = 70

const CAST: AnimalDef[] = [...ANIMALS, ...BOSSES, MURCIELAGO]
const UPGRADE_IDS = UPGRADES.map((u) => u.id)
const PALETTES = [
  ['#ffffff', '#d9dde0', '#9aa0a6'],
  ['#f4c83a', '#f08a24', '#d8382c', '#ffffff'],
  ['#f4c83a', '#ffffff', '#4fbf4a'],
  ['#ffffff', '#d9dde0'],
  ['#7de36f', '#ffffff', '#f4c83a'],
]

export const DIFFICULTIES = [
  { name: 'Normal', hp: 1, dmg: 1, spawn: 1 },
  { name: 'Difícil', hp: 1.4, dmg: 1.25, spawn: 0.85 },
  { name: 'Pesadilla', hp: 1.9, dmg: 1.5, spawn: 0.7 },
]

type Levels = Record<UpgradeId, number>
type Buffs = { chifrijo: number; pipa: number; cafe: number }

interface Slash {
  angle: number
  range: number
  life: number
}

interface Player {
  id: string
  name: string
  color: number
  sprite: Sprite
  x: number
  y: number
  tx: number
  ty: number
  faceX: number
  faceY: number
  moving: boolean
  hp: number
  maxHp: number
  invuln: number
  hurt: number
  buffs: Buffs
  levels: Levels
  cds: { machete: number; honda: number; bombetas: number; chile: number }
  slashes: Slash[]
  tamales: number
  scared: number
  eaten: Record<FoodId, number>
  down: number
  out: boolean
  revive: number
  picked: boolean
  choices: UpgradeId[]
  seen: boolean
}

interface Enemy {
  id: number
  def: AnimalDef
  sprite: Sprite
  x: number
  y: number
  fx: number
  fy: number
  tx: number
  ty: number
  lerp: number
  hp: number
  maxHp: number
  speed: number
  damage: number
  flash: number
  touchCd: number
  t: number
  cd: number
  mode: 'move' | 'windup' | 'dash' | 'act' | 'leap' | 'recover'
  dx: number
  dy: number
  phase: number
  left: boolean
  wet: boolean
  lastHit: Player | null
  /** Jefes: 0 normal · 1 preparando · 2 atacando · 3 salto o giro. */
  pose: number
  /** Altura del salto (se dibuja más arriba y no toca a nadie). */
  z: number
  sx: number
  sy: number
  ax: number
  ay: number
  atk: number
  step: number
  trail: { x: number; y: number }[]
}

const HAZARD_KINDS = ['cone', 'circle', 'coil', 'line', 'lane', 'ring'] as const
type HazardKind = (typeof HAZARD_KINDS)[number]

/**
 * Ataque de jefe: primero se avisa en el suelo (`warn` segundos) y luego pega
 * durante `act` segundos. `a` es el ángulo; `r` el radio o el largo; `w` la
 * apertura del cono (radianes) o el ancho de la línea.
 */
interface Hazard {
  kind: HazardKind
  style: number
  x: number
  y: number
  a: number
  r: number
  w: number
  t: number
  warn: number
  act: number
  dmg: number
  hit: Set<Player>
}

/** Ataques de los jefes (índices de MOVES). */
const ATK = {
  claw: 0,
  leap: 1,
  tongue: 2,
  dig: 3,
  whip: 4,
  coil: 5,
  screech: 6,
  dive: 7,
  stampede: 8,
  charge: 9,
  bite: 10,
  spin: 11,
  waves: 12,
} as const

/** Por ataque: [preparación (s), pose al preparar, golpe (s), pose al golpear, enfriamiento (s)]. */
const MOVES: [number, number, number, number, number][] = [
  [0.5, 1, 0.25, 2, 1.4],
  [0.4, 1, 0, 3, 2.2],
  [0.45, 1, 0.45, 2, 1.6],
  [0.6, 1, 0, 0, 1.6],
  [0.55, 1, 0.3, 3, 2],
  [0.5, 1, 0, 0, 2.6],
  [0.5, 1, 0.3, 1, 2.4],
  [0.45, 1, 0, 2, 2],
  [0.6, 1, 0, 0, 2.8],
  [0.45, 1, 0, 2, 2.2],
  [0.5, 1, 0.2, 2, 1.6],
  [0.5, 1, 0.45, 3, 1.8],
  [1, 2, 0, 0, 3],
]

interface Shot {
  x: number
  y: number
  vx: number
  vy: number
  dmg: number
  pierce: number
  life: number
  hit: Set<Enemy>
  owner: Player | null
}

interface EnemyShot {
  x: number
  y: number
  vx: number
  vy: number
  dmg: number
  life: number
}

interface Bomb {
  x: number
  y: number
  fuse: number
  radius: number
  dmg: number
  owner: Player | null
}

interface FoodItem {
  def: FoodDef
  x: number
  y: number
  life: number
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  color: string
  size: number
}

interface FloatText {
  x: number
  y: number
  text: string
  life: number
  color: string
}

export interface TeamHud {
  id: string
  name: string
  color: string
  hp: number
  maxHp: number
  down: number
  out: boolean
  picked: boolean
  me: boolean
}

export interface Hud {
  round: number
  cleared: number
  timeLeft: number
  hp: number
  maxHp: number
  tamales: number
  scared: number
  buffs: Buffs
  levels: Levels
  boss: { hp: number; max: number; name: string; id: SpriteName } | null
  paused: boolean
  team: TeamHud[] | null
  waiting: boolean
  downLeft: number
  spectating: boolean
}

export interface TeamResult {
  id: string
  name: string
  color: string
  scared: number
  tamales: number
  foods: Record<FoodId, number>
}

export interface GameSummary {
  rounds: number
  tamales: number
  scared: number
  victory: boolean
  foods: Record<FoodId, number>
  team?: TeamResult[]
}

interface PlayerSnap {
  id: string
  x: number
  y: number
  f: number
  m: number
  hp: number
  mh: number
  iv: number
  dn: number
  out: number
  rv: number
  pk: number
  bf: number[]
  lv: number[]
  sl: number[][]
  tm: number
  sc: number
}

type FxEvent = ['b', number, number, number, number, number] | ['t', number, number, string, string] | ['n', string]

export interface Snapshot {
  r: number
  c: number
  tl: number
  st: State
  sc: number
  p: PlayerSnap[]
  e: number[]
  s: number[]
  es: number[]
  b: number[]
  f: number[]
  hz: number[]
  fx: FxEvent[]
}

export type NetMsg =
  | { k: 'snap'; d: Snapshot }
  | { k: 'in'; x: number; y: number; fx: number; fy: number; mv: number }
  | { k: 'up'; c: UpgradeId[]; l: Levels }
  | { k: 'pick'; id: UpgradeId }
  | { k: 'over'; s: GameSummary }

export interface TeamMember {
  id: string
  name: string
}

export interface CoopConfig {
  role: 'host' | 'client'
  me: string
  members: TeamMember[]
  difficulty: number
}

export interface GameCallbacks {
  onHud: (hud: Hud) => void
  onUpgrade: (choices: UpgradeDef[], levels: Levels) => void
  onGameOver: (summary: GameSummary) => void
  onRoundStart?: (round: number, boss: boolean) => void
  onNet?: (msg: NetMsg, to?: string) => void
}

type State = 'playing' | 'upgrade' | 'paused' | 'over'

const freshLevels = (): Levels => ({
  machete: 1,
  honda: 1,
  bombetas: 0,
  chile: 0,
  botas: 0,
  corazon: 0,
  sombrero: 0,
  iman: 0,
})

const freshEaten = (): Record<FoodId, number> => ({ gallopinto: 0, tamal: 0, chifrijo: 0, pipa: 0, cafe: 0 })

export class Game {
  private ctx: CanvasRenderingContext2D
  private rng: Rng
  private world: World
  private sp = sprites()
  private raf = 0
  private watchdog = 0
  private last = 0
  private lastFrame = 0
  private hudTimer = 0
  private snapTimer = 0
  private inputTimer = 0
  private upgradeTimer = 0
  private state: State = 'playing'
  private role: 'solo' | 'host' | 'client'
  private diff = DIFFICULTIES[0]
  private enemyCap = MAX_ENEMIES

  private players: Player[] = []
  private me: Player
  private nextEnemyId = 1

  private enemies: Enemy[] = []
  private shots: Shot[] = []
  private enemyShots: EnemyShot[] = []
  private bombs: Bomb[] = []
  private hazards: Hazard[] = []
  private foods: FoodItem[] = []
  private particles: Particle[] = []
  private texts: FloatText[] = []
  private fxQueue: FxEvent[] = []

  private round = 1
  private roundsCleared = 0
  private timeLeft = ROUND_SECONDS
  private spawnTimer = 1.5
  private foodTimer = 4
  private banner = 0
  private bannerText = ''
  private scared = 0

  private keys = new Set<string>()
  private joy: { ox: number; oy: number; x: number; y: number } | null = null

  private canvas: HTMLCanvasElement
  private cb: GameCallbacks

  constructor(canvas: HTMLCanvasElement, seed: string | number | bigint, cb: GameCallbacks, coop?: CoopConfig) {
    this.canvas = canvas
    this.cb = cb
    canvas.width = VIEW_W
    canvas.height = VIEW_H
    this.ctx = canvas.getContext('2d')!
    this.ctx.imageSmoothingEnabled = false
    this.rng = new Rng(seed)
    this.world = new World(seed)
    this.role = coop?.role ?? 'solo'
    const members = coop?.members ?? [{ id: 'me', name: 'Tú' }]
    if (coop) {
      this.diff = DIFFICULTIES[coop.difficulty] ?? DIFFICULTIES[0]
      this.enemyCap = Math.min(300, 140 + 40 * members.length)
    }
    this.players = members.map((m, i) => this.newPlayer(m, i))
    this.me = this.players.find((p) => p.id === (coop?.me ?? 'me')) ?? this.players[0]
    this.showBanner('RONDA 1')
    this.bind()
  }

  private get coop() {
    return this.role !== 'solo'
  }

  private newPlayer(m: TeamMember, i: number): Player {
    const [x, y] = this.world.findDry(CHUNK / 2 + i * 22, CHUNK / 2 + (i % 2) * 14)
    return {
      id: m.id,
      name: m.name,
      color: i % TEAM_COLORS.length,
      sprite: this.role === 'solo' ? this.sp.player : teamSprites()[i % TEAM_COLORS.length],
      x,
      y,
      tx: x,
      ty: y,
      faceX: 1,
      faceY: 0,
      moving: false,
      hp: 100,
      maxHp: 100,
      invuln: 0,
      hurt: 0,
      buffs: { chifrijo: 0, pipa: 0, cafe: 0 },
      levels: freshLevels(),
      cds: { machete: 0.5, honda: 0, bombetas: 0, chile: 0 },
      slashes: [],
      tamales: 0,
      scared: 0,
      eaten: freshEaten(),
      down: 0,
      out: false,
      revive: 0,
      picked: false,
      choices: [],
      seen: false,
    }
  }

  start() {
    this.last = performance.now()
    this.lastFrame = this.last
    const loop = (now: number) => {
      this.frame(now)
      if (this.state !== 'over') this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
    if (this.coop) {
      this.watchdog = window.setInterval(() => {
        const now = performance.now()
        if (this.state !== 'over' && now - this.lastFrame > 150) this.frame(now)
      }, 100)
    }
    this.cb.onRoundStart?.(1, false)
  }

  private frame(now: number) {
    const elapsed = Math.max(0, (now - this.last) / 1000)
    this.last = now
    this.lastFrame = now
    const steps = this.coop ? Math.max(1, Math.min(30, Math.ceil(elapsed * 30))) : 1
    const dt = this.coop ? Math.min(elapsed, 1) / steps : Math.min(1 / 30, elapsed)
    for (let i = 0; i < steps && this.state !== 'over'; i++) {
      if (this.role === 'client') this.clientUpdate(dt)
      else if (this.state === 'playing') this.update(dt)
      else if (this.state === 'upgrade' && this.role === 'host') this.upgradeWait(dt)
    }
    if (this.state === 'over') return
    this.draw()
    const spent = dt * steps
    this.hudTimer -= spent
    if (this.hudTimer <= 0) {
      this.hudTimer = 0.1
      this.emitHud()
    }
    if (this.role === 'host') {
      this.snapTimer -= spent
      if (this.snapTimer <= 0) {
        this.snapTimer = SNAP_DT
        this.cb.onNet?.({ k: 'snap', d: this.snapshot() })
      }
    }
  }

  debugStep(frames: number, dt = 1 / 30, keys: string[] = []) {
    this.keys = new Set(keys)
    for (let i = 0; i < frames && this.state === 'playing'; i++) this.update(dt)
    this.draw()
    this.emitHud()
    const me = this.me
    return { state: this.state, round: this.round, hp: me.hp, enemies: this.enemies.length, scared: this.scared, foods: this.foods.length, tamales: me.tamales }
  }

  /** Solo para pruebas: salta al inicio de la ronda `n`. */
  debugRound(n: number) {
    this.enemies = []
    this.hazards = []
    this.round = n - 1
    this.nextRound()
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    clearInterval(this.watchdog)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
  }

  togglePause() {
    if (this.coop) return
    if (this.state === 'playing') this.state = 'paused'
    else if (this.state === 'paused') {
      this.state = 'playing'
      this.last = performance.now()
    }
    this.emitHud()
  }

  surrender() {
    if (this.state === 'over' || this.role === 'client') return
    this.finish(false)
  }

  chooseUpgrade(id: UpgradeId) {
    if (this.state !== 'upgrade') return
    if (this.role === 'client') {
      if (this.me.picked) return
      this.me.picked = true
      this.cb.onNet?.({ k: 'pick', id })
      this.emitHud()
      return
    }
    if (this.role === 'solo') {
      this.levelUp(this.me, id)
      this.nextRound()
      return
    }
    this.applyPick(this.me, id)
  }

  receive(msg: NetMsg, from: string) {
    if (this.role === 'host') {
      const p = this.players.find((q) => q.id === from)
      if (!p) return
      if (msg.k === 'in') {
        if (!this.alive(p)) return
        p.tx = msg.x
        p.ty = msg.y
        if (!p.seen) {
          p.x = msg.x
          p.y = msg.y
          p.seen = true
        }
        p.faceX = msg.fx
        p.faceY = msg.fy
        p.moving = msg.mv === 1
      } else if (msg.k === 'pick' && this.state === 'upgrade') {
        this.applyPick(p, msg.id)
      }
      return
    }
    if (this.role !== 'client' || this.state === 'over') return
    if (msg.k === 'snap') this.applySnapshot(msg.d)
    else if (msg.k === 'up') {
      this.state = 'upgrade'
      this.me.picked = false
      this.me.choices = msg.c
      this.emitHud()
      this.cb.onUpgrade(
        msg.c.map((id) => UPGRADES.find((u) => u.id === id)!),
        msg.l,
      )
    } else if (msg.k === 'over') {
      const mine = msg.s.team?.find((t) => t.id === this.me.id)
      this.endWith({ ...msg.s, tamales: mine?.tamales ?? 0, foods: mine?.foods ?? freshEaten() })
    }
  }

  removeMember(id: string) {
    const p = this.players.find((q) => q.id === id)
    if (!p || p === this.me) return
    this.players = this.players.filter((q) => q !== p)
    if (this.role !== 'host') return
    this.say(p.x, p.y - 16, `${p.name} se fue`, '#ff8a7a')
    if (this.state === 'upgrade') this.maybeNextRound()
    else if (this.state === 'playing' && this.living().length === 0) this.finish(false)
  }

  private onKeyDown = (e: KeyboardEvent) => {
    const k = e.key.toLowerCase()
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault()
    if (k === 'p' || k === 'escape') this.togglePause()
    this.keys.add(k)
  }
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase())
  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return
    this.joy = { ox: e.clientX, oy: e.clientY, x: e.clientX, y: e.clientY }
  }
  private onPointerMove = (e: PointerEvent) => {
    if (this.joy) {
      this.joy.x = e.clientX
      this.joy.y = e.clientY
    }
  }
  private onPointerUp = () => (this.joy = null)

  private bind() {
    window.addEventListener('keydown', this.onKeyDown)
    window.addEventListener('keyup', this.onKeyUp)
    this.canvas.addEventListener('pointerdown', this.onPointerDown)
    window.addEventListener('pointermove', this.onPointerMove)
    window.addEventListener('pointerup', this.onPointerUp)
  }

  private input(): [number, number] {
    let x = 0
    let y = 0
    const k = this.keys
    if (k.has('a') || k.has('arrowleft')) x -= 1
    if (k.has('d') || k.has('arrowright')) x += 1
    if (k.has('w') || k.has('arrowup')) y -= 1
    if (k.has('s') || k.has('arrowdown')) y += 1
    if (this.joy) {
      const dx = this.joy.x - this.joy.ox
      const dy = this.joy.y - this.joy.oy
      const d = Math.hypot(dx, dy)
      if (d > 8) {
        x = dx / d
        y = dy / d
      }
    }
    const len = Math.hypot(x, y)
    return len > 0 ? [x / len, y / len] : [0, 0]
  }

  private alive(p: Player) {
    return p.down <= 0 && !p.out
  }

  private living() {
    return this.players.filter((p) => this.alive(p))
  }

  private nearestPlayer(x: number, y: number): [Player | null, number] {
    let best: Player | null = null
    let bd = Infinity
    for (const p of this.players) {
      if (!this.alive(p)) continue
      const d = Math.hypot(p.x - x, p.y - y)
      if (d < bd) {
        bd = d
        best = p
      }
    }
    return [best, bd]
  }

  private update(dt: number) {
    this.timeLeft -= dt
    this.banner = Math.max(0, this.banner - dt)
    for (const p of this.players) {
      p.invuln = Math.max(0, p.invuln - dt)
      p.hurt = Math.max(0, p.hurt - dt)
      for (const b of ['chifrijo', 'pipa', 'cafe'] as const) p.buffs[b] = Math.max(0, p.buffs[b] - dt)
    }

    this.updatePlayers(dt)
    this.updateSpawns(dt)
    this.updateEnemies(dt)
    for (const p of this.living()) this.updateWeapons(p, dt)
    this.updateBombs(dt)
    this.updateShots(dt)
    this.updateHazards(dt)
    this.updateFoods(dt)
    this.updateFx(dt)

    if (this.role === 'solo') {
      if (this.me.hp <= 0) {
        this.finish(false)
        return
      }
    } else {
      for (const p of this.players) {
        if (p.hp <= 0 && this.alive(p)) {
          p.hp = 0
          p.down = DOWN_SECONDS
          p.revive = 0
          p.slashes = []
          this.say(p.x, p.y - 18, `¡${p.name} cayó!`, '#ff6b5b')
        }
      }
      if (this.living().length === 0) {
        this.finish(false)
        return
      }
    }
    if (this.timeLeft <= 0) this.clearRound()
  }

  private moveSelf(dt: number) {
    const me = this.me
    if (!this.alive(me)) {
      me.moving = false
      return
    }
    const [ix, iy] = this.input()
    me.moving = ix !== 0 || iy !== 0
    if (me.moving) {
      me.faceX = ix
      me.faceY = iy
    }
    const wet = this.world.isWater(me.x, me.y) ? 0.6 : 1
    const speed = 72 * (1 + 0.12 * me.levels.botas) * (me.buffs.pipa > 0 ? 1.5 : 1) * wet
    me.x += ix * speed * dt
    me.y += iy * speed * dt
  }

  private updatePlayers(dt: number) {
    this.moveSelf(dt)
    for (const p of this.players) {
      if (p !== this.me && this.alive(p)) {
        const k = Math.min(1, dt * 12)
        p.x += (p.tx - p.x) * k
        p.y += (p.ty - p.y) * k
      }
      if (p.down <= 0) continue
      p.down -= dt
      const helper = this.living().find((q) => Math.hypot(q.x - p.x, q.y - p.y) < REVIVE_RANGE)
      p.revive = helper ? p.revive + dt : Math.max(0, p.revive - dt * 0.5)
      if (p.revive >= REVIVE_SECONDS) {
        p.down = 0
        p.revive = 0
        p.hp = p.maxHp * 0.4
        p.invuln = 2
        p.tx = p.x
        p.ty = p.y
        this.say(p.x, p.y - 18, '¡De vuelta!', '#7de36f')
        this.burst(p.x, p.y, 4, 18, 60)
      } else if (p.down <= 0) {
        p.down = 0
        p.out = true
        this.say(p.x, p.y - 18, `${p.name} espera la próxima ronda`, '#ff8a7a')
      }
    }
  }

  private get difficulty() {
    const r = this.round - 1
    return {
      hp: (1 + r * 0.16) * this.diff.hp,
      speed: 1 + Math.min(r, 20) * 0.015,
      dmg: (1 + r * 0.06) * this.diff.dmg,
    }
  }

  private updateSpawns(dt: number) {
    this.spawnTimer -= dt
    if (this.spawnTimer > 0) return
    this.spawnTimer = Math.max(0.16, 1.3 - this.round * 0.06) * this.diff.spawn
    for (const p of this.living()) {
      if (this.enemies.length >= this.enemyCap) return
      this.spawnGroup(p)
      if (this.round >= 3 && this.rng.next() < Math.min(0.6, this.round * 0.05)) this.spawnGroup(p)
    }
  }

  private spawnGroup(p: Player) {
    const pool = ANIMALS.filter((a) => a.from <= this.round)
    const def = this.rng.weighted(pool, (a) => a.weight)
    const [x, y] = this.spawnPoint(p)
    const n = def.pack ? Math.min(this.rng.int(def.pack[0], def.pack[1]), 2 + Math.ceil(this.round / 2)) : 1
    for (let i = 0; i < n; i++) {
      this.addEnemy(def, x + this.rng.range(-14, 14), y + this.rng.range(-14, 14), p)
    }
  }

  private spawnHorde(p: Player) {
    const pool = ANIMALS.filter((a) => a.from <= this.round && a.behavior !== 'tank')
    const n = Math.min(4 + this.round, 24)
    const offset = this.rng.range(0, Math.PI * 2)
    for (let i = 0; i < n; i++) {
      const def = this.rng.weighted(pool, (a) => a.weight)
      const ang = offset + (i / n) * Math.PI * 2
      this.addEnemy(def, p.x + Math.cos(ang) * 230, p.y + Math.sin(ang) * 150, p)
    }
  }

  private spawnPoint(p: Player): [number, number] {
    const ang = this.rng.range(0, Math.PI * 2)
    const dist = this.rng.range(250, 300)
    return [p.x + Math.cos(ang) * dist, p.y + Math.sin(ang) * dist]
  }

  private addEnemy(def: AnimalDef, x: number, y: number, near: Player, hpMult = 1) {
    const d = this.difficulty
    const hp = def.hp * d.hp * hpMult
    this.enemies.push({
      id: this.nextEnemyId++,
      def,
      sprite: this.sp[def.id],
      x,
      y,
      fx: x,
      fy: y,
      tx: x,
      ty: y,
      lerp: 1,
      hp,
      maxHp: hp,
      speed: def.speed * d.speed * this.rng.range(0.9, 1.1),
      damage: def.damage * d.dmg,
      flash: 0,
      touchCd: 0,
      t: this.rng.range(0, 1),
      cd: this.rng.range(1, 2.5),
      mode: 'move',
      dx: 0,
      dy: 0,
      phase: this.rng.range(0, Math.PI * 2),
      left: x > near.x,
      wet: false,
      lastHit: null,
      pose: 0,
      z: 0,
      sx: x,
      sy: y,
      ax: x,
      ay: y,
      atk: 0,
      step: 0,
      trail: [],
    })
  }

  private spawnBoss(): BossDef {
    const def = bossForRound(this.round)
    const living = this.living()
    const target = living.length ? this.rng.pick(living) : this.me
    const [x, y] = this.spawnPoint(target)
    const tier = this.round / 5
    const team = 1 + 0.6 * (this.players.length - 1)
    this.addEnemy(def, x, y, target, (1 + (tier - 1) * 0.35) * team)
    return def
  }

  private updateEnemies(dt: number) {
    const list = this.enemies
    for (const e of list) {
      e.flash = Math.max(0, e.flash - dt)
      e.touchCd = Math.max(0, e.touchCd - dt)
      e.t += dt
      e.cd -= dt
      const [target, dist0] = this.nearestPlayer(e.x, e.y)
      if (!target) continue
      const dx = target.x - e.x
      const dy = target.y - e.y
      const dist = dist0 || 1
      const ux = dx / dist
      const uy = dy / dist
      let vx = ux * e.speed
      let vy = uy * e.speed

      switch (e.def.behavior) {
        case 'swarm': {
          const w = Math.sin(e.t * 9 + e.phase) * 0.9
          vx += -uy * e.speed * w
          vy += ux * e.speed * w
          break
        }
        case 'hop': {
          const cycle = e.t % 0.9
          if (cycle < 0.5) {
            vx = 0
            vy = 0
          }
          break
        }
        case 'fly': {
          const w = Math.sin(e.t * 3 + e.phase) * 1.4
          vx += -uy * e.speed * w
          vy += ux * e.speed * w
          break
        }
        case 'ranged': {
          if (dist < 85) {
            vx = -vx
            vy = -vy
          } else if (dist < 120) {
            vx = -uy * e.speed * 0.6
            vy = ux * e.speed * 0.6
          }
          if (e.cd <= 0 && dist < 200) {
            e.cd = 2.6
            this.enemyShots.push({ x: e.x, y: e.y - 4, vx: ux * 95, vy: uy * 95, dmg: e.damage, life: 3 })
            this.say(e.x, e.y - 10, '¡AUUU!', '#f4c83a')
          }
          break
        }
        case 'boss': {
          ;[vx, vy] = this.updateBoss(e, target, dist, ux, uy)
          break
        }
        case 'dash': {
          if (e.mode === 'move' && e.cd <= 0 && dist < 80) {
            e.mode = 'windup'
            e.t = 0
            e.dx = ux
            e.dy = uy
          }
          if (e.mode === 'windup') {
            vx = 0
            vy = 0
            e.flash = 0.05
            if (e.t > 0.45) {
              e.mode = 'dash'
              e.t = 0
            }
          } else if (e.mode === 'dash') {
            vx = e.dx * e.speed * 4.5
            vy = e.dy * e.speed * 4.5
            if (e.t > 0.35) {
              e.mode = 'move'
              e.cd = 2.8
            }
          }
          break
        }
      }

      const flies = e.def.behavior === 'fly' || e.def.behavior === 'swarm' || isFlying(e.def)
      e.wet = !flies && e.z <= 0 && this.world.isWater(e.x, e.y)
      const water = e.wet ? (e.def.id === 'cocodrilo' || e.def.id === 'cocorey' ? 1.8 : 0.6) : 1
      e.x += vx * dt * water
      e.y += vy * dt * water
      if (dist > FAR_AWAY && e.mode !== 'leap') {
        const [nx, ny] = this.spawnPoint(target)
        e.x = nx
        e.y = ny
      }
      if (Math.abs(vx) > 1) e.left = vx < 0

      if (dist < e.def.radius + 6 && e.touchCd <= 0 && e.z <= 4) {
        e.touchCd = 0.8
        this.damagePlayer(target, e.damage)
      }
    }

    for (let i = 0; i < list.length; i++) {
      const a = list[i]
      if (a.def.behavior === 'fly' || isFlying(a.def) || a.z > 0) continue
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]
        if (b.def.behavior === 'fly' || isFlying(b.def) || b.z > 0) continue
        const dx = b.x - a.x
        const dy = b.y - a.y
        const min = a.def.radius + b.def.radius
        const d2 = dx * dx + dy * dy
        if (d2 > 0 && d2 < min * min) {
          const d = Math.sqrt(d2)
          const push = (min - d) / 2
          const nx = dx / d
          const ny = dy / d
          a.x -= nx * push
          a.y -= ny * push
          b.x += nx * push
          b.y += ny * push
        }
      }
    }
  }

  private damagePlayer(p: Player, amount: number): boolean {
    if (p.invuln > 0 || !this.alive(p)) return false
    const dmg = amount * (1 - 0.1 * p.levels.sombrero)
    p.hp -= dmg
    p.invuln = 0.35
    p.hurt = 0.25
    this.say(p.x, p.y - 14, `-${Math.round(dmg)}`, '#ff6b5b')
    return true
  }

  // ------------------------------------------------------------------ jefes

  private hazard(
    kind: HazardKind,
    x: number,
    y: number,
    o: { a?: number; r: number; w?: number; warn: number; act: number; dmg: number; style?: number },
  ) {
    this.hazards.push({ kind, style: o.style ?? 0, x, y, a: o.a ?? 0, r: o.r, w: o.w ?? 0, t: 0, warn: o.warn, act: o.act, dmg: o.dmg, hit: new Set() })
  }

  private phase(e: Enemy, mode: Enemy['mode'], pose: number) {
    e.mode = mode
    e.pose = pose
    e.t = 0
  }

  /** Máquina de estados de los jefes: caminar → preparar (aviso en el suelo) → golpe → recuperarse. */
  private updateBoss(e: Enemy, target: Player, dist: number, ux: number, uy: number): [number, number] {
    const aim = Math.atan2(uy, ux)
    switch (e.mode) {
      case 'windup':
        if (e.t >= MOVES[e.atk][0]) this.releaseAttack(e, target)
        return [0, 0]
      case 'act':
        if (e.t >= MOVES[e.atk][2]) this.phase(e, 'recover', 0)
        return [0, 0]
      case 'recover':
        if (e.t >= 0.35) this.phase(e, 'move', 0)
        return [0, 0]
      case 'leap': {
        const k = Math.min(1, e.t / 0.85)
        e.x = e.sx + (e.ax - e.sx) * k
        e.y = e.sy + (e.ay - e.sy) * k
        e.z = Math.sin(Math.PI * k) * 28
        if (k >= 1) {
          e.z = 0
          this.burst(e.x, e.y + 6, 3, 18, 70)
          this.phase(e, 'recover', 0)
        }
        return [0, 0]
      }
      case 'dash': {
        const bat = e.def.id === 'vampiro'
        if (e.t >= (bat ? 0.7 : 0.55)) {
          e.step -= 1
          if (e.step > 0) this.startAttack(e, ATK.charge, target, aim)
          else this.phase(e, 'recover', 0)
          return [0, 0]
        }
        const fast = bat ? 260 : e.speed * 4.2
        return [e.dx * fast, e.dy * fast]
      }
    }

    let vx = ux * e.speed
    let vy = uy * e.speed
    if (e.def.id === 'boa') {
      const w = Math.sin(e.t * 4 + e.phase) * 0.8
      vx += -uy * e.speed * w
      vy += ux * e.speed * w
    } else if (e.def.id === 'vampiro') {
      const want = dist > 110 ? 1 : dist < 80 ? -1 : 0
      vx = (ux * want - uy * 0.9) * e.speed
      vy = (uy * want + ux * 0.9) * e.speed
    }
    if (e.cd <= 0) {
      const atk = this.chooseAttack(e, dist)
      if (atk >= 0) {
        this.startAttack(e, atk, target, aim)
        return [0, 0]
      }
    }
    return [vx, vy]
  }

  private chooseAttack(e: Enemy, dist: number): number {
    const r = this.rng.next()
    switch (e.def.id) {
      case 'jaguar':
        return dist < 55 ? ATK.claw : dist < 200 ? ATK.leap : -1
      case 'oso':
        return dist < 120 && r < 0.65 ? ATK.tongue : dist < 260 ? ATK.dig : -1
      case 'boa':
        return dist < 60 ? ATK.whip : dist < 220 ? ATK.coil : -1
      case 'vampiro':
        return dist > 240 ? -1 : r < 0.4 ? ATK.screech : ATK.dive
      case 'saino':
        return dist > 260 ? -1 : r < 0.45 || dist > 150 ? ATK.stampede : ATK.charge
      case 'cocorey':
        return dist < 55 && r < 0.6 ? ATK.bite : dist < 70 ? ATK.spin : dist < 260 ? ATK.waves : -1
    }
    return -1
  }

  private startAttack(e: Enemy, atk: number, target: Player, aim: number) {
    e.atk = atk
    this.phase(e, 'windup', MOVES[atk][1])
    e.dx = Math.cos(aim)
    e.dy = Math.sin(aim)
    e.ax = target.x
    e.ay = target.y
    if (Math.abs(e.dx) > 0.05) e.left = e.dx < 0
    if (this.rng.next() < 0.3) this.say(e.x, e.y - 20, e.def.shout, '#f4c83a')
    const dmg = e.damage
    switch (atk) {
      case ATK.claw:
        this.hazard('cone', e.x, e.y, { a: aim, r: 46, w: 0.95, warn: 0.5, act: 0.25, dmg })
        break
      case ATK.leap:
        this.hazard('circle', target.x, target.y, { r: 26, warn: 1.25, act: 0.35, dmg: dmg * 1.3 })
        break
      case ATK.tongue:
        this.hazard('line', e.x + e.dx * 14, e.y + e.dy * 10 + 2, { a: aim, r: 110, w: 10, warn: 0.45, act: 0.45, dmg })
        break
      case ATK.dig:
        for (let i = 0; i < 5; i++) {
          const x = target.x + (i ? this.rng.range(-55, 55) : 0)
          const y = target.y + (i ? this.rng.range(-40, 40) : 0)
          this.hazard('circle', x, y, { r: 16, warn: 1, act: 0.4, dmg: dmg * 0.9, style: 1 })
        }
        break
      case ATK.whip:
        this.hazard('circle', e.x, e.y, { r: 50, warn: 0.55, act: 0.3, dmg, style: 2 })
        break
      case ATK.coil:
        this.hazard('coil', target.x, target.y, { r: 34, warn: 1.4, act: 0.35, dmg: dmg * 1.25 })
        break
      case ATK.screech:
        this.hazard('ring', e.x, e.y, { r: 170, warn: 0.5, act: 1.4, dmg })
        break
      case ATK.dive:
        e.step = 1
        this.hazard('line', e.x, e.y, { a: aim, r: 190, w: 18, warn: 0.45, act: 0.6, dmg: 0, style: 2 })
        break
      case ATK.stampede: {
        const a = this.rng.range(0, Math.PI * 2)
        const ca = Math.cos(a)
        const sa = Math.sin(a)
        for (const off of [-36, 0, 36]) {
          const x = target.x - sa * off - ca * 210
          const y = target.y + ca * off - sa * 210
          this.hazard('lane', x, y, { a, r: 420, w: 22, warn: 1.1, act: 0.9, dmg: dmg * 0.9 })
        }
        break
      }
      case ATK.charge:
        if (e.step <= 0) e.step = 2
        this.hazard('line', e.x, e.y, { a: aim, r: Math.round(e.speed * 4.2 * 0.55) + 10, w: 22, warn: 0.45, act: 0.55, dmg: 0, style: 2 })
        break
      case ATK.bite:
        this.hazard('cone', e.x, e.y, { a: aim, r: 44, w: 0.55, warn: 0.5, act: 0.2, dmg: dmg * 1.6, style: 1 })
        break
      case ATK.spin:
        this.hazard('circle', e.x, e.y, { r: 58, warn: 0.5, act: 0.45, dmg, style: 2 })
        break
      case ATK.waves:
        for (const warn of [0.3, 0.9, 1.5]) this.hazard('ring', e.x, e.y, { r: 160, warn, act: 1.6, dmg: dmg * 0.8, style: 1 })
        break
    }
  }

  private releaseAttack(e: Enemy, target: Player) {
    const [, , act, actPose, cd] = MOVES[e.atk]
    e.cd = cd
    switch (e.atk) {
      case ATK.leap:
        e.sx = e.x
        e.sy = e.y
        e.left = e.ax < e.x
        this.phase(e, 'leap', 3)
        return
      case ATK.dive:
      case ATK.charge:
        this.phase(e, 'dash', 2)
        return
      case ATK.screech:
        for (const side of [-1, 1]) {
          if (this.enemies.length < this.enemyCap) this.addEnemy(MURCIELAGO, e.x + side * 16, e.y - 6, target)
        }
        break
    }
    if (act > 0) this.phase(e, 'act', actPose)
    else this.phase(e, 'recover', 0)
  }

  private updateHazards(dt: number) {
    for (const h of this.hazards) {
      h.t += dt
      if (h.dmg <= 0 || h.t < h.warn) continue
      const strike = h.kind === 'cone' || h.kind === 'circle' || h.kind === 'coil'
      if (strike && h.t - h.warn > 0.15) continue
      const k = (h.t - h.warn) / h.act
      for (const p of this.players) {
        if (h.hit.has(p) || !this.alive(p)) continue
        if (inHazard(h, p.x, p.y, k) && this.damagePlayer(p, h.dmg)) {
          h.hit.add(p)
          this.burst(p.x, p.y, 1, 6, 40)
        }
      }
    }
    this.hazards = this.hazards.filter((h) => h.t <= h.warn + h.act)
  }

  private drawHazards(sx: (x: number) => number, sy: (y: number) => number, now: number, top: boolean) {
    const ctx = this.ctx
    for (const h of this.hazards) {
      const x = Math.round(sx(h.x))
      const y = Math.round(sy(h.y))
      const warning = h.t < h.warn
      const p = Math.min(1, h.t / Math.max(0.01, h.warn))
      const k = Math.min(1, Math.max(0, (h.t - h.warn) / h.act))

      if (!top) {
        if (warning) drawTelegraph(ctx, h, x, y, p, now)
        else if (h.kind === 'circle') drawImpact(ctx, h, x, y, k)
        continue
      }

      if (h.kind === 'coil') {
        const rr = warning ? h.r * (1.35 - 0.35 * p) : h.r * (1 - 0.55 * Math.min(1, k * 2))
        ctx.globalAlpha = warning ? 0.55 + 0.45 * p : 1 - k * 0.8
        drawCoil(ctx, x, y, rr, now)
        ctx.globalAlpha = 1
        continue
      }
      if (warning) continue
      switch (h.kind) {
        case 'cone':
          drawClaws(ctx, h, x, y, k)
          break
        case 'line':
          if (h.style === 0) drawTongue(ctx, h, x, y, k)
          break
        case 'lane': {
          const along = h.r * k
          const ca = Math.cos(h.a)
          const sa = Math.sin(h.a)
          for (let i = 0; i < 3; i++) {
            const d = along - i * 15
            const side = Math.sin(i * 2.1 + h.x) * h.w * 0.25
            const px = x + ca * d - sa * side
            const py = y + sa * d + ca * side
            ctx.fillStyle = 'rgba(184, 150, 78, 0.7)'
            for (let j = 1; j <= 3; j++) ctx.fillRect(Math.round(px - ca * j * 5), Math.round(py - sa * j * 5 + 3 + ((j + i) % 2)), 2, 2)
            drawSprite(ctx, this.sp.sainito, px, py + (Math.floor(now * 14 + i) % 2), { flip: ca > 0 })
          }
          break
        }
        case 'ring':
          drawRing(ctx, h, x, y, k)
          break
      }
    }
  }

  private drawBoss(e: Enemy, sx: (x: number) => number, sy: (y: number) => number, now: number) {
    const ctx = this.ctx
    const def = e.def as BossDef
    const sp = this.sp
    const scale = def.scale ?? 1

    const last = e.trail[e.trail.length - 1]
    if (!last || Math.hypot(e.x - last.x, e.y - last.y) > 30) e.trail = [{ x: e.x, y: e.y }]
    else if (Math.hypot(e.x - last.x, e.y - last.y) >= 2) {
      e.trail.push({ x: e.x, y: e.y })
      if (e.trail.length > 40) e.trail.shift()
    }

    const period = def.flying ? 0.11 : e.pose === 2 ? 0.07 : 0.18
    const step = Math.floor((now + e.id * 0.37) / period) % 2 === 1
    const alt = sp[`${def.id}B` as SpriteName] ?? e.sprite
    const atk = def.id === 'jaguar' ? sp.jaguarAtk : def.id === 'cocorey' ? sp.cocoreyAtk : null
    let s = e.sprite
    if (def.id === 'vampiro') s = e.pose === 1 || !step ? e.sprite : alt
    else if (atk && (e.pose === 2 || (e.pose === 3 && def.id === 'jaguar'))) s = atk
    else if (def.id === 'boa' && e.pose === 1) s = alt
    else if ((e.pose === 0 || e.pose === 2) && step) s = alt

    const x = sx(e.x)
    const y = sy(e.y)
    const bodyW = e.sprite.w * scale
    const bodyH = e.sprite.h * scale
    const hover = def.flying ? -10 + Math.sin(now * 5 + e.id) * 2 : 0
    const shake = e.pose === 1 ? (Math.floor(now * 30) % 2 ? 1 : -1) : 0
    const drawY = y + hover - e.z

    shadow(ctx, x, y + bodyH / 2 + (def.flying ? 6 : 0), Math.max(2, Math.ceil((bodyW / 3) * (1 - e.z / 70))))
    if (def.id === 'boa') this.drawBoaBody(e, sx, sy, scale)

    if (e.pose === 2 && (def.id === 'vampiro' || def.id === 'saino')) {
      ;[12, 8, 4].forEach((back, i) => {
        const pt = e.trail[e.trail.length - 1 - back]
        if (pt) drawSprite(ctx, s, sx(pt.x), sy(pt.y) + hover, { flip: !e.left, scale, alpha: 0.15 + i * 0.1 })
      })
      if (def.id === 'saino') {
        ctx.fillStyle = '#b8964e'
        for (let i = 1; i < 12; i += 2) {
          const pt = e.trail[e.trail.length - 1 - i]
          if (pt) ctx.fillRect(Math.round(sx(pt.x) + Math.sin(i * 7 + now * 20) * 6), Math.round(sy(pt.y) + bodyH / 2 - 2 - (i % 3)), 2, 2)
        }
      }
    }

    const opts = { flip: !e.left, flash: e.flash > 0, scale }
    if (e.pose === 3 && def.id === 'cocorey') {
      ctx.save()
      ctx.translate(Math.round(x), Math.round(drawY))
      ctx.rotate(now * 14 * (e.left ? -1 : 1))
      drawSprite(ctx, s, 0, 0, opts)
      ctx.restore()
    } else drawSprite(ctx, s, x + shake, drawY, opts)

    if (e.wet && !def.flying) wade(ctx, x, y + bodyH / 2, Math.round(bodyW), now)

    const bw = Math.round(Math.min(44, Math.max(24, bodyW)))
    const by = Math.round(drawY - bodyH / 2 - 6)
    ctx.fillStyle = '#14110f'
    ctx.fillRect(Math.round(x - bw / 2) - 1, by - 1, bw + 2, 4)
    ctx.fillStyle = '#f4c83a'
    ctx.fillRect(Math.round(x - bw / 2), by, Math.max(0, Math.round((bw * e.hp) / e.maxHp)), 2)
  }

  private drawBoaBody(e: Enemy, sx: (x: number) => number, sy: (y: number) => number, scale: number) {
    const ctx = this.ctx
    for (let i = 9; i >= 1; i--) {
      const pt = e.trail[e.trail.length - 1 - i * 3]
      if (!pt) continue
      const r = Math.max(2, Math.round(((5.5 - i * 0.35) * scale) / 1.5))
      const px = Math.round(sx(pt.x))
      const py = Math.round(sy(pt.y)) + 2
      ctx.fillStyle = '#14110f'
      pixelCircle(ctx, px, py, r + 2)
      ctx.fillStyle = '#1f6b2a'
      pixelCircle(ctx, px, py, r + 1)
      ctx.fillStyle = '#4fbf4a'
      pixelCircle(ctx, px, py - 1, r)
      ctx.fillStyle = i % 2 ? '#f4c83a' : '#1f6b2a'
      ctx.fillRect(px - 1, py - 1, 2, 2)
    }
  }

  private updateWeapons(p: Player, dt: number) {
    const haste = p.buffs.cafe > 0 ? 0.5 : 1
    const power = p.buffs.chifrijo > 0 ? 2 : 1
    const L = p.levels

    p.cds.machete -= dt
    if (L.machete > 0 && p.cds.machete <= 0) {
      p.cds.machete = (0.95 - 0.08 * L.machete) * haste
      const range = 28 + 5 * L.machete
      const dmg = (10 + 4 * L.machete) * power
      const near = this.nearest(p, range + 16)
      const base = near ? Math.atan2(near.y - p.y, near.x - p.x) : Math.atan2(p.faceY, p.faceX)
      const angles = L.machete >= 3 ? [base, base + Math.PI] : [base]
      for (const ang of angles) {
        p.slashes.push({ angle: ang, range, life: 0.16 })
        for (const e of this.enemies) {
          const dx = e.x - p.x
          const dy = e.y - p.y
          const d = Math.hypot(dx, dy)
          if (d > range + e.def.radius) continue
          if (Math.abs(angleDiff(Math.atan2(dy, dx), ang)) > 1.35) continue
          this.hit(e, dmg, dx / (d || 1), dy / (d || 1), 10, p)
        }
      }
    }

    p.cds.honda -= dt
    if (L.honda > 0 && p.cds.honda <= 0) {
      const target = this.nearest(p, 230)
      if (target) {
        p.cds.honda = (1.05 - 0.08 * L.honda) * haste
        const ang = Math.atan2(target.y - p.y, target.x - p.x)
        for (let i = 0; i < L.honda; i++) {
          const a = ang + (i - (L.honda - 1) / 2) * 0.16
          this.shots.push({
            x: p.x,
            y: p.y - 3,
            vx: Math.cos(a) * 210,
            vy: Math.sin(a) * 210,
            dmg: (5 + 2 * L.honda) * power,
            pierce: L.honda >= 4 ? 2 : 0,
            life: 1.2,
            hit: new Set(),
            owner: p,
          })
        }
      }
    }

    p.cds.bombetas -= dt
    if (L.bombetas > 0 && p.cds.bombetas <= 0) {
      p.cds.bombetas = (3.2 - 0.35 * L.bombetas) * haste
      const near = this.enemies.filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < 190)
      const t = near.length ? this.rng.pick(near) : null
      this.bombs.push({
        x: t ? t.x : p.x + this.rng.range(-60, 60),
        y: t ? t.y : p.y + this.rng.range(-60, 60),
        fuse: 0.55,
        radius: 22 + 5 * L.bombetas,
        dmg: (12 + 6 * L.bombetas) * power,
        owner: p,
      })
    }

    p.cds.chile -= dt
    if (L.chile > 0 && p.cds.chile <= 0) {
      p.cds.chile = 0.5 * haste
      const r = chileRadius(p)
      const dmg = (2 + 2 * L.chile) * power
      for (const e of this.enemies) {
        if (Math.hypot(e.x - p.x, e.y - p.y) < r + e.def.radius) this.hit(e, dmg, 0, 0, 0, p)
      }
    }
    p.slashes = p.slashes.filter((s) => (s.life -= dt) > 0)
  }

  private updateBombs(dt: number) {
    for (const b of this.bombs) {
      b.fuse -= dt
      if (b.fuse <= 0) {
        for (const e of this.enemies) {
          const dx = e.x - b.x
          const dy = e.y - b.y
          const d = Math.hypot(dx, dy)
          if (d < b.radius + e.def.radius) this.hit(e, b.dmg, dx / (d || 1), dy / (d || 1), 14, b.owner)
        }
        this.burst(b.x, b.y, 1, 26, 90)
        this.say(b.x, b.y - 8, '¡PUM!', '#f4c83a')
      }
    }
    this.bombs = this.bombs.filter((b) => b.fuse > 0)
    for (const p of this.players) if (!this.alive(p)) p.slashes = p.slashes.filter((s) => (s.life -= dt) > 0)
    this.reap()
  }

  private nearest(p: Player, max: number): Enemy | null {
    let best: Enemy | null = null
    let bd = max
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y)
      if (d < bd) {
        bd = d
        best = e
      }
    }
    return best
  }

  private hit(e: Enemy, dmg: number, nx: number, ny: number, knock: number, by: Player | null) {
    e.hp -= dmg
    e.flash = 0.1
    if (by) e.lastHit = by
    const k = e.def.behavior === 'boss' || e.def.behavior === 'tank' ? knock * 0.25 : knock
    e.x += nx * k
    e.y += ny * k
  }

  private reap() {
    const alive: Enemy[] = []
    for (const e of this.enemies) {
      if (e.hp > 0) {
        alive.push(e)
        continue
      }
      this.scared += 1
      ;(e.lastHit ?? this.me).scared += 1
      this.burst(e.x, e.y, 0, e.def.behavior === 'boss' ? 40 : 8, 40)
      if (e.def.behavior === 'boss') {
        this.say(e.x, e.y - 16, `¡${e.def.name} se fue!`, '#f4c83a')
        this.hazards = []
        this.dropFood(FOODS.find((f) => f.id === 'tamal')!, e.x - 8, e.y)
        this.dropFood(FOODS.find((f) => f.id === 'gallopinto')!, e.x + 8, e.y)
        if (this.coop) this.dropFood(FOODS.find((f) => f.id === 'gallopinto')!, e.x, e.y + 10)
      } else {
        if (this.rng.next() < 0.18) this.say(e.x, e.y - 10, e.def.shout, '#ffffff')
        if (this.rng.next() < 0.03) this.dropFood(this.rng.weighted(FOODS, (f) => f.weight), e.x, e.y)
      }
    }
    this.enemies = alive
  }

  private updateShots(dt: number) {
    for (const s of this.shots) {
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.life -= dt
      for (const e of this.enemies) {
        if (s.hit.has(e)) continue
        if (Math.hypot(e.x - s.x, e.y - s.y) < e.def.radius + 3) {
          s.hit.add(e)
          this.hit(e, s.dmg, s.vx / 210, s.vy / 210, 5, s.owner)
          if (s.pierce-- <= 0) {
            s.life = 0
            break
          }
        }
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0)
    this.reap()

    for (const s of this.enemyShots) {
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.life -= dt
      for (const p of this.players) {
        if (this.alive(p) && Math.hypot(s.x - p.x, s.y - p.y) < 7) {
          s.life = 0
          this.damagePlayer(p, s.dmg)
          break
        }
      }
    }
    this.enemyShots = this.enemyShots.filter((s) => s.life > 0)
  }

  private updateFoods(dt: number) {
    this.foodTimer -= dt
    const living = this.living()
    if (this.foodTimer <= 0 && living.length) {
      this.foodTimer = this.rng.range(6, 10) / Math.sqrt(living.length)
      const p = this.rng.pick(living)
      const ang = this.rng.range(0, Math.PI * 2)
      const d = this.rng.range(60, 150)
      this.dropFood(this.rng.weighted(FOODS, (f) => f.weight), p.x + Math.cos(ang) * d, p.y + Math.sin(ang) * d)
    }
    for (const f of this.foods) {
      f.life -= dt
      const [p, d] = this.nearestPlayer(f.x, f.y)
      if (!p) continue
      const reach = 12 + 14 * p.levels.iman
      if (d < reach * 2 && p.levels.iman > 0) {
        f.x += ((p.x - f.x) / d) * 60 * dt
        f.y += ((p.y - f.y) / d) * 60 * dt
      }
      if (d < reach) {
        f.life = 0
        this.eat(p, f.def)
      }
    }
    this.foods = this.foods.filter((f) => f.life > 0)
  }

  private dropFood(def: FoodDef, x: number, y: number) {
    this.foods.push({ def, x, y, life: 18 })
  }

  private eat(p: Player, def: FoodDef) {
    p.eaten[def.id] += 1
    switch (def.id) {
      case 'gallopinto':
        p.hp = Math.min(p.maxHp, p.hp + 35)
        break
      case 'tamal':
        p.tamales += 1
        break
      case 'chifrijo':
        p.buffs.chifrijo = BUFF_SECONDS
        break
      case 'pipa':
        p.buffs.pipa = BUFF_SECONDS
        p.hp = Math.min(p.maxHp, p.hp + 10)
        break
      case 'cafe':
        p.buffs.cafe = BUFF_SECONDS
        break
    }
    this.say(p.x, p.y - 18, `${def.name}!`, '#f4c83a')
    this.burst(p.x, p.y, 2, 12, 50)
  }

  private clearRound() {
    this.roundsCleared = this.round
    for (const e of this.enemies.slice(0, 40)) this.burst(e.x, e.y, 3, 4, 30)
    this.enemies = []
    this.enemyShots = []
    this.bombs = []
    this.hazards = []
    for (const p of this.players) {
      if (this.alive(p)) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.1)
      else {
        p.down = 0
        p.out = false
        p.revive = 0
        p.hp = p.maxHp * 0.3
        p.invuln = 1.5
        p.tx = p.x
        p.ty = p.y
      }
    }
    if (this.round >= MAX_ROUNDS) {
      this.finish(true)
      return
    }
    this.state = 'upgrade'
    if (this.role === 'solo') {
      this.emitHud()
      this.cb.onUpgrade(this.pickUpgrades(this.me), { ...this.me.levels })
      return
    }
    this.upgradeTimer = UPGRADE_TIMEOUT
    for (const p of this.players) {
      p.choices = this.pickUpgrades(p).map((u) => u.id)
      p.picked = p.choices.length === 0
    }
    this.emitHud()
    for (const p of this.players) {
      if (p.picked) continue
      if (p === this.me) this.cb.onUpgrade(p.choices.map((id) => UPGRADES.find((u) => u.id === id)!), { ...p.levels })
      else this.cb.onNet?.({ k: 'up', c: p.choices, l: { ...p.levels } }, p.id)
    }
    this.maybeNextRound()
  }

  private pickUpgrades(p: Player): UpgradeDef[] {
    const available = UPGRADES.filter((u) => p.levels[u.id] < u.max)
    const out: UpgradeDef[] = []
    while (out.length < 3 && available.length) {
      const i = Math.floor(this.rng.next() * available.length)
      out.push(available.splice(i, 1)[0])
    }
    return out
  }

  private levelUp(p: Player, id: UpgradeId) {
    p.levels[id] += 1
    if (id === 'corazon') {
      p.maxHp += 20
      p.hp = Math.min(p.maxHp, p.hp + 40)
    }
  }

  private applyPick(p: Player, id: UpgradeId) {
    if (p.picked || !p.choices.includes(id)) return
    this.levelUp(p, id)
    p.picked = true
    this.emitHud()
    this.maybeNextRound()
  }

  private upgradeWait(dt: number) {
    this.upgradeTimer -= dt
    this.banner = Math.max(0, this.banner - dt)
    this.updateFx(dt)
    if (this.upgradeTimer > 0) return
    for (const p of this.players) if (!p.picked) this.applyPick(p, p.choices[0])
  }

  private maybeNextRound() {
    if (this.state === 'upgrade' && this.players.every((p) => p.picked)) this.nextRound()
  }

  private nextRound() {
    this.round += 1
    this.timeLeft = ROUND_SECONDS
    this.spawnTimer = 1.2
    const boss = this.round % 5 === 0
    if (boss) {
      const def = this.spawnBoss()
      this.showBanner(`RONDA ${this.round} · ¡${bannerName(def.name)}!`)
    } else {
      if (this.round >= 2) for (const p of this.living()) this.spawnHorde(p)
      this.showBanner(`RONDA ${this.round}`)
    }
    this.state = 'playing'
    this.last = performance.now()
    this.emitHud()
    this.cb.onRoundStart?.(this.round, boss)
  }

  private finish(victory: boolean) {
    const team = this.coop
      ? this.players.map((p) => ({
          id: p.id,
          name: p.name,
          color: TEAM_COLORS[p.color],
          scared: p.scared,
          tamales: p.tamales,
          foods: { ...p.eaten },
        }))
      : undefined
    const summary: GameSummary = {
      rounds: this.roundsCleared,
      tamales: this.me.tamales,
      scared: this.coop ? this.scared : this.me.scared,
      victory,
      foods: { ...this.me.eaten },
      team,
    }
    if (this.role === 'host') {
      this.cb.onNet?.({ k: 'snap', d: this.snapshot() })
      this.cb.onNet?.({ k: 'over', s: summary })
    }
    this.endWith(summary)
  }

  private endWith(summary: GameSummary) {
    this.state = 'over'
    this.emitHud()
    this.draw()
    cancelAnimationFrame(this.raf)
    clearInterval(this.watchdog)
    this.cb.onGameOver(summary)
  }

  private emitHud() {
    const boss = this.enemies.find((e) => e.def.behavior === 'boss')
    const me = this.me
    this.cb.onHud({
      round: this.round,
      cleared: this.roundsCleared,
      timeLeft: Math.max(0, this.timeLeft),
      hp: Math.max(0, me.hp),
      maxHp: me.maxHp,
      tamales: me.tamales,
      scared: this.coop ? this.scared : me.scared,
      buffs: { ...me.buffs },
      levels: { ...me.levels },
      boss: boss ? { hp: boss.hp, max: boss.maxHp, name: boss.def.name, id: boss.def.id } : null,
      paused: this.state === 'paused',
      team: this.coop
        ? this.players.map((p) => ({
            id: p.id,
            name: p.name,
            color: TEAM_COLORS[p.color],
            hp: Math.max(0, p.hp),
            maxHp: p.maxHp,
            down: Math.ceil(p.down),
            out: p.out,
            picked: p.picked,
            me: p === me,
          }))
        : null,
      waiting: this.coop && this.state === 'upgrade' && me.picked,
      downLeft: Math.ceil(me.down),
      spectating: me.out,
    })
  }

  private burst(x: number, y: number, palette: number, n: number, speed: number) {
    if (this.role === 'host' && this.fxQueue.length < MAX_FX_PER_SNAP) {
      this.fxQueue.push(['b', Math.round(x), Math.round(y), palette, n, speed])
    }
    this.spawnParticles(x, y, palette, n, speed)
  }

  private spawnParticles(x: number, y: number, palette: number, n: number, speed: number) {
    const colors = PALETTES[palette] ?? PALETTES[0]
    for (let i = 0; i < n; i++) {
      const a = this.rng.range(0, Math.PI * 2)
      const s = this.rng.range(speed * 0.3, speed)
      const life = this.rng.range(0.3, 0.7)
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life,
        max: life,
        color: this.rng.pick(colors),
        size: this.rng.next() < 0.3 ? 2 : 1,
      })
    }
  }

  private say(x: number, y: number, text: string, color: string) {
    if (this.role === 'host' && this.fxQueue.length < MAX_FX_PER_SNAP) {
      this.fxQueue.push(['t', Math.round(x), Math.round(y), text, color])
    }
    this.texts.push({ x, y, text, life: 0.9, color })
  }

  private showBanner(text: string) {
    if (this.role === 'host') this.fxQueue.push(['n', text])
    this.bannerText = text
    this.banner = 2
  }

  private updateFx(dt: number) {
    for (const p of this.particles) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.92
      p.vy *= 0.92
      p.life -= dt
    }
    this.particles = this.particles.filter((p) => p.life > 0)
    for (const t of this.texts) {
      t.y -= 18 * dt
      t.life -= dt
    }
    this.texts = this.texts.filter((t) => t.life > 0)
  }

  private snapshot(): Snapshot {
    const r = Math.round
    const e: number[] = []
    for (const en of this.enemies) {
      const flags =
        (en.flash > 0 ? 1 : 0) | (en.left ? 2 : 0) | (en.wet ? 4 : 0) | (en.def.behavior === 'hop' && en.t % 0.9 >= 0.5 ? 8 : 0)
      const pct = en.def.behavior === 'boss' || en.def.behavior === 'tank' ? r((en.hp / en.maxHp) * 100) : 100
      e.push(en.id, CAST.indexOf(en.def), r(en.x), r(en.y), flags, pct, en.pose, r(en.z))
    }
    const hz: number[] = []
    for (const h of this.hazards) {
      hz.push(HAZARD_KINDS.indexOf(h.kind), h.style, r(h.x), r(h.y), r(h.a * 100), r(h.r), r(h.w * 100), r(h.t * 100), r(h.warn * 100), r(h.act * 100))
    }
    const s: number[] = []
    for (const sh of this.shots) s.push(r(sh.x), r(sh.y), r(sh.vx), r(sh.vy))
    const es: number[] = []
    for (const sh of this.enemyShots) es.push(r(sh.x), r(sh.y), r(sh.vx), r(sh.vy))
    const b: number[] = []
    for (const bo of this.bombs) b.push(r(bo.x), r(bo.y))
    const f: number[] = []
    for (const fo of this.foods) f.push(FOODS.indexOf(fo.def), r(fo.x), r(fo.y), r(fo.life * 10))
    const fx = this.fxQueue
    this.fxQueue = []
    return {
      r: this.round,
      c: this.roundsCleared,
      tl: Math.round(this.timeLeft * 10) / 10,
      st: this.state,
      sc: this.scared,
      p: this.players.map((p) => ({
        id: p.id,
        x: r(p.x),
        y: r(p.y),
        f: p.faceX < 0 ? -1 : 1,
        m: p.moving ? 1 : 0,
        hp: Math.round(p.hp * 10) / 10,
        mh: p.maxHp,
        iv: p.invuln > 0 ? 1 : 0,
        dn: Math.ceil(p.down),
        out: p.out ? 1 : 0,
        rv: Math.round((p.revive / REVIVE_SECONDS) * 100) / 100,
        pk: p.picked ? 1 : 0,
        bf: [r(p.buffs.chifrijo * 10), r(p.buffs.pipa * 10), r(p.buffs.cafe * 10)],
        lv: UPGRADE_IDS.map((id) => p.levels[id]),
        sl: p.slashes.map((sl) => [Math.round(sl.angle * 100), sl.range, Math.round(sl.life * 100)]),
        tm: p.tamales,
        sc: p.scared,
      })),
      e,
      s,
      es,
      b,
      f,
      hz,
      fx,
    }
  }

  private applySnapshot(d: Snapshot) {
    if (d.r !== this.round && d.st === 'playing') {
      this.cb.onRoundStart?.(d.r, d.r % 5 === 0)
    }
    this.round = d.r
    this.roundsCleared = d.c
    this.timeLeft = d.tl
    this.scared = d.sc
    if (d.st !== 'over') this.state = d.st

    const ids = new Set(d.p.map((p) => p.id))
    this.players = this.players.filter((p) => ids.has(p.id))
    for (const ps of d.p) {
      const p = this.players.find((q) => q.id === ps.id)
      if (!p) continue
      if (p === this.me) {
        if (ps.hp < p.hp - 0.5) p.hurt = 0.25
        if (p.down <= 0 && ps.dn > 0) p.moving = false
      } else {
        if (!p.seen) {
          p.x = ps.x
          p.y = ps.y
          p.seen = true
        }
        p.tx = ps.x
        p.ty = ps.y
        p.faceX = ps.f
        p.moving = ps.m === 1
      }
      p.hp = ps.hp
      p.maxHp = ps.mh
      p.invuln = ps.iv ? 0.2 : 0
      p.down = ps.dn
      p.out = ps.out === 1
      p.revive = ps.rv * REVIVE_SECONDS
      p.picked = ps.pk === 1
      p.buffs = { chifrijo: ps.bf[0] / 10, pipa: ps.bf[1] / 10, cafe: ps.bf[2] / 10 }
      UPGRADE_IDS.forEach((id, i) => (p.levels[id] = ps.lv[i]))
      p.slashes = ps.sl.map(([a, range, life]) => ({ angle: a / 100, range, life: life / 100 }))
      p.tamales = ps.tm
      p.scared = ps.sc
    }

    const prev = new Map(this.enemies.map((en) => [en.id, en]))
    const next: Enemy[] = []
    for (let i = 0; i < d.e.length; i += 8) {
      const [id, defIdx, x, y, flags, pct, pose, z] = d.e.slice(i, i + 8)
      const def = CAST[defIdx]
      if (!def) continue
      let en = prev.get(id)
      if (en) {
        en.fx = en.x
        en.fy = en.y
        en.lerp = 0
      } else {
        en = {
          id,
          def,
          sprite: this.sp[def.id],
          x,
          y,
          fx: x,
          fy: y,
          tx: x,
          ty: y,
          lerp: 1,
          hp: pct,
          maxHp: 100,
          speed: 0,
          damage: 0,
          flash: 0,
          touchCd: 0,
          t: 0,
          cd: 0,
          mode: 'move',
          dx: 0,
          dy: 0,
          phase: 0,
          left: false,
          wet: false,
          lastHit: null,
          pose: 0,
          z: 0,
          sx: x,
          sy: y,
          ax: x,
          ay: y,
          atk: 0,
          step: 0,
          trail: [],
        }
      }
      en.tx = x
      en.ty = y
      en.hp = pct
      en.flash = flags & 1 ? 0.1 : 0
      en.left = (flags & 2) !== 0
      en.wet = (flags & 4) !== 0
      en.t = flags & 8 ? 0.6 : 0
      en.pose = pose
      en.z = z
      next.push(en)
    }
    this.enemies = next

    const shots = (flat: number[]) => {
      const out: { x: number; y: number; vx: number; vy: number }[] = []
      for (let i = 0; i < flat.length; i += 4) out.push({ x: flat[i], y: flat[i + 1], vx: flat[i + 2], vy: flat[i + 3] })
      return out
    }
    this.shots = shots(d.s).map((s) => ({ ...s, dmg: 0, pierce: 0, life: 1, hit: new Set(), owner: null }))
    this.enemyShots = shots(d.es).map((s) => ({ ...s, dmg: 0, life: 1 }))
    this.bombs = []
    this.hazards = []
    const hz = d.hz ?? []
    for (let i = 0; i < hz.length; i += 10) {
      const kind = HAZARD_KINDS[hz[i]]
      if (!kind) continue
      this.hazards.push({
        kind,
        style: hz[i + 1],
        x: hz[i + 2],
        y: hz[i + 3],
        a: hz[i + 4] / 100,
        r: hz[i + 5],
        w: hz[i + 6] / 100,
        t: hz[i + 7] / 100,
        warn: hz[i + 8] / 100,
        act: hz[i + 9] / 100,
        dmg: 0,
        hit: new Set(),
      })
    }
    for (let i = 0; i < d.b.length; i += 2) this.bombs.push({ x: d.b[i], y: d.b[i + 1], fuse: 1, radius: 0, dmg: 0, owner: null })
    this.foods = []
    for (let i = 0; i < d.f.length; i += 4) {
      const def = FOODS[d.f[i]]
      if (def) this.foods.push({ def, x: d.f[i + 1], y: d.f[i + 2], life: d.f[i + 3] / 10 })
    }

    for (const ev of d.fx) {
      if (ev[0] === 'b') this.spawnParticles(ev[1], ev[2], ev[3], ev[4], ev[5])
      else if (ev[0] === 't') this.texts.push({ x: ev[1], y: ev[2], text: ev[3], life: 0.9, color: ev[4] })
      else this.showBanner(ev[1])
    }
    this.emitHud()
  }

  private clientUpdate(dt: number) {
    this.banner = Math.max(0, this.banner - dt)
    const me = this.me
    me.hurt = Math.max(0, me.hurt - dt)
    if (this.state === 'playing') {
      this.timeLeft = Math.max(0, this.timeLeft - dt)
      this.moveSelf(dt)
      this.inputTimer -= dt
      if (this.inputTimer <= 0) {
        this.inputTimer = INPUT_DT
        this.cb.onNet?.({
          k: 'in',
          x: Math.round(me.x * 10) / 10,
          y: Math.round(me.y * 10) / 10,
          fx: Math.round(me.faceX * 100) / 100,
          fy: Math.round(me.faceY * 100) / 100,
          mv: me.moving ? 1 : 0,
        })
      }
    }
    for (const e of this.enemies) {
      e.lerp = Math.min(1, e.lerp + dt / SNAP_DT)
      e.x = e.fx + (e.tx - e.fx) * e.lerp
      e.y = e.fy + (e.ty - e.fy) * e.lerp
    }
    for (const p of this.players) {
      p.slashes = p.slashes.filter((s) => (s.life -= dt) > 0)
      if (p === this.me) continue
      const k = Math.min(1, dt * 12)
      p.x += (p.tx - p.x) * k
      p.y += (p.ty - p.y) * k
    }
    for (const s of this.shots) {
      s.x += s.vx * dt
      s.y += s.vy * dt
    }
    for (const s of this.enemyShots) {
      s.x += s.vx * dt
      s.y += s.vy * dt
    }
    for (const h of this.hazards) h.t += dt
    this.hazards = this.hazards.filter((h) => h.t <= h.warn + h.act)
    this.updateFx(dt)
  }

  private draw() {
    const ctx = this.ctx
    const me = this.me
    const focus = me.out ? (this.living()[0] ?? me) : me
    const camX = Math.round(focus.x - VIEW_W / 2)
    const camY = Math.round(focus.y - VIEW_H / 2)
    const sx = (x: number) => x - camX
    const sy = (y: number) => y - camY
    const now = performance.now() / 1000

    this.world.draw(ctx, camX, camY, VIEW_W, VIEW_H)

    for (const p of this.players) {
      if (p.levels.chile <= 0 || !this.alive(p)) continue
      const r = chileRadius(p)
      ctx.fillStyle = 'rgba(216, 56, 44, 0.16)'
      pixelCircle(ctx, sx(p.x), sy(p.y), r)
      ctx.fillStyle = 'rgba(244, 120, 40, 0.55)'
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + now
        ctx.fillRect(Math.round(sx(p.x) + Math.cos(a) * r), Math.round(sy(p.y) + Math.sin(a) * r), 2, 2)
      }
    }

    for (const f of this.foods) {
      if (f.life < 4 && Math.floor(f.life * 8) % 2 === 0) continue
      const bob = Math.sin(now * 4 + f.x) * 1.5
      shadow(ctx, sx(f.x), sy(f.y) + 6, 5)
      drawSprite(ctx, this.sp[f.def.id], sx(f.x), sy(f.y) + bob)
    }

    for (const b of this.bombs) {
      drawSprite(ctx, this.sp.bombeta, sx(b.x), sy(b.y))
      if (Math.floor(now * 20) % 2) {
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(sx(b.x), sy(b.y) - 4, 1, 1)
      }
    }

    this.drawHazards(sx, sy, now, false)

    const drawables: { y: number; fn: () => void }[] = this.enemies.map((e) => ({
      y: e.y,
      fn: () => {
        if (e.def.behavior === 'boss') {
          this.drawBoss(e, sx, sy, now)
          return
        }
        const flyOffset = e.def.behavior === 'fly' ? -6 : 0
        const hopOffset = e.def.behavior === 'hop' && e.t % 0.9 >= 0.5 ? -3 : 0
        shadow(ctx, sx(e.x), sy(e.y) + e.sprite.h / 2, Math.ceil(e.sprite.w / 3))
        drawSprite(ctx, e.sprite, sx(e.x), sy(e.y) + flyOffset + hopOffset, {
          flip: !e.left,
          flash: e.flash > 0,
        })
        if (e.wet) wade(ctx, sx(e.x), sy(e.y) + e.sprite.h / 2, e.sprite.w, now)
        if (e.def.behavior === 'tank') {
          const w = e.sprite.w
          ctx.fillStyle = '#14110f'
          ctx.fillRect(sx(e.x) - w / 2, sy(e.y) - e.sprite.h / 2 - 4, w, 2)
          ctx.fillStyle = '#d8382c'
          ctx.fillRect(sx(e.x) - w / 2, sy(e.y) - e.sprite.h / 2 - 4, Math.max(0, (w * e.hp) / e.maxHp), 2)
        }
      },
    }))
    for (const p of this.players) {
      if (p.out) continue
      drawables.push({ y: p.y, fn: () => this.drawPlayer(p, sx(p.x), sy(p.y), now) })
    }
    drawables.sort((a, b) => a.y - b.y).forEach((d) => d.fn())
    this.drawHazards(sx, sy, now, true)

    for (const p of this.players) {
      for (const s of p.slashes) {
        const alpha = Math.max(0, s.life / 0.16)
        ctx.fillStyle = `rgba(255,255,255,${alpha})`
        for (let a = -1; a <= 1; a += 0.12) {
          const ang = s.angle + a
          for (const k of [0.7, 0.85, 1]) {
            ctx.fillRect(
              Math.round(sx(p.x) + Math.cos(ang) * s.range * k),
              Math.round(sy(p.y) + Math.sin(ang) * s.range * k),
              k === 1 ? 2 : 1,
              k === 1 ? 2 : 1,
            )
          }
        }
        const swing = s.angle - 1 + 2 * (1 - s.life / 0.16)
        drawHeld(ctx, this.sp.machete, sx(p.x) + Math.cos(swing) * 3, sy(p.y) + 2 + Math.sin(swing) * 3, swing)
      }
    }

    for (const s of this.shots) drawSprite(ctx, this.sp.jocote, sx(s.x), sy(s.y))
    for (const s of this.enemyShots) drawSprite(ctx, this.sp.fruta, sx(s.x), sy(s.y))

    for (const p of this.particles) {
      ctx.globalAlpha = p.life / p.max
      ctx.fillStyle = p.color
      ctx.fillRect(Math.round(sx(p.x)), Math.round(sy(p.y)), p.size, p.size)
    }
    ctx.globalAlpha = 1

    ctx.font = FONT
    ctx.textAlign = 'center'
    for (const t of this.texts) {
      ctx.globalAlpha = Math.min(1, t.life * 2)
      ctx.fillStyle = '#14110f'
      ctx.fillText(t.text, Math.round(sx(t.x)) + 1, Math.round(sy(t.y)) + 1)
      ctx.fillStyle = t.color
      ctx.fillText(t.text, Math.round(sx(t.x)), Math.round(sy(t.y)))
    }
    ctx.globalAlpha = 1

    if (this.coop) this.drawTeamMarkers(sx, sy)

    if (this.round >= 8) {
      const k = Math.min(0.42, (this.round - 7) * 0.025)
      ctx.fillStyle = this.round >= 18 ? `rgba(10, 12, 48, ${k})` : `rgba(120, 40, 20, ${k * 0.6})`
      ctx.fillRect(0, 0, VIEW_W, VIEW_H)
      if (this.round >= 18) {
        ctx.fillStyle = '#e8ff7a'
        for (let i = 0; i < 18; i++) {
          const fx = (i * 97 + Math.sin(now + i) * 20) % VIEW_W
          const fy = (i * 53 + Math.cos(now * 0.8 + i) * 14) % VIEW_H
          if (Math.sin(now * 3 + i) > 0.2) ctx.fillRect(Math.round(fx), Math.round(fy), 1, 1)
        }
      }
    }

    if (me.hurt > 0) {
      ctx.fillStyle = `rgba(216, 56, 44, ${me.hurt})`
      ctx.fillRect(0, 0, VIEW_W, 3)
      ctx.fillRect(0, VIEW_H - 3, VIEW_W, 3)
      ctx.fillRect(0, 0, 3, VIEW_H)
      ctx.fillRect(VIEW_W - 3, 0, 3, VIEW_H)
    }

    if (this.banner > 0) {
      ctx.globalAlpha = Math.min(1, this.banner)
      ctx.font = '16px "Press Start 2P", monospace'
      ctx.fillStyle = '#14110f'
      ctx.fillText(this.bannerText, VIEW_W / 2 + 2, 72)
      ctx.fillStyle = '#f4c83a'
      ctx.fillText(this.bannerText, VIEW_W / 2, 70)
      ctx.globalAlpha = 1
    }

    if (this.coop) {
      if (me.down > 0) this.caption(`¡CAÍSTE! Un compañero te reanima · ${Math.ceil(me.down)}s`, '#ff8a7a')
      else if (me.out) this.caption('Espectando · volvés en la próxima ronda', '#d9dde0')
      else if (this.state === 'upgrade' && me.picked) this.caption('Esperando a que el equipo elija mejora…', '#f4c83a')
    }

    if (this.joy) {
      // el canvas puede estar recortado (cover) o con franjas (contain)
      const rect = this.canvas.getBoundingClientRect()
      const fit = getComputedStyle(this.canvas).objectFit
      const fitW = rect.width / VIEW_W
      const fitH = rect.height / VIEW_H
      const scale = fit === 'cover' ? Math.max(fitW, fitH) : Math.min(fitW, fitH)
      const k = 1 / scale
      const ox = (this.joy.ox - rect.left - (rect.width - VIEW_W * scale) / 2) * k
      const oy = (this.joy.oy - rect.top - (rect.height - VIEW_H * scale) / 2) * k
      ctx.strokeStyle = 'rgba(255,255,255,0.4)'
      ctx.beginPath()
      ctx.arc(ox, oy, 18, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = 'rgba(255,255,255,0.5)'
      const dx = clamp((this.joy.x - this.joy.ox) * k, -18, 18)
      const dy = clamp((this.joy.y - this.joy.oy) * k, -18, 18)
      ctx.fillRect(ox + dx - 4, oy + dy - 4, 8, 8)
    }

    if (this.state === 'paused') {
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.fillRect(0, 0, VIEW_W, VIEW_H)
      ctx.font = '16px "Press Start 2P", monospace'
      ctx.fillStyle = '#ffffff'
      ctx.fillText('PAUSA', VIEW_W / 2, VIEW_H / 2)
      ctx.font = FONT
      ctx.fillText('P o Esc para seguir', VIEW_W / 2, VIEW_H / 2 + 18)
    }
  }

  private drawPlayer(p: Player, x: number, y: number, now: number) {
    const ctx = this.ctx
    if (p.down > 0) {
      shadow(ctx, x, y + 8, 6)
      drawSprite(ctx, p.sprite, x, y + 4, { flip: p.faceX < 0, alpha: 0.55 })
      const pct = p.revive / REVIVE_SECONDS
      ctx.fillStyle = '#14110f'
      ctx.fillRect(Math.round(x - 10), Math.round(y - 16), 20, 4)
      ctx.fillStyle = '#7de36f'
      ctx.fillRect(Math.round(x - 9), Math.round(y - 15), Math.round(18 * pct), 2)
      if (Math.floor(now * 3) % 2 === 0) {
        ctx.font = FONT
        ctx.textAlign = 'center'
        ctx.fillStyle = '#14110f'
        ctx.fillText('AYUDA', Math.round(x) + 1, Math.round(y - 20) + 1)
        ctx.fillStyle = '#ff8a7a'
        ctx.fillText('AYUDA', Math.round(x), Math.round(y - 20))
      }
      return
    }
    if (p.invuln > 0 && Math.floor(now * 30) % 2 === 0) return
    const bob = p.moving ? Math.round(Math.sin(now * 14)) : 0
    shadow(ctx, x, y + 8, 5)
    drawSprite(ctx, p.sprite, x, y + bob, { flip: p.faceX < 0 })
    if (this.world.isWater(p.x, p.y)) wade(ctx, x, y + 8, 14, now)
    if (p.levels.machete > 0 && p.slashes.length === 0) {
      const side = p.faceX < 0 ? -1 : 1
      drawHeld(ctx, this.sp.machete, x + side * 5, y + 2 + bob, side > 0 ? 1.15 : Math.PI - 1.15)
    }
    if (this.coop && p !== this.me) {
      ctx.fillStyle = '#14110f'
      ctx.fillRect(Math.round(x - 3), Math.round(y - 15), 7, 4)
      ctx.fillStyle = TEAM_COLORS[p.color]
      ctx.fillRect(Math.round(x - 2), Math.round(y - 14), 5, 2)
    }
  }

  private drawTeamMarkers(sx: (x: number) => number, sy: (y: number) => number) {
    const ctx = this.ctx
    for (const p of this.players) {
      if (p === this.me || p.out) continue
      const x = sx(p.x)
      const y = sy(p.y)
      if (x >= 0 && x < VIEW_W && y >= 0 && y < VIEW_H) continue
      const cx = clamp(x, 6, VIEW_W - 7)
      const cy = clamp(y, 6, VIEW_H - 7)
      ctx.fillStyle = '#14110f'
      ctx.fillRect(Math.round(cx - 4), Math.round(cy - 4), 9, 9)
      ctx.fillStyle = p.down > 0 ? (Math.floor(performance.now() / 250) % 2 ? '#ffffff' : TEAM_COLORS[p.color]) : TEAM_COLORS[p.color]
      ctx.fillRect(Math.round(cx - 3), Math.round(cy - 3), 7, 7)
    }
  }

  private caption(text: string, color: string) {
    const ctx = this.ctx
    ctx.font = FONT
    ctx.textAlign = 'center'
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.fillRect(0, VIEW_H - 26, VIEW_W, 16)
    ctx.fillStyle = color
    ctx.fillText(text, VIEW_W / 2, VIEW_H - 15)
  }
}

function chileRadius(p: Player) {
  return 20 + 7 * p.levels.chile
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}

function angleDiff(a: number, b: number) {
  let d = a - b
  while (d > Math.PI) d -= Math.PI * 2
  while (d < -Math.PI) d += Math.PI * 2
  return d
}

function isFlying(def: AnimalDef) {
  return (def as BossDef).flying === true
}

function bannerName(name: string) {
  return name
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Cuánto de la lengua del oso está afuera (sale rápido y vuelve). */
function tongueReach(k: number) {
  return k < 0.4 ? k / 0.4 : Math.max(0, 1 - (k - 0.4) / 0.6)
}

function inHazard(h: Hazard, x: number, y: number, k: number) {
  const dx = x - h.x
  const dy = y - h.y
  const d = Math.hypot(dx, dy)
  switch (h.kind) {
    case 'circle':
    case 'coil':
      return d < h.r + 4
    case 'cone':
      return d < h.r + 4 && Math.abs(angleDiff(Math.atan2(dy, dx), h.a)) < h.w
    case 'ring':
      return Math.abs(d - h.r * Math.min(1, k)) < 7
    case 'line':
    case 'lane': {
      const ca = Math.cos(h.a)
      const sa = Math.sin(h.a)
      const along = dx * ca + dy * sa
      if (Math.abs(-dx * sa + dy * ca) > h.w / 2 + 5) return false
      if (h.kind === 'line') return along >= -4 && along <= h.r * tongueReach(k)
      return Math.abs(along - h.r * k) < 18
    }
  }
}

/** Aviso rojo en el suelo que se va llenando hasta el golpe. */
function drawTelegraph(ctx: CanvasRenderingContext2D, h: Hazard, x: number, y: number, p: number, now: number) {
  const blink = p > 0.7 && Math.floor(now * 16) % 2 === 0 ? 0.12 : 0
  const base = h.style === 2 && h.kind === 'line' ? 0.1 : 0.12
  ctx.fillStyle = `rgba(216, 56, 44, ${base + 0.08 * p + blink})`
  switch (h.kind) {
    case 'circle':
    case 'coil':
      pixelCircle(ctx, x, y, h.r)
      ctx.fillStyle = `rgba(216, 56, 44, ${0.18 + blink})`
      pixelCircle(ctx, x, y, Math.max(1, Math.round(h.r * p)))
      ctx.fillStyle = 'rgba(255, 107, 91, 0.8)'
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + now * 0.8
        ctx.fillRect(Math.round(x + Math.cos(a) * h.r), Math.round(y + Math.sin(a) * h.r), 1, 1)
      }
      break
    case 'cone':
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.arc(x, y, h.r, h.a - h.w, h.a + h.w)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = `rgba(216, 56, 44, ${0.2 + blink})`
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.arc(x, y, h.r * p, h.a - h.w, h.a + h.w)
      ctx.closePath()
      ctx.fill()
      break
    case 'line':
    case 'lane':
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(h.a)
      ctx.fillRect(0, -h.w / 2, h.r, h.w)
      ctx.fillStyle = `rgba(216, 56, 44, ${0.16 + blink})`
      ctx.fillRect(0, -h.w / 2, h.r * p, h.w)
      ctx.fillStyle = 'rgba(255, 107, 91, 0.85)'
      if (h.kind === 'lane') {
        const shift = (now * 40) % 24
        for (let d = shift; d < h.r; d += 24) {
          for (let j = 0; j < 4; j++) {
            ctx.fillRect(d - j, -j - 1, 1, 1)
            ctx.fillRect(d - j, j, 1, 1)
          }
        }
      } else {
        for (let d = 0; d < h.r; d += 6) ctx.fillRect(d, 0, 3, 1)
      }
      ctx.restore()
      break
    case 'ring':
      ctx.fillStyle = h.style === 1 ? 'rgba(47, 181, 216, 0.6)' : 'rgba(161, 90, 214, 0.6)'
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2
        ctx.fillRect(Math.round(x + Math.cos(a) * h.r), Math.round(y + Math.sin(a) * h.r), 1, 1)
      }
      pixelCircle(ctx, x, y, Math.round(4 + 6 * p))
      break
  }
}

/** Lo que queda en el suelo cuando cae un golpe redondo. */
function drawImpact(ctx: CanvasRenderingContext2D, h: Hazard, x: number, y: number, k: number) {
  ctx.globalAlpha = Math.max(0, 1 - k)
  if (h.style === 1) {
    ctx.fillStyle = '#4d2d14'
    pixelCircle(ctx, x, y, Math.round(h.r * 0.6) + 1)
    ctx.fillStyle = '#8a5428'
    pixelCircle(ctx, x, y - 1, Math.round(h.r * 0.6))
    ctx.fillStyle = '#14110f'
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4 + h.x
      const d = h.r * (0.25 + k * 1.1) * (0.6 + 0.4 * Math.abs(Math.sin(i * 1.7)))
      ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.8), 2, 1)
    }
  } else if (h.style === 2) {
    const s0 = k * Math.PI * 3
    for (let i = 0; i < 26; i++) {
      const a = s0 - i * 0.07
      ctx.fillStyle = i < 8 ? '#ffffff' : '#7ad957'
      ctx.fillRect(Math.round(x + Math.cos(a) * h.r * 0.85), Math.round(y + Math.sin(a) * h.r * 0.85), 2, 2)
      ctx.fillRect(Math.round(x + Math.cos(a + Math.PI) * h.r * 0.55), Math.round(y + Math.sin(a + Math.PI) * h.r * 0.55), 2, 2)
    }
  } else {
    const rr = h.r * (0.5 + 0.8 * k)
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2
      ctx.fillStyle = i % 3 ? '#d9b38c' : '#ffffff'
      ctx.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr * 0.7), 2, 2)
    }
  }
  ctx.globalAlpha = 1
}

/** Zarpazo (tres rayas) o mordida (dos filas de dientes que se cierran). */
function drawClaws(ctx: CanvasRenderingContext2D, h: Hazard, x: number, y: number, k: number) {
  ctx.globalAlpha = Math.max(0, 1 - k)
  if (h.style === 1) {
    const gap = Math.round((1 - Math.min(1, k * 3)) * 9)
    ctx.save()
    ctx.translate(x + Math.cos(h.a) * h.r * 0.6, y + Math.sin(h.a) * h.r * 0.6)
    ctx.rotate(h.a)
    for (let i = -3; i <= 3; i++) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(i * 4 - 1, -gap - 4, 3, 4)
      ctx.fillRect(i * 4 + 1, gap, 3, 4)
      ctx.fillStyle = '#d8382c'
      ctx.fillRect(i * 4, -gap - 1, 1, 1)
    }
    ctx.restore()
  } else {
    for (const j of [-1, 0, 1]) {
      for (let d = h.r * 0.3; d < h.r * Math.min(1, 0.3 + k * 2.5); d += 1.5) {
        const a = h.a + j * h.w * 0.45 + (d / h.r - 0.6) * 0.35
        const px = Math.round(x + Math.cos(a) * d)
        const py = Math.round(y + Math.sin(a) * d)
        ctx.fillStyle = '#d8382c'
        ctx.fillRect(px, py + 1, 2, 1)
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(px, py, 2, 1)
      }
    }
  }
  ctx.globalAlpha = 1
}

function drawTongue(ctx: CanvasRenderingContext2D, h: Hazard, x: number, y: number, k: number) {
  const reach = Math.round(h.r * tongueReach(k))
  if (reach <= 0) return
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(h.a)
  ctx.fillStyle = '#c45a78'
  ctx.fillRect(0, -2, reach, 4)
  ctx.fillStyle = '#f29bb0'
  ctx.fillRect(0, -1, reach, 2)
  ctx.fillStyle = '#c45a78'
  pixelCircle(ctx, reach, 0, 3)
  ctx.fillStyle = '#f29bb0'
  pixelCircle(ctx, reach, 0, 2)
  ctx.restore()
}

/** Anillo de la boa: escamas que giran y se van cerrando. */
function drawCoil(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, now: number) {
  const n = 14
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + now * 2
    const px = Math.round(x + Math.cos(a) * r)
    const py = Math.round(y + Math.sin(a) * r * 0.8)
    const big = i === 0 ? 5 : 4
    ctx.fillStyle = '#14110f'
    pixelCircle(ctx, px, py, big)
    ctx.fillStyle = '#1f6b2a'
    pixelCircle(ctx, px, py, big - 1)
    ctx.fillStyle = '#4fbf4a'
    pixelCircle(ctx, px, py - 1, big - 2)
    ctx.fillStyle = i === 0 ? '#d8382c' : i % 2 ? '#f4c83a' : '#7ad957'
    ctx.fillRect(px - 1, py - 1, 2, 2)
  }
}

/** Onda que se abre: chillido (morado) u ola (azul con espuma). */
function drawRing(ctx: CanvasRenderingContext2D, h: Hazard, x: number, y: number, k: number) {
  const rr = h.r * k
  const n = Math.max(20, Math.round(rr * 1.3))
  const water = h.style === 1
  const bands: [number, string][] = water
    ? [[0, '#2fb5d8'], [-3, '#d4ecf2'], [-6, '#3f8fd0']]
    : [[0, '#e2c6ff'], [-3, '#a15ad6'], [-9, '#a15ad6']]
  ctx.globalAlpha = Math.max(0.25, 1 - k * 0.6)
  for (const [off, color] of bands) {
    const r = rr + off
    if (r <= 0) continue
    ctx.fillStyle = color
    for (let i = 0; i < n; i++) {
      if (off === -9 && i % 3) continue
      const a = (i / n) * Math.PI * 2 + (water ? Math.sin(i * 0.9 + k * 12) * 0.02 : 0)
      ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 2, 2)
    }
  }
  ctx.globalAlpha = 1
}

function pixelCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  for (let y = -r; y <= r; y += 1) {
    const w = Math.round(Math.sqrt(r * r - y * y))
    ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2, 1)
  }
}

function drawHeld(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number, angle: number) {
  ctx.save()
  ctx.translate(Math.round(x), Math.round(y))
  ctx.rotate(angle + Math.PI / 4)
  ctx.drawImage(s.img, 0, -s.h)
  ctx.restore()
}

function wade(ctx: CanvasRenderingContext2D, x: number, bottom: number, w: number, now: number) {
  const left = Math.round(x - w / 2) - 1
  const top = Math.round(bottom) - 5
  ctx.fillStyle = '#3f8fd0'
  ctx.fillRect(left, top, w + 2, 6)
  ctx.fillStyle = '#9fd3f2'
  const shift = Math.floor(now * 6) % 3
  for (let i = shift; i < w + 2; i += 3) ctx.fillRect(left + i, top, 2, 1)
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.fillRect(Math.round(x - w), Math.round(y - 1), w * 2, 2)
  ctx.fillRect(Math.round(x - w + 1), Math.round(y - 2), w * 2 - 2, 1)
}
