import { useEffect, useRef } from 'react'
import { ANIMALS, FOODS, JAGUAR } from '../game/data'
import { Rng, randomSeed } from '../game/rng'
import { drawSprite, sprites, type Sprite, type SpriteName } from '../game/sprites'
import { World } from '../game/world'

interface Critter {
  sprite: Sprite
  id: SpriteName
  x: number
  y: number
  tx: number
  ty: number
  speed: number
  wait: number
  left: boolean
  fly: boolean
  phase: number
}

interface Snack {
  sprite: Sprite
  x: number
  y: number
  phase: number
}

const PAN_SPEED = 9
const CAST = [...ANIMALS, JAGUAR]

export function LobbyBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')!
    const seed = randomSeed()
    const rng = new Rng(seed)
    const world = new World(seed)
    const sp = sprites()
    let W = 0
    let H = 0
    let camX = 0
    let camY = 0
    let critters: Critter[] = []
    let snacks: Snack[] = []

    const dry = (x: number, y: number) => !world.isWater(x, y)

    const spawnCritter = (minX: number, maxX: number): Critter => {
      const def = rng.weighted(CAST, (a) => (a.id === 'jaguar' ? 0.6 : a.weight))
      const fly = def.behavior === 'fly' || def.behavior === 'swarm'
      let x = rng.range(minX, maxX)
      let y = rng.range(camY + 16, camY + H - 8)
      for (let i = 0; i < 10 && !fly && !dry(x, y); i++) {
        x = rng.range(minX, maxX)
        y = rng.range(camY + 16, camY + H - 8)
      }
      return {
        sprite: sp[def.id],
        id: def.id,
        x,
        y,
        tx: x,
        ty: y,
        speed: def.speed * rng.range(0.35, 0.6),
        wait: rng.range(0, 2),
        left: rng.next() < 0.5,
        fly,
        phase: rng.range(0, Math.PI * 2),
      }
    }

    const spawnSnack = (minX: number, maxX: number): Snack => {
      const food = rng.weighted(FOODS, (f) => f.weight)
      return {
        sprite: sp[food.id],
        x: rng.range(minX, maxX),
        y: rng.range(camY + 12, camY + H - 12),
        phase: rng.range(0, Math.PI * 2),
      }
    }

    const resize = () => {
      const scale = window.innerWidth < 700 ? 2 : 3
      W = Math.ceil(window.innerWidth / scale)
      H = Math.ceil(window.innerHeight / scale)
      canvas.width = W
      canvas.height = H
      ctx.imageSmoothingEnabled = false
      const target = Math.round((W * H) / 3200)
      while (critters.length < target) critters.push(spawnCritter(camX - 20, camX + W + 20))
      critters = critters.slice(0, Math.max(target, 6))
      while (snacks.length < Math.round(target / 4)) snacks.push(spawnSnack(camX, camX + W))
    }

    const step = (c: Critter, dt: number) => {
      if (c.wait > 0) {
        c.wait -= dt
        return
      }
      const dx = c.tx - c.x
      const dy = c.ty - c.y
      const d = Math.hypot(dx, dy)
      if (d < 2) {
        c.wait = rng.range(0.6, 3)
        for (let i = 0; i < 6; i++) {
          const nx = c.x + rng.range(-70, 70)
          const ny = Math.min(camY + H - 6, Math.max(camY + 14, c.y + rng.range(-45, 45)))
          if (c.fly || c.id === 'cocodrilo' || dry(nx, ny)) {
            c.tx = nx
            c.ty = ny
            break
          }
        }
        return
      }
      const v = Math.min(d, c.speed * dt)
      c.x += (dx / d) * v
      c.y += (dy / d) * v
      if (Math.abs(dx) > 1) c.left = dx < 0
    }

    const shadow = (x: number, y: number, w: number) => {
      ctx.fillStyle = 'rgba(0,0,0,0.25)'
      ctx.fillRect(Math.round(x - w), Math.round(y - 1), w * 2, 2)
    }

    const draw = (t: number) => {
      const cx = Math.round(camX)
      const cy = Math.round(camY)
      world.draw(ctx, cx, cy, W, H)
      for (const s of snacks) {
        const bob = Math.round(Math.sin(t * 3 + s.phase) * 1.5)
        drawSprite(ctx, s.sprite, s.x - cx, s.y - cy + bob)
      }
      const px = camX + W * 0.32
      const py = camY + H * 0.62
      const list = [...critters.map((c) => ({ y: c.y, c })), { y: py, c: null as Critter | null }]
      list.sort((a, b) => a.y - b.y)
      for (const { c } of list) {
        if (!c) {
          const bob = Math.round(Math.sin(t * 12))
          shadow(px - cx, py - cy + 8, 5)
          drawSprite(ctx, sp.player, px - cx, py - cy + bob)
          continue
        }
        const lift = c.fly ? -6 + Math.round(Math.sin(t * 6 + c.phase) * 2) : 0
        shadow(c.x - cx, c.y - cy + c.sprite.h / 2, Math.ceil(c.sprite.w / 3))
        drawSprite(ctx, c.sprite, c.x - cx, c.y - cy + lift, { flip: !c.left })
      }
    }

    resize()
    window.addEventListener('resize', resize)

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let raf = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const t = now / 1000
      camX += PAN_SPEED * dt
      camY = Math.sin(t * 0.05) * 40
      for (let i = 0; i < critters.length; i++) {
        const c = critters[i]
        step(c, dt)
        if (c.x < camX - 40 || c.y < camY - 40 || c.y > camY + H + 40) critters[i] = spawnCritter(camX + W + 10, camX + W + 60)
      }
      for (let i = 0; i < snacks.length; i++) {
        if (snacks[i].x < camX - 20) snacks[i] = spawnSnack(camX + W + 10, camX + W + 120)
      }
      draw(t)
      raf = requestAnimationFrame(loop)
    }
    if (still) draw(0)
    else raf = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
    }
  }, [])

  return (
    <div className="backdrop" aria-hidden="true">
      <canvas ref={ref} className="pixel backdrop__canvas" />
      <div className="backdrop__shade" />
    </div>
  )
}
