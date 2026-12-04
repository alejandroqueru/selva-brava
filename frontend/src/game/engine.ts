import {
  ANIMALS,
  BUFF_SECONDS,
  FOODS,
  JAGUAR,
  MAX_ROUNDS,
  ROUND_SECONDS,
  UPGRADES,
  type AnimalDef,
  type FoodDef,
  type FoodId,
  type UpgradeDef,
  type UpgradeId,
} from './data'
import { Rng } from './rng'
import { drawSprite, sprites, type Sprite } from './sprites'
import { CHUNK, World } from './world'

export const VIEW_W = 480
export const VIEW_H = 270

const FONT = '8px "Press Start 2P", monospace'
const MAX_ENEMIES = 230
const FAR_AWAY = 460

interface Enemy {
  def: AnimalDef
  sprite: Sprite
  x: number
  y: number
  hp: number
  maxHp: number
  speed: number
  damage: number
  flash: number
  touchCd: number
  t: number
  cd: number
  mode: 'move' | 'windup' | 'dash'
  dx: number
  dy: number
  phase: number
  left: boolean
  wet: boolean
}

interface Shot {
  x: number
  y: number
  vx: number
  vy: number
  dmg: number
  pierce: number
  life: number
  hit: Set<Enemy>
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

interface Slash {
  angle: number
  range: number
  life: number
}

export interface Hud {
  round: number
  cleared: number
  timeLeft: number
  hp: number
  maxHp: number
  tamales: number
  scared: number
  buffs: { chifrijo: number; pipa: number; cafe: number }
  levels: Record<UpgradeId, number>
  boss: { hp: number; max: number } | null
  paused: boolean
}

export interface GameSummary {
  rounds: number
  tamales: number
  scared: number
  victory: boolean
  foods: Record<FoodId, number>
}

export interface GameCallbacks {
  onHud: (hud: Hud) => void
  onUpgrade: (choices: UpgradeDef[], levels: Record<UpgradeId, number>) => void
  onGameOver: (summary: GameSummary) => void
  onRoundStart?: (round: number, boss: boolean) => void
}

type State = 'playing' | 'upgrade' | 'paused' | 'over'

export class Game {
  private ctx: CanvasRenderingContext2D
  private rng: Rng
  private world: World
  private sp = sprites()
  private raf = 0
  private last = 0
  private hudTimer = 0
  private state: State = 'playing'

  private px = CHUNK / 2
  private py = CHUNK / 2
  private faceX = 1
  private faceY = 0
  private moving = false
  private hp = 100
  private maxHp = 100
  private invuln = 0
  private hurt = 0
  private buffs = { chifrijo: 0, pipa: 0, cafe: 0 }
  private levels: Record<UpgradeId, number> = {
    machete: 1,
    honda: 1,
    bombetas: 0,
    chile: 0,
    botas: 0,
    corazon: 0,
    sombrero: 0,
    iman: 0,
  }
  private cds = { machete: 0.5, honda: 0, bombetas: 0, chile: 0 }

  private enemies: Enemy[] = []
  private shots: Shot[] = []
  private enemyShots: EnemyShot[] = []
  private bombs: Bomb[] = []
  private foods: FoodItem[] = []
  private particles: Particle[] = []
  private texts: FloatText[] = []
  private slashes: Slash[] = []

  private round = 1
  private roundsCleared = 0
  private timeLeft = ROUND_SECONDS
  private spawnTimer = 1.5
  private foodTimer = 4
  private banner = 0
  private bannerText = ''

  private tamales = 0
  private scared = 0
  private eaten: Record<FoodId, number> = { gallopinto: 0, tamal: 0, chifrijo: 0, pipa: 0, cafe: 0 }

  private keys = new Set<string>()
  private joy: { ox: number; oy: number; x: number; y: number } | null = null

  private canvas: HTMLCanvasElement
  private cb: GameCallbacks

  constructor(canvas: HTMLCanvasElement, seed: string | number | bigint, cb: GameCallbacks) {
    this.canvas = canvas
    this.cb = cb
    canvas.width = VIEW_W
    canvas.height = VIEW_H
    this.ctx = canvas.getContext('2d')!
    this.ctx.imageSmoothingEnabled = false
    this.rng = new Rng(seed)
    this.world = new World(seed)
    const [startX, startY] = this.world.findDry(this.px, this.py)
    this.px = startX
    this.py = startY
    this.showBanner('RONDA 1')
    this.bind()
  }

