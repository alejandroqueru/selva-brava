import { useState } from 'react'
import { WALLET_TOPUP_XLM } from '../config'
import { Modal } from './Modal'
import { SpriteIcon } from './SpriteIcon'

interface Props {
  busy: string | null
  error: string | null
  onCreate: (name: string) => void
  onLogin: () => void
  onExtension: () => void
  onClose: () => void
}

export function ConnectModal(p: Props) {
  const [name, setName] = useState('')

  return (
    <Modal
      title="Entrá a la selva"
      icon={<SpriteIcon name="player" scale={2} />}
      tone="green"
      onClose={p.busy ? undefined : p.onClose}
    >
      <div className="connect">
        <div className="connect__art">
          <SpriteIcon name="machete" scale={3} />
          <SpriteIcon name="player" scale={4} />
          <SpriteIcon name="cacique" scale={3} />
        </div>

        {p.busy ? (
          <div className="busy">
            <span className="spinner" /> {p.busy}
          </div>
        ) : (
          <>
            <form
              className="connect__form"
              onSubmit={(e) => {
                e.preventDefault()
                p.onCreate(name.trim() || 'Jugador de Selva Brava')
              }}
            >
              <input
                className="input"
                placeholder="Tu nombre o apodo"
                value={name}
                maxLength={32}
                autoFocus
                onChange={(e) => setName(e.target.value)}
              />
              <button className="tile-btn tile-btn--red" type="submit">
                <span className="tile-btn__icon">🔑</span>
                <span>
                  <b>Crear wallet con passkey</b>
                  <small>Huella, Face ID o PIN · {WALLET_TOPUP_XLM} XLM de Testnet</small>
                </span>
              </button>
            </form>

            <div className="connect__alt">
              <button className="tile-btn tile-btn--blue" onClick={p.onLogin}>
                <span className="tile-btn__icon">🗝️</span>
                <span>
                  <b>Ya tengo passkey</b>
                  <small>Entrar con mi smart wallet</small>
                </span>
              </button>
              <button className="tile-btn tile-btn--dark" onClick={p.onExtension}>
                <span className="tile-btn__icon">🔌</span>
                <span>
                  <b>Otra wallet</b>
                  <small>Freighter, xBull, Lobstr…</small>
                </span>
              </button>
            </div>

            {p.error && <p className="error">{p.error}</p>}

            <button className="link-btn" onClick={p.onClose}>
              Solo quiero practicar gratis →
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}
