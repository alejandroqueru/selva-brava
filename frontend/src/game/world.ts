import { Rng } from './rng'
import { sprites, type SpriteName } from './sprites'

export const CHUNK = 256
const ROAD_GAP = 1100
const MAX_CACHED = 48
const WATER = 0.7
const SHORE = 0.665
const LAKE_SALT = 0x51ab1e
const LAKE_SALT2 = 0x7e11a
const FOREST_SALT = 0xf0e57

type PropKind = 'bush' | 'tree' | 'palm' | 'banano' | 'cerca' | 'carreta' | 'casita' | 'vaca'
type Prop = { kind: PropKind; x: number; y: number; seed: number }

const GRASS = {
  potrero: { tiles: ['#6aaa48', '#70b04c', '#64a444', '#74b24e'], tufts: ['#9cc25a', '#4f8f38'] },
  campo: { tiles: ['#3f8f3a', '#438f3c', '#3b8636', '#47973f'], tufts: ['#5aab4c', '#2f7530'] },
  selva: { tiles: ['#2f7f33', '#33853a', '#2c7730', '#378a3a'], tufts: ['#4a9c44', '#1f5f26'] },
}

function mix(a: number, b: number, c: number): number {
  let h = (a ^ Math.imul(b, 0x27d4eb2d) ^ Math.imul(c, 0x165667b1)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return (h ^ (h >>> 15)) >>> 0
}

export class World {
  private seed: number
  private cache = new Map<string, HTMLCanvasElement>()
  private props = new Map<string, Prop[]>()

  constructor(seed: string | number | bigint) {
    const big = BigInt(seed)
    this.seed = Number((big ^ (big >> 32n)) & 0xffffffffn) >>> 0
  }

  draw(ctx: CanvasRenderingContext2D, camX: number, camY: number, w: number, h: number) {
    const c0 = Math.floor(camX / CHUNK)
    const c1 = Math.floor((camX + w) / CHUNK)
    const r0 = Math.floor(camY / CHUNK)
    const r1 = Math.floor((camY + h) / CHUNK)
    let built = false
    for (let cy = r0; cy <= r1; cy++) {
      for (let cx = c0; cx <= c1; cx++) {
        built ||= !this.cache.has(`${cx},${cy}`)
        ctx.drawImage(this.chunk(cx, cy), cx * CHUNK - camX, cy * CHUNK - camY)
      }
    }
    if (!built) this.prefetch(c0 - 1, c1 + 1, r0 - 1, r1 + 1)
    if (this.cache.size > MAX_CACHED) this.evict(c0, r0)
  }

  private prefetch(c0: number, c1: number, r0: number, r1: number) {
    for (let cy = r0; cy <= r1; cy++) {
      for (let cx = c0; cx <= c1; cx++) {
        if (!this.cache.has(`${cx},${cy}`)) {
          this.chunk(cx, cy)
          return
        }
      }
    }
  }

  isWater(x: number, y: number): boolean {
    return this.lake(x, y) > WATER && !this.nearRoad(x, y, 13)
  }

  findDry(x: number, y: number): [number, number] {
    for (let r = 0; r < 4000; r += 24) {
      for (let a = 0; a < 8; a++) {
        const px = x + Math.cos((a / 8) * Math.PI * 2) * r
        const py = y + Math.sin((a / 8) * Math.PI * 2) * r
        if (this.lake(px, py) < SHORE - 0.03) return [px, py]
      }
    }
    return [x, y]
  }

  private noise(x: number, y: number, scale: number, salt: number): number {
    const gx = x / scale
    const gy = y / scale
    const ix = Math.floor(gx)
    const iy = Math.floor(gy)
    const fx = gx - ix
    const fy = gy - iy
    const sx = fx * fx * (3 - 2 * fx)
    const sy = fy * fy * (3 - 2 * fy)
    const s = (this.seed ^ salt) >>> 0
    const a = mix(s, ix, iy) / 4294967296
    const b = mix(s, ix + 1, iy) / 4294967296
    const c = mix(s, ix, iy + 1) / 4294967296
    const d = mix(s, ix + 1, iy + 1) / 4294967296
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
  }

  private lake(x: number, y: number): number {
    return 0.75 * this.noise(x, y, 260, LAKE_SALT) + 0.25 * this.noise(x, y, 70, LAKE_SALT2)
  }

  private forest(x: number, y: number): number {
    return this.noise(x, y, 520, FOREST_SALT)
  }

  private roadX(y: number, k: number): number {
    const s = (this.seed % 1000) / 160
    return k * ROAD_GAP + 300 + 70 * Math.sin(y / 190 + k * 1.7 + s) + 28 * Math.sin(y / 61 + k * 3.1 + s * 2)
  }

  private nearRoad(x: number, y: number, margin: number): boolean {
    const k = Math.floor(x / ROAD_GAP)
    for (const kk of [k - 1, k, k + 1]) if (Math.abs(x - this.roadX(y, kk)) < margin) return true
    return false
  }

  private evict(cx: number, cy: number) {
    for (const key of this.cache.keys()) {
      const [x, y] = key.split(',').map(Number)
      if (Math.abs(x - cx) > 3 || Math.abs(y - cy) > 3) this.cache.delete(key)
    }
    for (const key of this.props.keys()) {
      const [x, y] = key.split(',').map(Number)
      if (Math.abs(x - cx) > 4 || Math.abs(y - cy) > 4) this.props.delete(key)
    }
  }

  private propsOf(cx: number, cy: number): Prop[] {
    const key = `${cx},${cy}`
    const hit = this.props.get(key)
    if (hit) return hit
    const rng = new Rng(mix(this.seed, cx * 2 + 1, cy * 2 + 1))
    const f = this.forest(cx * CHUNK + CHUNK / 2, cy * CHUNK + CHUNK / 2)
    const out: Prop[] = []
    const ok = (x: number, y: number, road: number) => !this.nearRoad(x, y, road) && this.lake(x, y) < SHORE - 0.02
    const place = (kind: PropKind, count: number, road: number) => {
      for (let i = 0; i < count; i++) {
        const x = cx * CHUNK + rng.int(0, CHUNK - 1)
        const y = cy * CHUNK + rng.int(0, CHUNK - 1)
        const seed = rng.int(1, 0x7fffffff)
        if (ok(x, y, road)) out.push({ kind, x, y, seed })
      }
    }
    place('bush', 4 + Math.floor(f * 9), 16)
    place('tree', Math.floor(f * f * 20), 24)
    place('palm', rng.next() < 0.7 ? 1 + Math.floor((1 - Math.abs(f - 0.5)) * 2) : 0, 26)
    if (f > 0.3 && f < 0.7) place('banano', rng.int(0, 3), 20)
    if (f < 0.45) {
      if (rng.next() < 0.55) place('cerca', 1, 20)
      place('vaca', rng.next() < 0.6 ? rng.int(1, 3) : 0, 20)
      if (rng.next() < 0.22) place('casita', 1, 34)
    }
    if (rng.next() < 0.4) {
      const y = cy * CHUNK + rng.int(10, CHUNK - 10)
      const k = Math.floor((cx * CHUNK + CHUNK / 2) / ROAD_GAP)
      for (const kk of [k - 1, k, k + 1]) {
        const side = rng.next() < 0.5 ? -1 : 1
        const x = Math.round(this.roadX(y, kk) + side * 30)
        if (x >= cx * CHUNK && x < (cx + 1) * CHUNK && this.lake(x, y) < SHORE - 0.02) {
          out.push({ kind: 'carreta', x, y, seed: rng.int(1, 0x7fffffff) })
        }
      }
    }
    this.props.set(key, out)
    return out
  }

  private chunk(cx: number, cy: number): HTMLCanvasElement {
    const key = `${cx},${cy}`
    const hit = this.cache.get(key)
    if (hit) return hit

    const ox = cx * CHUNK
    const oy = cy * CHUNK
    const c = document.createElement('canvas')
    c.width = CHUNK
    c.height = CHUNK
    const ctx = c.getContext('2d')!
    const rng = new Rng(mix(this.seed, cx * 2, cy * 2))

    for (let y = 0; y < CHUNK; y += 8) {
      for (let x = 0; x < CHUNK; x += 8) {
        const f = this.forest(ox + x + 4, oy + y + 4) + (rng.next() - 0.5) * 0.05
        const biome = f < 0.38 ? GRASS.potrero : f > 0.62 ? GRASS.selva : GRASS.campo
        ctx.fillStyle = rng.pick(biome.tiles)
        ctx.fillRect(x, y, 8, 8)
        for (let i = 0; i < 2; i++) {
          ctx.fillStyle = rng.pick(biome.tufts)
          ctx.fillRect(x + rng.int(0, 7), y + rng.int(0, 6), 1, 2)
        }
      }
    }

    for (let y = 0; y < CHUNK; y += 4) {
      for (let x = 0; x < CHUNK; x += 4) {
        const v = this.lake(ox + x + 2, oy + y + 2)
        if (v <= SHORE) continue
        if (v > WATER) {
          ctx.fillStyle = v > WATER + 0.05 ? '#2f74b8' : '#3f8fd0'
          ctx.fillRect(x, y, 4, 4)
          const r = rng.next()
          if (r < 0.06) {
            ctx.fillStyle = '#9fd3f2'
            ctx.fillRect(x, y + 1, 3, 1)
          } else if (r < 0.085 && v < WATER + 0.06) {
            ctx.fillStyle = '#3f9a3a'
            ctx.fillRect(x, y + 1, 4, 2)
            if (rng.next() < 0.4) {
              ctx.fillStyle = '#f29bb0'
              ctx.fillRect(x + 1, y + 1, 1, 1)
            }
          }
        } else {
          ctx.fillStyle = v > SHORE + 0.02 ? '#c2a86e' : '#9c8a52'
          ctx.fillRect(x, y, 4, 4)
          if (rng.next() < 0.2) {
            ctx.fillStyle = '#a58c56'
            ctx.fillRect(x + rng.int(0, 3), y + rng.int(0, 3), 1, 1)
          }
        }
      }
    }

    const k0 = Math.floor(ox / ROAD_GAP) - 1
    for (let k = k0; k <= k0 + 2; k++) {
      for (let y = 0; y < CHUNK; y += 2) {
        const rx = Math.round(this.roadX(oy + y, k)) - ox
        if (rx < -12 || rx > CHUNK + 12) continue
        const bridge = this.lake(ox + rx, oy + y) > WATER
        ctx.fillStyle = bridge ? '#5e3a1c' : '#9c7a4c'
        ctx.fillRect(rx - 10, y, 20, 2)
        ctx.fillStyle = bridge ? ((oy + y) % 6 < 2 ? '#6b4a26' : '#8a6234') : '#b08d5a'
        ctx.fillRect(rx - (bridge ? 9 : 6), y, bridge ? 18 : 12, 2)
        if (!bridge && rng.next() < 0.12) {
          ctx.fillStyle = '#7d5f38'
          ctx.fillRect(rx + rng.int(-8, 8), y, 1, 1)
        }
      }
    }

    const flowers = ['#e8418f', '#f4c83a', '#ffffff', '#b04ce0', '#f07a2a']
    for (let i = 0; i < 40; i++) {
      const x = rng.int(0, CHUNK - 2)
      const y = rng.int(0, CHUNK - 2)
      if (this.nearRoad(ox + x, oy + y, 11) || this.lake(ox + x, oy + y) > SHORE) continue
      ctx.fillStyle = rng.pick(flowers)
      ctx.fillRect(x, y, 2, 2)
      ctx.fillStyle = '#f9e27a'
      ctx.fillRect(x, y, 1, 1)
    }
    for (let i = 0; i < 7; i++) {
      const x = rng.int(0, CHUNK - 6)
      const y = rng.int(0, CHUNK - 4)
      if (this.nearRoad(ox + x, oy + y, 13)) continue
      ctx.fillStyle = '#7b7f86'
      ctx.fillRect(x, y, 5, 3)
      ctx.fillStyle = '#a3a8ae'
      ctx.fillRect(x + 1, y, 3, 1)
    }

    const props: Prop[] = []
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) props.push(...this.propsOf(cx + dx, cy + dy))
    }
    props.sort((a, b) => a.y - b.y || a.x - b.x)
    for (const p of props) {
      const prng = new Rng(p.seed)
      const x = p.x - ox
      const y = p.y - oy
      switch (p.kind) {
        case 'bush':
          bush(ctx, x, y, prng)
          break
        case 'tree':
          tree(ctx, x, y, prng)
          break
        case 'palm':
          palm(ctx, x, y, prng)
          break
        case 'banano':
          banano(ctx, x, y, prng)
          break
        case 'cerca':
          cerca(ctx, x, y, prng)
          break
        default:
          stamp(ctx, p.kind, x, y, prng.next() < 0.5)
      }
    }

    this.cache.set(key, c)
    return c
  }
}