  start() {
    this.last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(1 / 30, (now - this.last) / 1000)
      this.last = now
      if (this.state === 'playing') this.update(dt)
      this.draw()
      this.hudTimer -= dt
      if (this.hudTimer <= 0) {
        this.hudTimer = 0.1
        this.emitHud()
      }
      if (this.state !== 'over') this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
    this.cb.onRoundStart?.(1, false)
  }

  debugStep(frames: number, dt = 1 / 30, keys: string[] = []) {
    this.keys = new Set(keys)
    for (let i = 0; i < frames && this.state === 'playing'; i++) this.update(dt)
    this.draw()
    this.emitHud()
    return { state: this.state, round: this.round, hp: this.hp, enemies: this.enemies.length, scared: this.scared, foods: this.foods.length, tamales: this.tamales }
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    window.removeEventListener('keydown', this.onKeyDown)
    window.removeEventListener('keyup', this.onKeyUp)
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    window.removeEventListener('pointermove', this.onPointerMove)
    window.removeEventListener('pointerup', this.onPointerUp)
  }

  togglePause() {
    if (this.state === 'playing') this.state = 'paused'
    else if (this.state === 'paused') {
      this.state = 'playing'
      this.last = performance.now()
    }
    this.emitHud()
  }

  surrender() {
    if (this.state === 'over') return
    this.finish(false)
  }

