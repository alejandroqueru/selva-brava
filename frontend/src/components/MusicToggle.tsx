import { useSyncExternalStore } from 'react'
import { music } from '../music'

export function MusicToggle() {
  const on = useSyncExternalStore(music.subscribe, music.isEnabled)
  return (
    <button
      className={`chip chip--music ${on ? '' : 'chip--off'}`}
      onClick={() => music.toggle()}
      title={on ? 'Apagar la música (tecla M)' : 'Encender la música (tecla M)'}
      aria-pressed={on}
    >
      {on ? '🔊' : '🔇'} <span>Música</span>
    </button>
  )
}