function stamp(ctx: CanvasRenderingContext2D, name: SpriteName, x: number, y: number, flip: boolean) {
  const s = sprites()[name]
  ctx.fillStyle = 'rgba(0,0,0,0.22)'
  ctx.fillRect(Math.round(x - s.w / 2) + 2, Math.round(y) - 1, s.w - 4, 2)
  ctx.save()
  ctx.translate(Math.round(x), Math.round(y))
  if (flip) ctx.scale(-1, 1)
  ctx.drawImage(s.img, -Math.round(s.w / 2), -s.h)
  ctx.restore()
}

function blob(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.fillStyle = color
  for (let y = -r; y <= r; y++) {
    const w = Math.round(Math.sqrt(r * r - y * y))
    ctx.fillRect(Math.round(cx - w), Math.round(cy + y), w * 2, 1)
  }
}

function bush(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  blob(ctx, x, y, rng.int(4, 7), '#2b6e2c')
  blob(ctx, x - 2, y - 2, rng.int(2, 4), '#3f9a3a')
  if (rng.next() < 0.25) {
    ctx.fillStyle = '#d8382c'
    ctx.fillRect(x + 2, y - 1, 2, 2)
  }
}

function tree(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  ctx.fillStyle = '#4d2d14'
  ctx.fillRect(x - 2, y, 4, 12)
  const r = rng.int(10, 15)
  blob(ctx, x, y - 2, r, '#1d5626')
  blob(ctx, x - 3, y - 5, r - 4, '#26702d')
  blob(ctx, x - 5, y - 7, Math.max(2, r - 9), '#3a8f3a')
}