  chooseUpgrade(id: UpgradeId) {
    if (this.state !== 'upgrade') return
    this.levels[id] += 1
    if (id === 'corazon') {
      this.maxHp += 20
      this.hp = Math.min(this.maxHp, this.hp + 40)
    }
    this.round += 1
    this.timeLeft = ROUND_SECONDS
    this.spawnTimer = 1.2
    const boss = this.round % 5 === 0
    if (boss) this.spawnJaguar()
    else if (this.round >= 2) this.spawnHorde()
    this.showBanner(boss ? `RONDA ${this.round} · ¡JAGUAR!` : `RONDA ${this.round}`)
    this.state = 'playing'
    this.last = performance.now()
    this.cb.onRoundStart?.(this.round, boss)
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

  private update(dt: number) {
    this.timeLeft -= dt
    this.banner = Math.max(0, this.banner - dt)
    this.invuln = Math.max(0, this.invuln - dt)
    this.hurt = Math.max(0, this.hurt - dt)
    for (const b of ['chifrijo', 'pipa', 'cafe'] as const) {
      this.buffs[b] = Math.max(0, this.buffs[b] - dt)
    }

    this.updatePlayer(dt)
    this.updateSpawns(dt)
    this.updateEnemies(dt)
    this.updateWeapons(dt)
    this.updateShots(dt)
    this.updateFoods(dt)
    this.updateFx(dt)

    if (this.hp <= 0) {
      this.finish(false)
      return
    }
    if (this.timeLeft <= 0) this.clearRound()
  }

  private updatePlayer(dt: number) {
    const [ix, iy] = this.input()
    this.moving = ix !== 0 || iy !== 0
    if (this.moving) {
      this.faceX = ix
      this.faceY = iy
    }
    const wet = this.world.isWater(this.px, this.py) ? 0.6 : 1
    const speed = 72 * (1 + 0.12 * this.levels.botas) * (this.buffs.pipa > 0 ? 1.5 : 1) * wet
    this.px += ix * speed * dt
    this.py += iy * speed * dt
  }

  private get difficulty() {
    const r = this.round - 1
    return {
      hp: 1 + r * 0.16,
      speed: 1 + Math.min(r, 20) * 0.015,
      dmg: 1 + r * 0.06,
    }
  }

  private updateSpawns(dt: number) {
    this.spawnTimer -= dt
    if (this.spawnTimer > 0) return
    this.spawnTimer = Math.max(0.16, 1.3 - this.round * 0.06)
    if (this.enemies.length >= MAX_ENEMIES) return
    this.spawnGroup()
    if (this.round >= 3 && this.rng.next() < Math.min(0.6, this.round * 0.05)) this.spawnGroup()
  }

  private spawnGroup() {
    const pool = ANIMALS.filter((a) => a.from <= this.round)
    const def = this.rng.weighted(pool, (a) => a.weight)
    const [x, y] = this.spawnPoint()
    const n = def.pack ? Math.min(this.rng.int(def.pack[0], def.pack[1]), 2 + Math.ceil(this.round / 2)) : 1
    for (let i = 0; i < n; i++) {
      this.addEnemy(def, x + this.rng.range(-14, 14), y + this.rng.range(-14, 14))
    }
  }

  private spawnHorde() {
    const pool = ANIMALS.filter((a) => a.from <= this.round && a.behavior !== 'tank')
    const n = Math.min(4 + this.round, 24)
    const offset = this.rng.range(0, Math.PI * 2)
    for (let i = 0; i < n; i++) {
      const def = this.rng.weighted(pool, (a) => a.weight)
      const ang = offset + (i / n) * Math.PI * 2
      this.addEnemy(def, this.px + Math.cos(ang) * 230, this.py + Math.sin(ang) * 150)
    }
  }

  private spawnPoint(): [number, number] {
    const ang = this.rng.range(0, Math.PI * 2)
    const dist = this.rng.range(250, 300)
    return [this.px + Math.cos(ang) * dist, this.py + Math.sin(ang) * dist]
  }

  private addEnemy(def: AnimalDef, x: number, y: number, hpMult = 1) {
    const d = this.difficulty
    const hp = def.hp * d.hp * hpMult
    this.enemies.push({
      def,
      sprite: this.sp[def.id],
      x,
      y,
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
      left: x > this.px,
      wet: false,
    })
  }

  private spawnJaguar() {
    const [x, y] = this.spawnPoint()
    const tier = this.round / 5
    this.addEnemy(JAGUAR, x, y, 1 + (tier - 1) * 0.9)
  }

  private updateEnemies(dt: number) {
    const list = this.enemies
    for (const e of list) {
      e.flash = Math.max(0, e.flash - dt)
      e.touchCd = Math.max(0, e.touchCd - dt)
      e.t += dt
      e.cd -= dt
      const dx = this.px - e.x
      const dy = this.py - e.y
      const dist = Math.hypot(dx, dy) || 1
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
        case 'dash':
        case 'boss': {
          const range = e.def.behavior === 'boss' ? 130 : 80
          if (e.mode === 'move' && e.cd <= 0 && dist < range) {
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
            const k = e.def.behavior === 'boss' ? 3.4 : 4.5
            vx = e.dx * e.speed * k
            vy = e.dy * e.speed * k
            if (e.t > 0.35) {
              e.mode = 'move'
              e.cd = e.def.behavior === 'boss' ? 2.2 : 2.8
            }
          }
          break
        }
      }

      const flies = e.def.behavior === 'fly' || e.def.behavior === 'swarm'
      e.wet = !flies && this.world.isWater(e.x, e.y)
      const water = e.wet ? (e.def.id === 'cocodrilo' ? 1.8 : 0.6) : 1
      e.x += vx * dt * water
      e.y += vy * dt * water
      if (dist > FAR_AWAY) {
        const [nx, ny] = this.spawnPoint()
        e.x = nx
        e.y = ny
      }
      if (Math.abs(vx) > 1) e.left = vx < 0

      if (dist < e.def.radius + 6 && e.touchCd <= 0) {
        e.touchCd = 0.8
        this.damagePlayer(e.damage)
      }
    }

    for (let i = 0; i < list.length; i++) {
      const a = list[i]
      if (a.def.behavior === 'fly') continue
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j]
        if (b.def.behavior === 'fly') continue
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

  private damagePlayer(amount: number) {
    if (this.invuln > 0) return
    const dmg = amount * (1 - 0.1 * this.levels.sombrero)
    this.hp -= dmg
    this.invuln = 0.35
    this.hurt = 0.25
    this.say(this.px, this.py - 14, `-${Math.round(dmg)}`, '#ff6b5b')
  }

  private updateWeapons(dt: number) {
    const haste = this.buffs.cafe > 0 ? 0.5 : 1
    const power = this.buffs.chifrijo > 0 ? 2 : 1
    const L = this.levels

    this.cds.machete -= dt
    if (L.machete > 0 && this.cds.machete <= 0) {
      this.cds.machete = (0.95 - 0.08 * L.machete) * haste
      const range = 28 + 5 * L.machete
      const dmg = (10 + 4 * L.machete) * power
      const near = this.nearest(range + 16)
      const base = near ? Math.atan2(near.y - this.py, near.x - this.px) : Math.atan2(this.faceY, this.faceX)
      const angles = L.machete >= 3 ? [base, base + Math.PI] : [base]
      for (const ang of angles) {
        this.slashes.push({ angle: ang, range, life: 0.16 })
        for (const e of this.enemies) {
          const dx = e.x - this.px
          const dy = e.y - this.py
          const d = Math.hypot(dx, dy)
          if (d > range + e.def.radius) continue
          if (Math.abs(angleDiff(Math.atan2(dy, dx), ang)) > 1.35) continue
          this.hit(e, dmg, dx / (d || 1), dy / (d || 1), 10)
        }
      }
    }

    this.cds.honda -= dt
    if (L.honda > 0 && this.cds.honda <= 0) {
      const target = this.nearest(230)
      if (target) {
        this.cds.honda = (1.05 - 0.08 * L.honda) * haste
        const ang = Math.atan2(target.y - this.py, target.x - this.px)
        for (let i = 0; i < L.honda; i++) {
          const a = ang + (i - (L.honda - 1) / 2) * 0.16
          this.shots.push({
            x: this.px,
            y: this.py - 3,
            vx: Math.cos(a) * 210,
            vy: Math.sin(a) * 210,
            dmg: (5 + 2 * L.honda) * power,
            pierce: L.honda >= 4 ? 2 : 0,
            life: 1.2,
            hit: new Set(),
          })
        }
      }
    }

    this.cds.bombetas -= dt
    if (L.bombetas > 0 && this.cds.bombetas <= 0) {
      this.cds.bombetas = (3.2 - 0.35 * L.bombetas) * haste
      const near = this.enemies.filter((e) => Math.hypot(e.x - this.px, e.y - this.py) < 190)
      const t = near.length ? this.rng.pick(near) : null
      this.bombs.push({
        x: t ? t.x : this.px + this.rng.range(-60, 60),
        y: t ? t.y : this.py + this.rng.range(-60, 60),
        fuse: 0.55,
        radius: 22 + 5 * L.bombetas,
        dmg: (12 + 6 * L.bombetas) * power,
      })
    }

    this.cds.chile -= dt
    if (L.chile > 0 && this.cds.chile <= 0) {
      this.cds.chile = 0.5 * haste
      const r = this.chileRadius
      const dmg = (2 + 2 * L.chile) * power
      for (const e of this.enemies) {
        if (Math.hypot(e.x - this.px, e.y - this.py) < r + e.def.radius) this.hit(e, dmg, 0, 0, 0)
      }
    }

    for (const b of this.bombs) {
      b.fuse -= dt
      if (b.fuse <= 0) {
        for (const e of this.enemies) {
          const dx = e.x - b.x
          const dy = e.y - b.y
          const d = Math.hypot(dx, dy)
          if (d < b.radius + e.def.radius) this.hit(e, b.dmg, dx / (d || 1), dy / (d || 1), 14)
        }
        this.burst(b.x, b.y, ['#f4c83a', '#f08a24', '#d8382c', '#ffffff'], 26, 90)
        this.say(b.x, b.y - 8, '¡PUM!', '#f4c83a')
      }
    }
    this.bombs = this.bombs.filter((b) => b.fuse > 0)
    this.slashes = this.slashes.filter((s) => (s.life -= dt) > 0)
    this.reap()
  }

  private get chileRadius() {
    return 20 + 7 * this.levels.chile
  }

  private nearest(max: number): Enemy | null {
    let best: Enemy | null = null
    let bd = max
    for (const e of this.enemies) {
      const d = Math.hypot(e.x - this.px, e.y - this.py)
      if (d < bd) {
        bd = d
        best = e
      }
    }
    return best
  }

  private hit(e: Enemy, dmg: number, nx: number, ny: number, knock: number) {
    e.hp -= dmg
    e.flash = 0.1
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
      this.burst(e.x, e.y, ['#ffffff', '#d9dde0', '#9aa0a6'], e.def.behavior === 'boss' ? 40 : 8, 40)
      if (e.def.behavior === 'boss') {
        this.say(e.x, e.y - 16, '¡El jaguar se fue!', '#f4c83a')
        this.dropFood(FOODS.find((f) => f.id === 'tamal')!, e.x - 8, e.y)
        this.dropFood(FOODS.find((f) => f.id === 'gallopinto')!, e.x + 8, e.y)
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
          this.hit(e, s.dmg, s.vx / 210, s.vy / 210, 5)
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
      if (Math.hypot(s.x - this.px, s.y - this.py) < 7) {
        s.life = 0
        this.damagePlayer(s.dmg)
      }
    }
    this.enemyShots = this.enemyShots.filter((s) => s.life > 0)
  }

  private updateFoods(dt: number) {
    this.foodTimer -= dt
    if (this.foodTimer <= 0) {
      this.foodTimer = this.rng.range(6, 10)
      const ang = this.rng.range(0, Math.PI * 2)
      const d = this.rng.range(60, 150)
      this.dropFood(
        this.rng.weighted(FOODS, (f) => f.weight),
        this.px + Math.cos(ang) * d,
        this.py + Math.sin(ang) * d,
      )
    }
    const reach = 12 + 14 * this.levels.iman
    for (const f of this.foods) {
      f.life -= dt
      const d = Math.hypot(f.x - this.px, f.y - this.py)
      if (d < reach * 2 && this.levels.iman > 0) {
        f.x += ((this.px - f.x) / d) * 60 * dt
        f.y += ((this.py - f.y) / d) * 60 * dt
      }
      if (d < reach) {
        f.life = 0
        this.eat(f.def)
      }
    }
    this.foods = this.foods.filter((f) => f.life > 0)
  }

  private dropFood(def: FoodDef, x: number, y: number) {
    this.foods.push({
      def,
      x,
      y,
      life: 18,
    })
  }

  private eat(def: FoodDef) {
    this.eaten[def.id] += 1
    switch (def.id) {
      case 'gallopinto':
        this.hp = Math.min(this.maxHp, this.hp + 35)
        break
      case 'tamal':
        this.tamales += 1
        break
      case 'chifrijo':
        this.buffs.chifrijo = BUFF_SECONDS
        break
      case 'pipa':
        this.buffs.pipa = BUFF_SECONDS
        this.hp = Math.min(this.maxHp, this.hp + 10)
        break
      case 'cafe':
        this.buffs.cafe = BUFF_SECONDS
        break
    }
    this.say(this.px, this.py - 18, `${def.name}!`, '#f4c83a')
    this.burst(this.px, this.py, ['#f4c83a', '#ffffff', '#4fbf4a'], 12, 50)
  }

  private clearRound() {
    this.roundsCleared = this.round
    for (const e of this.enemies) this.burst(e.x, e.y, ['#ffffff', '#d9dde0'], 4, 30)
    this.enemies = []
    this.enemyShots = []
    this.bombs = []
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.1)
    if (this.round >= MAX_ROUNDS) {
      this.finish(true)
      return
    }
    this.state = 'upgrade'
    this.emitHud()
    this.cb.onUpgrade(this.pickUpgrades(), { ...this.levels })
  }

