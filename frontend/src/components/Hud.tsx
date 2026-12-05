import type { Hud as HudState } from '../game/engine'
import { fmtXlm, rewardXlm, countedTamales } from '../config'
import { SpriteIcon } from './SpriteIcon'

interface Props {
  hud: HudState
  entryStroops: number
  paid: boolean
  ttlSeconds: number | null
  onPause: () => void
}

export function Hud({ hud, entryStroops, paid, ttlSeconds, onPause }: Props) {
  const cleared = hud.cleared
  const reward = rewardXlm(entryStroops, cleared, hud.tamales)
  const hpPct = (hud.hp / hud.maxHp) * 100
  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

  return (
    <div className="hud">
      <div className="hud__row">
        <div className="hud__box">
          <small>RONDA</small>
          <strong>
            {hud.round}
            <span className="dim">/30</span>
          </strong>
        </div>
        <div className="hud__box">
          <small>TIEMPO</small>
          <strong className={hud.timeLeft < 5 ? 'blink' : ''}>{Math.ceil(hud.timeLeft)}s</strong>
        </div>
        <div className="hud__box hud__hp">
          <small>VIDA</small>
          <div className="bar">
            <div className="bar__fill" style={{ width: `${hpPct}%` }} />
          </div>
          <span className="tiny">
            {Math.ceil(hud.hp)}/{hud.maxHp}
          </span>
        </div>
        <div className="hud__box" title="Cada tamal suma +5 % (uno por ronda superada, máx. 10)">
          <small>TAMALES</small>
          <strong>
            <SpriteIcon name="tamal" scale={2} /> {hud.tamales}
            <span className="dim tiny"> ({countedTamales(hud.tamales, cleared)} cuentan)</span>
          </strong>
        </div>
        <div className="hud__box">
          <small>{paid ? 'PREMIO' : 'PREMIO (práctica)'}</small>
          <strong className="gold">{fmtXlm(reward)} XLM</strong>
        </div>
        {paid && ttlSeconds !== null && (
          <div className={`hud__box ${ttlSeconds < 300 ? 'warn' : ''}`} title="TTL de tu expedición en storage temporal: cobrá antes de que llegue a cero">
            <small>PLAZO ON-CHAIN</small>
            <strong>{mm(ttlSeconds)}</strong>
          </div>
        )}
        <button className="btn btn--small" onClick={onPause}>
          {hud.paused ? '▶' : '⏸'}
        </button>
      </div>

      <div className="hud__row hud__row--small">
        {hud.buffs.chifrijo > 0 && (
          <span className="buff">
            <SpriteIcon name="chifrijo" scale={2} /> Daño x2 {Math.ceil(hud.buffs.chifrijo)}s
          </span>
        )}
        {hud.buffs.pipa > 0 && (
          <span className="buff">
            <SpriteIcon name="pipa" scale={2} /> Veloz {Math.ceil(hud.buffs.pipa)}s
          </span>
        )}
        {hud.buffs.cafe > 0 && (
          <span className="buff">
            <SpriteIcon name="cafe" scale={2} /> Ataque x2 {Math.ceil(hud.buffs.cafe)}s
          </span>
        )}
        <span className="dim">🐾 {hud.scared} espantados</span>
        {hud.boss && (
          <span className="boss" title={hud.boss.name}>
            <SpriteIcon name={hud.boss.id} scale={2} fit={32} />
            <span className="dim">{hud.boss.name}</span>
            <span className="bar bar--boss">
              <span className="bar__fill" style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} />
            </span>
          </span>
        )}
      </div>
    </div>
  )
}
