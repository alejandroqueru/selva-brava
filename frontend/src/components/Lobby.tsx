import { useState } from 'react'
import { ANIMALS, FOODS, JAGUAR } from '../game/data'
import { EXPLORER, fmtXlm, multiplierBps, STROOPS, WALLET_TOPUP_XLM } from '../config'
import type { BraveEntry, Expedition, PlayerStats } from '../stellar'
import { SpriteIcon } from './SpriteIcon'

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`
const PAYOUT_ROUNDS = [3, 5, 8, 10, 15, 20, 25, 30]

interface Props {
  address: string | null
  entryStroops: number
  pool: number | null
  board: BraveEntry[]
  player: PlayerStats | null
  expedition: Expedition | null
  ttlSeconds: number | null
  busy: string | null
  error: string | null
  onConnect: () => void
  onPasskeyCreate: (name: string) => void
  onPasskeyLogin: () => void
  onEnter: () => void
  onResume: () => void
  onCloseExpedition: () => void
  onPractice: () => void
}

export function Lobby(p: Props) {
  const fee = p.entryStroops / STROOPS
  const [name, setName] = useState('')
  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

  return (
    <div className="lobby">
      <section className="hero card">
        <div className="hero__art">
          <SpriteIcon name="player" scale={5} />
          <SpriteIcon name="jaguar" scale={5} />
        </div>
        <h1>SELVA BRAVA</h1>
        <p className="tagline">
          Sobreviví a la fauna brava de Costa Rica ronda tras ronda. Pagás la entrada, aguantás todo lo
          que podás y cobrás más entre más rondas superés. 🇨🇷
        </p>

        <div className="hero__stats">
          <div>
            <small>Entrada</small>
            <strong>{fmtXlm(fee)} XLM</strong>
          </div>
          <div>
            <small>Pozo de premios</small>
            <strong className="gold">{p.pool === null ? '…' : `${fmtXlm(p.pool / STROOPS)} XLM`}</strong>
          </div>
          <div>
            <small>Máximo (30 rondas + 10 tamales)</small>
            <strong>{fmtXlm((fee * multiplierBps(30, 10)) / 10_000)} XLM</strong>
          </div>
        </div>

        {p.error && <p className="error">{p.error}</p>}

        <div className="hero__actions">
          {p.busy ? (
            <div className="busy">
              <span className="spinner" /> {p.busy}
            </div>
          ) : !p.address ? (
            <div className="signup">
              <form
                className="signup__form"
                onSubmit={(e) => {
                  e.preventDefault()
                  p.onPasskeyCreate(name.trim() || 'Jugador de Selva Brava')
                }}
              >
                <input
                  className="input"
                  placeholder="Tu nombre o apodo"
                  value={name}
                  maxLength={32}
                  onChange={(e) => setName(e.target.value)}
                />
                <button className="btn btn--primary btn--big" type="submit">
                  🔑 Crear wallet con passkey
                </button>
              </form>
              <small className="dim">
                Sin extensiones ni frases semilla: tu huella, Face ID o PIN controla una smart wallet en
                Stellar. Te cargamos {WALLET_TOPUP_XLM} XLM de Testnet para jugar.
              </small>
              <div className="signup__alt">
                <button className="btn btn--small" onClick={p.onPasskeyLogin}>
                  Ya tengo passkey: entrar
                </button>
                <button className="btn btn--small" onClick={p.onConnect}>
                  🔌 Usar Freighter u otra wallet
                </button>
              </div>
            </div>
          ) : p.expedition ? (
            <>
              <p className="ok">
                Tenés una expedición pagada. Plazo on-chain: <b>{p.ttlSeconds === null ? '…' : mm(p.ttlSeconds)}</b>
              </p>
              <button className="btn btn--primary btn--big" onClick={p.onResume}>
                🌿 Jugar mi expedición
              </button>
              <button className="btn btn--small" onClick={p.onCloseExpedition}>
                Cerrarla sin jugar (0 rondas)
              </button>
            </>
          ) : (
            <button className="btn btn--gold btn--big" onClick={p.onEnter}>
              💰 Pagar {fmtXlm(fee)} XLM y entrar a la selva
            </button>
          )}
          <button className="btn btn--ghost" onClick={p.onPractice}>
            🎮 Practicar gratis
          </button>
        </div>
        <small className="dim">
          Moverse: WASD / flechas, o arrastrá el dedo en el celular · Pausa: P o Esc. Las armas
          atacan solas.
        </small>
      </section>

      <div className="lobby__grid">
        <section className="card">
          <h2>💰 Recompensas</h2>
          <table className="payouts">
            <thead>
              <tr>
                <th>Rondas</th>
                <th>Multiplicador</th>
                <th>Cobrás</th>
              </tr>
            </thead>
            <tbody>
              {PAYOUT_ROUNDS.map((r) => (
                <tr key={r} className={r === 10 ? 'highlight' : ''}>
                  <td>{r}</td>
                  <td>x{(multiplierBps(r, 0) / 10_000).toFixed(2)}</td>
                  <td>{fmtXlm((fee * multiplierBps(r, 0)) / 10_000)} XLM</td>
                </tr>
              ))}
            </tbody>
          </table>
          <small className="dim">
            Menos de 3 rondas no paga. Desde la ronda 10 ganás más de lo que pagaste. Cada tamal suma
            +5 % (uno por ronda, máximo 10).
          </small>
        </section>

        <section className="card">
          <h2>🍽️ Comidas típicas</h2>
          <ul className="legend">
            {FOODS.map((f) => (
              <li key={f.id}>
                <span className="legend__icon">
                  <SpriteIcon name={f.id} scale={3} />
                </span>
                <div>
                  <b>{f.name}</b>
                  <small>{f.effect}</small>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card">
          <h2>🐾 Fauna brava</h2>
          <ul className="legend legend--animals">
            {[...ANIMALS, JAGUAR].map((a) => (
              <li key={a.id}>
                <span className="legend__icon">
                  <SpriteIcon name={a.id} scale={3} />
                </span>
                <div>
                  <b>{a.name}</b>
                  <small>{a.behavior === 'boss' ? 'Jefe cada 5 rondas' : `Desde la ronda ${a.from}`}</small>
                </div>
              </li>
            ))}
          </ul>
          <small className="dim">A los animales no se les hace daño: solo se espantan. 🌱</small>
        </section>

        <section className="card">
          <h2>🏆 Las personas más bravas</h2>
          {p.board.length === 0 ? (
            <p className="dim">Nadie ha cobrado todavía. ¡Estrená la tabla!</p>
          ) : (
            <ol className="board">
              {p.board.map((e, i) => (
                <li key={e.player} className={e.player === p.address ? 'me' : ''}>
                  <span>{['🥇', '🥈', '🥉'][i] ?? `#${i + 1}`}</span>
                  <a href={`${EXPLORER}/account/${e.player}`} target="_blank" rel="noreferrer" className="mono">
                    {short(e.player)}
                  </a>
                  <b>{e.rounds} rondas</b>
                  <span className="gold">{fmtXlm(e.reward / STROOPS)} XLM</span>
                </li>
              ))}
            </ol>
          )}
          {p.player && p.player.expeditions > 0 && (
            <div className="mine">
              <h3>Tu historial</h3>
              <span>Mejor: {p.player.best_rounds} rondas</span>
              <span>Expediciones: {p.player.expeditions}</span>
              <span>Pagado: {fmtXlm(p.player.total_paid / STROOPS)} XLM</span>
              <span>Ganado: {fmtXlm(p.player.total_won / STROOPS)} XLM</span>
              <span>Tamales: {p.player.total_tamales}</span>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