  private pickUpgrades(): UpgradeDef[] {
    const available = UPGRADES.filter((u) => this.levels[u.id] < u.max)
    const out: UpgradeDef[] = []
    while (out.length < 3 && available.length) {
      const i = Math.floor(this.rng.next() * available.length)
      out.push(available.splice(i, 1)[0])
    }
    return out
  }

  private finish(victory: boolean) {
    this.state = 'over'
    this.emitHud()
    this.draw()
    cancelAnimationFrame(this.raf)
    this.cb.onGameOver({
      rounds: this.roundsCleared,
      tamales: this.tamales,
      scared: this.scared,
      victory,
      foods: { ...this.eaten },
    })
  }

  private emitHud() {
    const boss = this.enemies.find((e) => e.def.behavior === 'boss')
    this.cb.onHud({
      round: this.round,
      cleared: this.roundsCleared,
      timeLeft: Math.max(0, this.timeLeft),
      hp: Math.max(0, this.hp),
      maxHp: this.maxHp,
      tamales: this.tamales,
      scared: this.scared,
      buffs: { ...this.buffs },
      levels: { ...this.levels },
      boss: boss ? { hp: boss.hp, max: boss.maxHp } : null,
      paused: this.state === 'paused',
    })
  }

  private burst(x: number, y: number, colors: string[], n: number, speed: number) {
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
    this.texts.push({ x, y, text, life: 0.9, color })
  }

