import { useEffect, useRef, useState, type RefObject } from 'react'

function requestFullscreen() {
  const root = document.documentElement
  if (document.fullscreenElement || !root.requestFullscreen) return
  root.requestFullscreen().catch(() => {})
}

function exitFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
}

/**
 * La partida arranca a pantalla completa y sin bordes. El navegador solo deja
 * entrar a pantalla completa justo después de un clic o una tecla: si al
 * arrancar no se puede (por ejemplo, después de firmar una transacción), la
 * partida igual ocupa toda la ventana y la pantalla completa real se pide con
 * la primera tecla o toque. `F` o el botón alternan; `Esc` la quita.
 *
 * `session` es null fuera de partida; cada valor nuevo vuelve a expandir.
 */
export function useFullscreen(session: number | string | null, focusRef: RefObject<HTMLElement | null>) {
  const [expanded, setExpanded] = useState(true)
  const expandedRef = useRef(expanded)
  expandedRef.current = expanded

  function toggle() {
    if (expandedRef.current) {
      exitFullscreen()
      setExpanded(false)
    } else {
      setExpanded(true)
      requestFullscreen()
    }
    focusRef.current?.focus()
  }

  useEffect(() => {
    if (session === null) return
    setExpanded(true)
    requestFullscreen()

    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      const k = e.key.toLowerCase()
      if (k === 'f' && !e.repeat) toggle()
      else if (k !== 'escape' && expandedRef.current) requestFullscreen()
    }
    const onPointer = () => {
      if (expandedRef.current) requestFullscreen()
    }
    const onChange = () => {
      if (!document.fullscreenElement) setExpanded(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer, true)
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer, true)
      document.removeEventListener('fullscreenchange', onChange)
      exitFullscreen()
    }
  }, [session])

  return { expanded, toggle, exitFullscreen }
}
