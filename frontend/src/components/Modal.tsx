import { useEffect, type ReactNode } from 'react'

interface Props {
  title: ReactNode
  icon?: ReactNode
  tone?: 'gold' | 'green' | 'red' | 'blue'
  wide?: boolean
  onClose?: () => void
  children: ReactNode
}

export function Modal({ title, icon, tone = 'gold', wide, onClose, children }: Props) {
  useEffect(() => {
    if (!onClose) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="modal" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal__box modal__box--${tone} ${wide ? 'modal__box--wide' : ''}`}>
        <header className="modal__head">
          {icon && <span className="modal__icon">{icon}</span>}
          <h2>{title}</h2>
          {onClose && (
            <button className="modal__close" onClick={onClose} aria-label="Cerrar">
              ✕
            </button>
          )}
        </header>
        <div className="modal__body">{children}</div>
      </div>
    </div>
  )
}