  private showBanner(text: string) {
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

  private draw() {
    const ctx = this.ctx
    const camX = Math.round(this.px - VIEW_W / 2)
    const camY = Math.round(this.py - VIEW_H / 2)
    const sx = (x: number) => x - camX
    const sy = (y: number) => y - camY
    const now = performance.now() / 1000

    this.world.draw(ctx, camX, camY, VIEW_W, VIEW_H)

    if (this.levels.chile > 0) {
      const r = this.chileRadius
      ctx.fillStyle = 'rgba(216, 56, 44, 0.16)'
      pixelCircle(ctx, sx(this.px), sy(this.py), r)
      ctx.fillStyle = 'rgba(244, 120, 40, 0.55)'
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + now
        ctx.fillRect(Math.round(sx(this.px) + Math.cos(a) * r), Math.round(sy(this.py) + Math.sin(a) * r), 2, 2)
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

    const drawables: { y: number; fn: () => void }[] = this.enemies.map((e) => ({
      y: e.y,
      fn: () => {
        const flyOffset = e.def.behavior === 'fly' ? -6 : 0
        const hopOffset = e.def.behavior === 'hop' && e.t % 0.9 >= 0.5 ? -3 : 0
        shadow(ctx, sx(e.x), sy(e.y) + e.sprite.h / 2, Math.ceil(e.sprite.w / 3))
        drawSprite(ctx, e.sprite, sx(e.x), sy(e.y) + flyOffset + hopOffset, {
          flip: !e.left,
          flash: e.flash > 0,
        })
        if (e.wet) wade(ctx, sx(e.x), sy(e.y) + e.sprite.h / 2, e.sprite.w, now)
        if (e.def.behavior === 'boss' || e.def.behavior === 'tank') {
          const w = e.sprite.w
          ctx.fillStyle = '#14110f'
          ctx.fillRect(sx(e.x) - w / 2, sy(e.y) - e.sprite.h / 2 - 4, w, 2)
          ctx.fillStyle = e.def.behavior === 'boss' ? '#f4c83a' : '#d8382c'
          ctx.fillRect(sx(e.x) - w / 2, sy(e.y) - e.sprite.h / 2 - 4, Math.max(0, (w * e.hp) / e.maxHp), 2)
        }
      },
    }))
    drawables.push({
      y: this.py,
      fn: () => {
        if (this.invuln > 0 && Math.floor(now * 30) % 2 === 0) return
        const bob = this.moving ? Math.round(Math.sin(now * 14)) : 0
        shadow(ctx, sx(this.px), sy(this.py) + 8, 5)
        drawSprite(ctx, this.sp.player, sx(this.px), sy(this.py) + bob, { flip: this.faceX < 0 })
        if (this.world.isWater(this.px, this.py)) wade(ctx, sx(this.px), sy(this.py) + 8, 14, now)
        if (this.levels.machete > 0 && this.slashes.length === 0) {
          const side = this.faceX < 0 ? -1 : 1
          drawHeld(ctx, this.sp.machete, sx(this.px) + side * 5, sy(this.py) + 2 + bob, side > 0 ? 1.15 : Math.PI - 1.15)
        }
      },
    })
    drawables.sort((a, b) => a.y - b.y).forEach((d) => d.fn())

    for (const s of this.slashes) {
      const alpha = s.life / 0.16
      ctx.fillStyle = `rgba(255,255,255,${alpha})`
      for (let a = -1; a <= 1; a += 0.12) {
        const ang = s.angle + a
        for (const k of [0.7, 0.85, 1]) {
          ctx.fillRect(
            Math.round(sx(this.px) + Math.cos(ang) * s.range * k),
            Math.round(sy(this.py) + Math.sin(ang) * s.range * k),
            k === 1 ? 2 : 1,
            k === 1 ? 2 : 1,
          )
        }
      }
      const swing = s.angle - 1 + 2 * (1 - s.life / 0.16)
      drawHeld(ctx, this.sp.machete, sx(this.px) + Math.cos(swing) * 3, sy(this.py) + 2 + Math.sin(swing) * 3, swing)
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

    if (this.hurt > 0) {
      ctx.fillStyle = `rgba(216, 56, 44, ${this.hurt})`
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

    if (this.joy) {
      const rect = this.canvas.getBoundingClientRect()
      const k = VIEW_W / rect.width
      const ox = (this.joy.ox - rect.left) * k
      const oy = (this.joy.oy - rect.top) * k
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
