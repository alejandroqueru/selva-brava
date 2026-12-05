import { useEffect, useRef } from 'react'
import { sprites, type SpriteName } from '../game/sprites'

export function SpriteIcon({
  name,
  scale = 3,
  title,
  fit,
}: {
  name: SpriteName
  scale?: number
  title?: string
  /** Ancho máximo en px: baja la escala (de a media) si el sprite es muy ancho. */
  fit?: number
}) {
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
  if (fit) scale = Math.max(1, Math.min(scale, Math.floor((fit / s.w) * 2) / 2))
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