function palm(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  const lean = rng.next() < 0.5 ? -1 : 1
  for (let i = 0; i < 22; i++) {
    ctx.fillStyle = i % 3 === 0 ? '#6b4a26' : '#8a6234'
    ctx.fillRect(x + Math.round((i * i * lean) / 60), y - i, 3, 1)
  }
  const tx = x + Math.round((22 * 22 * lean) / 60) + 1
  const ty = y - 22
  for (let a = 0; a < 8; a++) {
    const ang = (a / 8) * Math.PI * 2 + 0.2
    for (let i = 0; i < 14; i++) {
      const fx = Math.round(tx + Math.cos(ang) * i)
      const fy = Math.round(ty + Math.sin(ang) * i * 0.55 + (i * i) / 16)
      ctx.fillStyle = '#1f6b2a'
      ctx.fillRect(fx, fy + 1, 3, 1)
      ctx.fillStyle = i % 2 ? '#4fbf4a' : '#3a9a3c'
      ctx.fillRect(fx, fy, 3, 1)
    }
  }
  ctx.fillStyle = '#6b4a26'
  ctx.fillRect(tx - 2, ty, 2, 2)
  ctx.fillRect(tx + 1, ty + 1, 2, 2)
}

function banano(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  const h = rng.int(12, 16)
  ctx.fillStyle = '#5b7f2a'
  ctx.fillRect(x - 1, y - h, 3, h)
  ctx.fillStyle = '#7da23a'
  ctx.fillRect(x, y - h, 1, h)
  const leaves = [-2.6, -2.1, -1.2, -0.6, 0.1]
  for (const base of leaves) {
    const ang = base + rng.range(-0.15, 0.15)
    for (let i = 0; i < 12; i++) {
      const lx = Math.round(x + Math.cos(ang) * i)
      const ly = Math.round(y - h + Math.sin(ang) * i * 0.7 + (i * i) / 22)
      ctx.fillStyle = '#2f8a34'
      ctx.fillRect(lx, ly, 2, 3)
      ctx.fillStyle = '#5cc451'
      ctx.fillRect(lx, ly, 2, 1)
    }
  }
  ctx.fillStyle = '#c9c23a'
  ctx.fillRect(x + 2, y - h + 4, 3, 4)
  ctx.fillStyle = '#7a2d5a'
  ctx.fillRect(x + 3, y - h + 8, 2, 3)
}

function cerca(ctx: CanvasRenderingContext2D, x: number, y: number, rng: Rng) {
  const posts = rng.int(5, 10)
  const gap = 9
  const x0 = x - Math.round((posts * gap) / 2)
  ctx.fillStyle = '#a3a8ae'
  ctx.fillRect(x0, y - 6, (posts - 1) * gap + 2, 1)
  ctx.fillRect(x0, y - 3, (posts - 1) * gap + 2, 1)
  for (let i = 0; i < posts; i++) {
    const px = x0 + i * gap
    ctx.fillStyle = 'rgba(0,0,0,0.2)'
    ctx.fillRect(px + 1, y, 3, 1)
    ctx.fillStyle = '#6b4a26'
    ctx.fillRect(px, y - 9, 2, 9)
    ctx.fillStyle = rng.next() < 0.3 ? '#4fbf4a' : '#8a6234'
    ctx.fillRect(px, y - 10, 2, 1)
  }
}
