import { Rng } from './rng'

export const WORLD_W = 960
export const WORLD_H = 720
/** Grosor del borde de selva tupida que no se puede cruzar. */
export const BORDER = 28

/**
 * Pre-renderiza el potrero/claro de selva a partir de la semilla:
 * zacate con manchas, flores, piedras, un trillo de tierra, matas, palmas y
 * un borde de selva tupida.
 */
export function renderWorld(seed: string | number | bigint): HTMLCanvasElement {
  const rng = new Rng(seed)
  const c = document.createElement('canvas')
  c.width = WORLD_W
  c.height = WORLD_H
  const ctx = c.getContext('2d')!

  // Zacate base en bloques de 8 px con variaciones.
  const greens = ['#3f8f3a', '#438f3c', '#3b8636', '#47973f']
  for (let y = 0; y < WORLD_H; y += 8) {
    for (let x = 0; x < WORLD_W; x += 8) {
      ctx.fillStyle = rng.pick(greens)
      ctx.fillRect(x, y, 8, 8)
    }
  }
  // Briznas.
  for (let i = 0; i < 2600; i++) {
    const x = rng.int(0, WORLD_W)
    const y = rng.int(0, WORLD_H)
    ctx.fillStyle = rng.next() < 0.5 ? '#5aab4c' : '#2f7530'
    ctx.fillRect(x, y, 1, 2)
  }

  // Trillo de tierra serpenteante.
  let px = rng.range(200, WORLD_W - 200)
  for (let y = 0; y < WORLD_H; y += 2) {
    px += rng.range(-1.6, 1.6)
    ctx.fillStyle = '#9c7a4c'
    ctx.fillRect(Math.round(px) - 10, y, 20, 2)
    ctx.fillStyle = '#b08d5a'
    ctx.fillRect(Math.round(px) - 6, y, 12, 2)
  }
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = '#7d5f38'
    ctx.fillRect(rng.int(0, WORLD_W), rng.int(0, WORLD_H), 1, 1)
  }

  // Flores (veraneras, guarias, amarillas) y piedras.
  const flowers = ['#e8418f', '#f4c83a', '#ffffff', '#b04ce0', '#f07a2a']
  for (let i = 0; i < 420; i++) {
    const x = rng.int(BORDER, WORLD_W - BORDER)
    const y = rng.int(BORDER, WORLD_H - BORDER)
    ctx.fillStyle = rng.pick(flowers)
    ctx.fillRect(x, y, 2, 2)
    ctx.fillStyle = '#f9e27a'
    ctx.fillRect(x, y, 1, 1)
  }
  for (let i = 0; i < 70; i++) {
    const x = rng.int(BORDER, WORLD_W - BORDER)
    const y = rng.int(BORDER, WORLD_H - BORDER)
    ctx.fillStyle = '#7b7f86'
    ctx.fillRect(x, y, 5, 3)
    ctx.fillStyle = '#a3a8ae'
    ctx.fillRect(x + 1, y, 3, 1)
  }

  // Matas y helechos.
  for (let i = 0; i < 90; i++) bush(ctx, rng.int(BORDER, WORLD_W - BORDER), rng.int(BORDER, WORLD_H - BORDER), rng)

  // Palmas y árboles dispersos (decorativos).
  for (let i = 0; i < 26; i++) {
    const x = rng.int(60, WORLD_W - 60)
    const y = rng.int(60, WORLD_H - 60)
    if (rng.next() < 0.5) palm(ctx, x, y, rng)
    else tree(ctx, x, y, rng)
  }

  // Borde de selva tupida.
  for (let x = -10; x < WORLD_W + 10; x += 14) {
    tree(ctx, x + rng.int(-4, 4), rng.int(0, 14), rng)
    tree(ctx, x + rng.int(-4, 4), WORLD_H - rng.int(0, 14), rng)
  }
  for (let y = -10; y < WORLD_H + 10; y += 14) {
    tree(ctx, rng.int(0, 14), y + rng.int(-4, 4), rng)
    tree(ctx, WORLD_W - rng.int(0, 14), y + rng.int(-4, 4), rng)
  }
  return c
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
