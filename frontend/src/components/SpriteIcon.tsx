import { useEffect, useRef } from 'react'
import { sprites, type SpriteName } from '../game/sprites'

/** Muestra un sprite del juego escalado en pixel art dentro de la UI. */
export function SpriteIcon({ name, scale = 3, title }: { name: SpriteName; scale?: number; title?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const s = sprites()[name]
    const c = ref.current!
    c.width = s.w
    c.height = s.h
    const ctx = c.getContext('2d')!
    ctx.clearRect(0, 0, s.w, s.h)
    ctx.drawImage(s.img, 0, 0)
  }, [name])
  const s = sprites()[name]
  return (
    <canvas
      ref={ref}
      className="pixel"
      title={title}
      style={{ width: s.w * scale, height: s.h * scale }}
      aria-label={title}
    />
  )
}
