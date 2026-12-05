import { useEffect, useRef, useState } from 'react'
import { Game, type GameSummary, type Hud as HudState } from '../game/engine'
import type { UpgradeDef, UpgradeId } from '../game/data'
import { FOODS } from '../game/data'
import { coopFinish, getLatestLedger, getPot, potSettle } from '../stellar'
import { MIN_LEDGERS_PER_ROUND, STROOPS, coopMultiplierBps, fmtXlm } from '../config'
import { UpgradeModal } from '../components/UpgradeModal'
import { SpriteIcon } from '../components/SpriteIcon'
import { DIFFICULTY_NAMES, TEAM_NAMES, type Difficulty, type Member, type Payout, type RoomNet } from './net'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

interface Props {
  net: RoomNet
  selfId: string
  hostId: string
  isHost: boolean
  members: Record<string, Member>
  order: string[]
  seed: string
  difficulty: Difficulty
  ranked: boolean
  address: string | null
  onBack: () => void
  onLeave: () => void
  onRegistered: () => void
  /** Fondo compartido de la partida (null = gratis). `stake` en stroops. */
  pot: { host: string; stake: number } | null
  onWallet?: () => void
}

export function CoopGame(p: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const gameRef = useRef<Game | null>(null)
  const [hud, setHud] = useState<HudState | null>(null)
  const [upgrade, setUpgrade] = useState<{ choices: UpgradeDef[]; levels: Record<UpgradeId, number> } | null>(null)
  const [summary, setSummary] = useState<GameSummary | null>(null)
  const [hostGone, setHostGone] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [payout, setPayout] = useState<Payout | null>(null)

  useEffect(() => {
    const game = new Game(
      canvasRef.current!,
      p.seed,
      {
        onHud: setHud,
        onUpgrade: (choices, levels) => setUpgrade({ choices, levels }),
        onGameOver: (s) => {
          setUpgrade(null)
          setSummary(s)
        },
        onRoundStart: () => setUpgrade(null),
        onNet: (msg, to) => p.net.send(msg, to),
      },
      {
        role: p.isHost ? 'host' : 'client',
        me: p.selfId,
        members: p.order.map((id) => ({ id, name: p.members[id]?.name ?? 'Jugador' })),
        difficulty: p.difficulty,
      },
    )
    gameRef.current = game
    if (import.meta.env.DEV) (window as unknown as { __coop: Game }).__coop = game
    const offGame = p.net.onGame((msg, from) => {
      if (!p.isHost && from !== p.hostId) return
      game.receive(msg, from)
    })
    const offLeave = p.net.onLeave((userId) => {
      if (!p.isHost && userId === p.hostId) {
        setHostGone(true)
        setUpgrade(null)
        game.destroy()
      } else game.removeMember(userId)
    })
    const offPayout = p.net.onPayout((x) => {
      setPayout(x)
      p.onWallet?.()
      p.onRegistered()
    })
    game.start()
    canvasRef.current?.focus()
    return () => {
      offGame()
      offLeave()
      offPayout()
      game.destroy()
      gameRef.current = null
    }
  }, [])

  async function toggleExpanded() {
    if (expanded) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
      setExpanded(false)
    } else {
      setExpanded(true)
      await stageRef.current?.requestFullscreen?.().catch(() => {})
    }
    canvasRef.current?.focus()
  }

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setExpanded(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'f' && !(e.target instanceof HTMLInputElement)) toggleExpanded()
    }
    document.addEventListener('fullscreenchange', onChange)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      window.removeEventListener('keydown', onKey)
    }
  })

  function exitFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }

  async function register() {
    if (!summary || !p.address) return
    setError(null)
    try {
      setBusy('Registrando al equipo…')
      const { value } = await coopFinish(p.address, summary.rounds, summary.scared, setBusy)
      setResult(value > 0 ? `🏆 ¡Entraron en el puesto #${value}!` : 'Quedó registrado, pero no alcanzó para el top 10.')
      p.onRegistered()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  async function settle(rounds: number, scared: number) {
    if (!p.pot || !p.address) return
    setError(null)
    try {
      setBusy('Revisando el fondo…')
      const pot = await getPot(p.pot.host)
      if (!pot) throw new Error('El fondo ya no existe: alguien del equipo ya lo repartió o expiró.')
      const need = pot.started_at + rounds * MIN_LEDGERS_PER_ROUND
      while ((await getLatestLedger()) < need) {
        setBusy('Esperando a que la red registre el tiempo de juego…')
        await sleep(2500)
      }
      const { value } = await potSettle(p.address, p.pot.host, rounds, scared, setBusy)
      const mine: Payout = {
        by: p.members[p.selfId]?.name ?? 'Alguien',
        rounds: value.rounds,
        each: value.each,
        rank: value.rank,
        capped: value.capped,
      }
      setPayout(mine)
      p.net.sendPayout(mine)
      p.onWallet?.()
      p.onRegistered()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const size = p.order.length
  const previewEach = (rounds: number) =>
    p.pot ? (p.pot.stake * coopMultiplierBps(rounds, size, p.difficulty)) / 10_000 / STROOPS : 0
  const stakeXlm = p.pot ? p.pot.stake / STROOPS : 0

  function PotBox({ rounds, scared }: { rounds: number; scared: number }) {
    if (!p.pot) return null
    const each = previewEach(rounds)
    return (
      <div className="pot-box">
        {payout ? (
          <p className="ok">
            💰 {payout.by} repartió el fondo: cada uno cobró <b>{fmtXlm(payout.each / STROOPS)} XLM</b>
            {payout.capped ? ' (tope: la mitad del pozo)' : ''}
            {payout.rank > 0 ? ` · 🏆 puesto #${payout.rank}` : ''}
          </p>
        ) : (
          <>
            <p>
              Pusieron {fmtXlm(stakeXlm)} XLM cada uno.{' '}
              {each > 0 ? (
                <>
                  Con {rounds} rondas, cada uno cobra <b>{fmtXlm(each)} XLM</b> ({each >= stakeXlm ? 'ganancia' : 'recuperan una parte'}).
                </>
              ) : (
                <>Con menos de 3 rondas no se cobra nada: la plata queda en el pozo.</>
              )}
            </p>
            {busy ? (
              <div className="busy">
                <span className="spinner" /> {busy}
              </div>
            ) : p.address ? (
              <button className="btn btn--gold btn--big" onClick={() => settle(rounds, scared)}>
                💰 {each > 0 ? 'Repartir el fondo' : 'Cerrar el fondo'}
              </button>
            ) : null}
            <small className="dim">Cualquiera del equipo puede repartirlo y todos cobran lo mismo.</small>
          </>
        )}
      </div>
    )
  }
  const hpPct = hud ? (hud.hp / hud.maxHp) * 100 : 100

  return (
    <section ref={stageRef} className={`stage ${expanded ? 'stage--expanded' : ''}`}>
      {hud && (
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
              <small>TU VIDA</small>
              <div className="bar">
                <div className="bar__fill" style={{ width: `${hpPct}%` }} />
              </div>
            </div>
            <div className="hud__box">
              <small>ESPANTADOS</small>
              <strong>{hud.scared}</strong>
            </div>
            {hud.boss && (
              <div className="hud__box">
                <small>JAGUAR</small>
                <span className="bar bar--boss">
                  <span className="bar__fill" style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} />
                </span>
              </div>
            )}
          </div>
          <div className="team">
            {hud.team?.map((t) => (
              <div key={t.id} className={`team__mate ${t.me ? 'team__mate--me' : ''}`} style={{ borderColor: t.color }}>
                <span className="team__dot" style={{ background: t.color }} />
                <span className="team__name">{t.me ? `${t.name} (vos)` : t.name}</span>
                {t.out ? (
                  <span className="team__state">FUERA</span>
                ) : t.down > 0 ? (
                  <span className="team__state blink">CAÍDO {t.down}s</span>
                ) : (
                  <span className="bar team__bar">
                    <span className="bar__fill" style={{ width: `${(t.hp / t.maxHp) * 100}%` }} />
                  </span>
                )}
                {hud.waiting && <span className="team__pick">{t.picked ? '✓' : '…'}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="screen">
        <canvas ref={canvasRef} className="pixel game-canvas" tabIndex={0} />
        {upgrade && !summary && (
          <UpgradeModal
            round={hud?.round ?? 0}
            choices={upgrade.choices}
            levels={upgrade.levels}
            onPick={(id) => {
              setUpgrade(null)
              gameRef.current?.chooseUpgrade(id)
            }}
          />
        )}
        {hostGone && !summary && (
          <div className="overlay">
            <div className="panel">
              <h2>🌧️ El anfitrión se desconectó</h2>
              <p className="dim">La partida se terminó porque el anfitrión salió de la sala.</p>
              <PotBox rounds={Math.max(0, (hud?.round ?? 1) - 1)} scared={hud?.scared ?? 0} />
              {error && <p className="error">{error}</p>}
              <button
                className="btn btn--primary"
                onClick={() => {
                  exitFullscreen()
                  p.onLeave()
                }}
              >
                Volver al cooperativo
              </button>
            </div>
          </div>
        )}
        {summary && (
          <div className="overlay">
            <div className="panel">
              <h2>{summary.victory ? '🏆 ¡El equipo sobrevivió las 30 rondas!' : '🌿 Se acabó la expedición en equipo'}</h2>
              <p className="dim">
                {TEAM_NAMES[size] ?? `${size} jugadores`} · {DIFFICULTY_NAMES[p.difficulty]}
              </p>
              <div className="summary">
                <div>
                  <small>Rondas superadas</small>
                  <strong>{summary.rounds}</strong>
                </div>
                <div>
                  <small>Espantados en equipo</small>
                  <strong>{summary.scared}</strong>
                </div>
              </div>
              <ul className="coop-results">
                {summary.team?.map((t) => (
                  <li key={t.id}>
                    <span className="team__dot" style={{ background: t.color }} />
                    <b>{t.name}</b>
                    <span className="dim">{t.scared} espantados</span>
                    <span className="coop-results__foods">
                      {FOODS.filter((f) => t.foods[f.id] > 0).map((f) => (
                        <span key={f.id}>
                          <SpriteIcon name={f.id} scale={1} />×{t.foods[f.id]}
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
              {p.pot ? (
                <PotBox rounds={summary.rounds} scared={summary.scared} />
              ) : p.isHost ? (
                p.ranked && summary.rounds > 0 ? (
                  result ? (
                    <p className="ok">{result}</p>
                  ) : busy ? (
                    <div className="busy">
                      <span className="spinner" /> {busy}
                    </div>
                  ) : (
                    <button className="btn btn--gold btn--big" onClick={register}>
                      🏆 Registrar en la clasificación
                    </button>
                  )
                ) : (
                  <p className="dim">
                    {p.ranked ? 'Sin rondas superadas no hay nada que registrar.' : 'Esta partida no se abrió on-chain, así que no entra en la clasificación.'}
                  </p>
                )
              ) : (
                <p className="dim">El anfitrión puede registrar al equipo en la clasificación on-chain.</p>
              )}
              {error && <p className="error">{error}</p>}
              <div className="stage__actions">
                <button
                  className="btn btn--primary"
                  disabled={!!busy}
                  onClick={() => {
                    exitFullscreen()
                    p.onBack()
                  }}
                >
                  ↩ Volver a la sala
                </button>
                <button
                  className="btn"
                  disabled={!!busy}
                  onClick={() => {
                    exitFullscreen()
                    p.onLeave()
                  }}
                >
                  Salir
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
      <div className="stage__foot">
        <span className="dim">
          🤝 Sala {p.net.code} · {TEAM_NAMES[size] ?? size} · {DIFFICULTY_NAMES[p.difficulty]}
          {p.pot ? ` · 💰 ${fmtXlm(stakeXlm)} XLM c/u` : p.ranked ? ' · clasificada' : ''}
        </span>
        <div className="stage__actions">
          <button className="btn btn--small" onClick={toggleExpanded} title="Tecla F">
            {expanded ? '🗗 Achicar' : '⛶ Expandir'}
          </button>
          {!summary && !hostGone && (
            <button
              className="btn btn--small"
              onClick={() => {
                if (p.isHost) {
                  if (confirm('¿Terminar la partida para todo el equipo?')) gameRef.current?.surrender()
                } else if (confirm('¿Salir de la partida? Tu equipo sigue sin vos.')) {
                  exitFullscreen()
                  p.onLeave()
                }
              }}
            >
              {p.isHost ? '🏳️ Terminar partida' : '🚪 Salir'}
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
