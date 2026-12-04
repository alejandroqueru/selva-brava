import { useCallback, useEffect, useRef, useState } from 'react'
import './App.css'
import { CONTRACT_ID, EXPLORER, MIN_LEDGERS_PER_ROUND, SECONDS_PER_LEDGER, countedTamales } from './config'
import { Game, type GameSummary, type Hud as HudState } from './game/engine'
import type { UpgradeDef, UpgradeId } from './game/data'
import { randomSeed } from './game/rng'
import {
  claim,
  enter,
  getConfig,
  getExpedition,
  getLatestLedger,
  getLeaderboard,
  getPlayer,
  getPool,
  type BraveEntry,
  type ClaimResult,
  type Expedition,
  type PlayerStats,
} from './stellar'
import { connectWallet, disconnectWallet, networkWarning, restoreWallet } from './wallet'
import { Lobby } from './components/Lobby'
import { Hud } from './components/Hud'
import { UpgradeModal } from './components/UpgradeModal'
import { GameOver } from './components/GameOver'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`

type Mode = { paid: boolean; seed: string }

export default function App() {
  // cadena
  const [address, setAddress] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [entryStroops, setEntryStroops] = useState(10_000_000)
  const [pool, setPool] = useState<number | null>(null)
  const [board, setBoard] = useState<BraveEntry[]>([])
  const [player, setPlayer] = useState<PlayerStats | null>(null)
  const [expedition, setExpedition] = useState<Expedition | null>(null)
  const [ledger, setLedger] = useState({ seq: 0, at: Date.now() })
  const [now, setNow] = useState(Date.now())
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // juego
  const [mode, setMode] = useState<Mode | null>(null)
  const [gameKey, setGameKey] = useState(0)
  const [hud, setHud] = useState<HudState | null>(null)
  const [upgrade, setUpgrade] = useState<{
    round: number
    choices: UpgradeDef[]
    levels: Record<UpgradeId, number>
  } | null>(null)
  const [summary, setSummary] = useState<GameSummary | null>(null)
  const [claimed, setClaimed] = useState<{ result: ClaimResult; hash: string } | null>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLElement>(null)
  const [expanded, setExpanded] = useState(false)
  const gameRef = useRef<Game | null>(null)

  // -------------------------------------------------------- datos on-chain

  const refreshPublic = useCallback(async () => {
    const [c, p, b] = await Promise.all([getConfig(), getPool(), getLeaderboard()])
    setEntryStroops(c.entry_fee)
    setPool(p)
    setBoard(b ?? [])
  }, [])

  const refreshPlayer = useCallback(async (a: string) => {
    const [e, s] = await Promise.all([getExpedition(a), getPlayer(a)])
    setExpedition(e)
    setPlayer(s)
  }, [])

  useEffect(() => {
    refreshPublic().catch(() => {})
    restoreWallet().then((a) => {
      if (a) onConnected(a)
    })
    const poll = () =>
      getLatestLedger()
        .then((seq) => setLedger({ seq, at: Date.now() }))
        .catch(() => {})
    poll()
    const a = setInterval(poll, 5000)
    const b = setInterval(() => setNow(Date.now()), 1000)
    return () => {
      clearInterval(a)
      clearInterval(b)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const ttlSeconds =
    expedition && ledger.seq
      ? Math.max(0, (expedition.expires_at - ledger.seq) * SECONDS_PER_LEDGER - Math.floor((now - ledger.at) / 1000))
      : null

  // ---------------------------------------------------------------- wallet

  async function onConnected(a: string) {
    setAddress(a)
    setWarning(await networkWarning())
    refreshPlayer(a).catch((e) => setError(e.message))
  }

  async function connect() {
    try {
      setError(null)
      await onConnected(await connectWallet())
    } catch (e) {
      const msg = (e as Error)?.message
      if (msg) setError(msg)
    }
  }

  async function disconnect() {
    await disconnectWallet()
    setAddress(null)
    setPlayer(null)
    setExpedition(null)
  }

  // ----------------------------------------------------------------- juego

  function launch(m: Mode) {
    setError(null)
    setHud(null)
    setUpgrade(null)
    setSummary(null)
    setClaimed(null)
    setMode(m)
    setGameKey((k) => k + 1)
  }

  useEffect(() => {
    if (!mode || !canvasRef.current) return
    const game = new Game(canvasRef.current, mode.seed, {
      onHud: setHud,
      onUpgrade: (choices, levels) => setUpgrade({ round: hudRef.current?.round ?? 0, choices, levels }),
      onGameOver: (s) => setSummary(s),
    })
    gameRef.current = game
    if (import.meta.env.DEV) (window as unknown as { __game: Game }).__game = game
    game.start()
    canvasRef.current.focus()
    return () => {
      game.destroy()
      gameRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameKey])

  const hudRef = useRef<HudState | null>(null)
  hudRef.current = hud

  // ------------------------------------------------------ pantalla grande

  async function toggleExpanded() {
    if (expanded) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {})
      setExpanded(false)
    } else {
      setExpanded(true)
      // Pantalla completa real donde se pueda; si no (p. ej. iPhone), queda a toda la ventana.
      await stageRef.current?.requestFullscreen?.().catch(() => {})
    }
    canvasRef.current?.focus()
  }

  useEffect(() => {
    const onChange = () => {
      if (!document.fullscreenElement) setExpanded(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'f' && mode) toggleExpanded()
    }
    document.addEventListener('fullscreenchange', onChange)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      window.removeEventListener('keydown', onKey)
    }
  })

  function pick(id: UpgradeId) {
    setUpgrade(null)
    gameRef.current?.chooseUpgrade(id)
  }

  async function onEnter() {
    if (!address) return
    setError(null)
    setBusy('Pagando la entrada…')
    try {
      const { value } = await enter(address, setBusy)
      setExpedition(value)
      refreshPublic().catch(() => {})
      launch({ paid: true, seed: value.seed })
    } catch (e) {
      setError((e as Error).message)
      refreshPlayer(address).catch(() => {})
    } finally {
      setBusy(null)
    }
  }

  async function doClaim(rounds: number, tamales: number) {
    if (!address) return
    setError(null)
    try {
      setBusy('Revisando tu expedición…')
      const exp = await getExpedition(address)
      if (!exp) throw new Error('🍂 Tu expedición expiró: la selva se quedó la entrada. ¡Intentalo de nuevo!')
      const need = exp.started_at + rounds * MIN_LEDGERS_PER_ROUND
      while ((await getLatestLedger()) < need) {
        setBusy('Esperando a que la red registre tu tiempo de juego…')
        await sleep(2500)
      }
      const res = await claim(address, rounds, tamales, setBusy)
      setClaimed({ result: res.value, hash: res.hash })
      setExpedition(null)
      await Promise.all([refreshPublic(), refreshPlayer(address)])
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  function onClaim() {
    if (!summary) return
    doClaim(summary.rounds, countedTamales(summary.tamales, summary.rounds))
  }

  function backToLobby() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    setExpanded(false)
    setMode(null)
    setSummary(null)
    setClaimed(null)
    setError(null)
    if (address) refreshPlayer(address).catch(() => {})
    refreshPublic().catch(() => {})
  }

  // ---------------------------------------------------------------- render

  return (
    <div className="app">
      <header className="top">
        <button className="brand" onClick={() => !mode && backToLobby()}>
          🌿 <span>SELVA BRAVA</span>
        </button>
        <div className="top__actions">
          {address ? (
            <button className="btn btn--small mono" onClick={disconnect} title="Desconectar">
              🟢 {short(address)}
            </button>
          ) : (
            <button className="btn btn--small btn--primary" onClick={connect}>
              Conectar wallet
            </button>
          )}
        </div>
      </header>
      {warning && <p className="error">⚠️ {warning}</p>}

      {!mode ? (
        <Lobby
          address={address}
          entryStroops={entryStroops}
          pool={pool}
          board={board}
          player={player}
          expedition={expedition}
          ttlSeconds={ttlSeconds}
          busy={busy}
          error={error}
          onConnect={connect}
          onEnter={onEnter}
          onResume={() => expedition && launch({ paid: true, seed: expedition.seed })}
          onCloseExpedition={() => doClaim(0, 0)}
          onPractice={() => launch({ paid: false, seed: randomSeed().toString() })}
        />
      ) : (
        <section ref={stageRef} className={`stage ${expanded ? 'stage--expanded' : ''}`}>
          {hud && (
            <Hud
              hud={hud}
              entryStroops={entryStroops}
              paid={mode.paid}
              ttlSeconds={mode.paid ? ttlSeconds : null}
              onPause={() => gameRef.current?.togglePause()}
            />
          )}
          <div className="screen">
            <canvas ref={canvasRef} className="pixel game-canvas" tabIndex={0} />
            {upgrade && (
              <UpgradeModal
                round={hud?.round ?? upgrade.round}
                choices={upgrade.choices}
                levels={upgrade.levels}
                onPick={pick}
              />
            )}
            {summary && (
              <GameOver
                summary={summary}
                paid={mode.paid}
                entryStroops={entryStroops}
                busy={busy}
                claimed={claimed}
                error={error}
                onClaim={onClaim}
                onLobby={backToLobby}
              />
            )}
          </div>
          <div className="stage__foot">
            <span className="dim">
              {mode.paid ? '💰 Expedición pagada' : '🎮 Práctica'} · semilla {mode.seed.slice(0, 8)}…
            </span>
            <div className="stage__actions">
              <button className="btn btn--small" onClick={toggleExpanded} title="Tecla F">
                {expanded ? '🗗 Achicar' : '⛶ Expandir'}
              </button>
              {!summary && (
                <button
                  className="btn btn--small"
                  onClick={() => {
                    if (confirm('¿Terminar la expedición ahora? Se cuentan las rondas ya superadas.'))
                      gameRef.current?.surrender()
                  }}
                >
                  🏳️ Terminar y cobrar
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      <footer className="foot dim">
        Contrato en Testnet:{' '}
        <a href={`${EXPLORER}/contract/${CONTRACT_ID}`} target="_blank" rel="noreferrer" className="mono">
          {short(CONTRACT_ID)}
        </a>{' '}
        · Hecho con Soroban para Pura Vida Bootcamp 🇨🇷
      </footer>
    </div>
  )
}
