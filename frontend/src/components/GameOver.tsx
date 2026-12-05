import type { GameSummary } from '../game/engine'
import { FOODS } from '../game/data'
import { EXPLORER, countedTamales, fmtXlm, multiplierBps, rewardXlm, STROOPS } from '../config'
import type { ClaimResult } from '../stellar'
import { SpriteIcon } from './SpriteIcon'

interface Props {
  summary: GameSummary
  paid: boolean
  entryStroops: number
  busy: string | null
  claimed: { result: ClaimResult; hash: string } | null
  error: string | null
  onClaim: () => void
  onLobby: () => void
}

export function GameOver({ summary, paid, entryStroops, busy, claimed, error, onClaim, onLobby }: Props) {
  const tamales = countedTamales(summary.tamales, summary.rounds)
  const mult = multiplierBps(summary.rounds, tamales) / 10_000
  const reward = rewardXlm(entryStroops, summary.rounds, summary.tamales)

  return (
    <div className="overlay">
      <div className="panel">
        <h2>{summary.victory ? '🏆 ¡Sobreviviste las 30 rondas!' : '🌿 Se acabó la expedición'}</h2>
        <div className="summary">
          <div>
            <small>Rondas superadas</small>
            <strong>{summary.rounds}</strong>
          </div>
          <div>
            <small>Animales espantados</small>
            <strong>{summary.scared}</strong>
          </div>
          <div>
            <small>Tamales que cuentan</small>
            <strong>
              {tamales} <span className="dim tiny">(+{tamales * 5} %)</span>
            </strong>
          </div>
          <div>
            <small>Multiplicador</small>
            <strong>x{mult.toFixed(2)}</strong>
          </div>
        </div>

        <div className="eaten">
          {FOODS.map((f) => (
            <span key={f.id} title={f.name}>
              <SpriteIcon name={f.id} scale={2} /> {summary.foods[f.id]}
            </span>
          ))}
        </div>

        {!paid ? (
          <>
            <p>
              Partida de práctica. Con entrada pagada hubieras cobrado{' '}
              <b className="gold">{fmtXlm(reward)} XLM</b>.
            </p>
            <button className="btn btn--primary" onClick={onLobby}>
              Volver al campamento
            </button>
          </>
        ) : claimed ? (
          <>
            <p className="ok">
              {claimed.result.reward > 0
                ? `💰 ¡Cobraste ${fmtXlm(claimed.result.reward / STROOPS)} XLM!`
                : 'Expedición cerrada. Esta vez no hubo premio (mínimo 3 rondas).'}
              {claimed.result.capped && ' (pago limitado al 50 % del pozo)'}
            </p>
            <a href={`${EXPLORER}/tx/${claimed.hash}`} target="_blank" rel="noreferrer">
              Ver transacción ↗
            </a>
            <button className="btn btn--primary" onClick={onLobby}>
              Volver al campamento
            </button>
          </>
        ) : (
          <>
            <p>
              Premio: <b className="gold">{fmtXlm(reward)} XLM</b>
              {summary.rounds < 3 && <span className="dim"> · necesitás 3 rondas para cobrar algo</span>}
            </p>
            {error && <p className="error">{error}</p>}
            <button className="btn btn--gold" onClick={onClaim} disabled={!!busy}>
              {busy ?? (reward > 0 ? `💰 Cobrar ${fmtXlm(reward)} XLM` : 'Cerrar expedición')}
            </button>
            <small className="dim">
              El contrato valida que tus rondas sean posibles en el tiempo transcurrido y te paga
              desde el pozo. Tenés hasta que venza el plazo on-chain (~30 min desde que pagaste).
            </small>
          </>
        )}
      </div>
    </div>
  )
}
