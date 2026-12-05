import { useCallback, useEffect, useRef, useState } from 'react'
import './App.css'
import {
  CONTRACT_ID,
  EXPLORER,
  MIN_LEDGERS_PER_ROUND,
  SECONDS_PER_LEDGER,
  STROOPS,
  countedTamales,
  fmtXlm,
} from './config'
import { Game, type GameSummary, type Hud as HudState } from './game/engine'
import type { UpgradeDef, UpgradeId } from './game/data'
import { randomSeed } from './game/rng'
import {
  claim,
  createPasskeyWallet,
  enter,
  fundPasskeyWallet,
  getConfig,
  getExpedition,
  getLatestLedger,
  getLeaderboard,
  getPlayer,
  getPool,
  getStats,
  getXlmBalance,
  loginWithPasskey,
  type BraveEntry,
  type ClaimResult,
  type GlobalStats,
  type Expedition,
  type PlayerStats,
} from './stellar'
import { connectWallet, disconnectWallet, networkWarning, restoreWallet } from './wallet'
import { forgetPasskey, passkeySession } from './passkey'
import { Lobby } from './components/Lobby'
import { LobbyBackdrop } from './components/LobbyBackdrop'
import { ConnectModal } from './components/ConnectModal'
import { SpriteIcon } from './components/SpriteIcon'
import { Hud } from './components/Hud'
import { UpgradeModal } from './components/UpgradeModal'
import { GameOver } from './components/GameOver'
import { Coop } from './coop/Coop'
import { MusicToggle } from './components/MusicToggle'
import { music } from './music'

const urlRoom = new URLSearchParams(location.search).get('sala')
if (urlRoom) history.replaceState(null, '', location.pathname)

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`

type Mode = { paid: boolean; seed: string }

export default function App() {
  const [address, setAddress] = useState<string | null>(null)
  const [isPasskey, setIsPasskey] = useState(false)
  const [balance, setBalance] = useState<number | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [entryStroops, setEntryStroops] = useState(10_000_000)
  const [pool, setPool] = useState<number | null>(null)
  const [board, setBoard] = useState<BraveEntry[]>([])
  const [stats, setStats] = useState<GlobalStats | null>(null)
  const [showConnect, setShowConnect] = useState(true)
  const [player, setPlayer] = useState<PlayerStats | null>(null)
  const [expedition, setExpedition] = useState<Expedition | null>(null)
  const [ledger, setLedger] = useState({ seq: 0, at: Date.now() })
  const [now, setNow] = useState(Date.now())
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [mode, setMode] = useState<Mode | null>(null)
  const [coop, setCoop] = useState(!!urlRoom)
  const [coopPlaying, setCoopPlaying] = useState(false)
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

  const refreshPublic = useCallback(async () => {
    const [c, p, b, g] = await Promise.all([getConfig(), getPool(), getLeaderboard(), getStats().catch(() => null)])
    setEntryStroops(c.entry_fee)
    setPool(p)
    setBoard(b ?? [])
    setStats(g)
  }, [])

  const refreshPlayer = useCallback(async (a: string) => {
    const [e, s, b] = await Promise.all([getExpedition(a), getPlayer(a), getXlmBalance(a).catch(() => null)])
    setExpedition(e)
    setPlayer(s)
    setBalance(b)
  }, [])

  useEffect(() => {
    refreshPublic().catch(() => {})
    const session = passkeySession()
    if (session) onConnected(session.contractId, true)
    else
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
  }, [])

  const ttlSeconds =
    expedition && ledger.seq
      ? Math.max(0, (expedition.expires_at - ledger.seq) * SECONDS_PER_LEDGER - Math.floor((now - ledger.at) / 1000))
      : null

  async function onConnected(a: string, passkey = false) {
    setAddress(a)
    setIsPasskey(passkey)
    setWarning(passkey ? null : await networkWarning())
    refreshPlayer(a).catch((e) => setError(e.message))
  }

  async function withBusy(label: string, fn: () => Promise<void>) {
    setError(null)
    setBusy(label)
    try {
      await fn()
    } catch (e) {
      const msg = (e as Error)?.message
      if (msg) setError(msg)
    } finally {
      setBusy(null)
    }
  }

  const registerPasskey = (name: string) =>
    withBusy('Preparando tu wallet…', async () => {
      const session = await createPasskeyWallet(name, setBusy)
      await onConnected(session.contractId, true)
    })

  const loginPasskey = () =>
    withBusy('🔑 Elegí tu passkey…', async () => {
      const session = await loginWithPasskey()
      await onConnected(session.contractId, true)
    })

  const topUp = () =>
    withBusy('Cargando XLM…', async () => {
      if (!address) return
      await fundPasskeyWallet(address, setBusy)
      await refreshPlayer(address)
    })

  async function connect() {
    try {
      setError(null)
      setShowConnect(false)
      await onConnected(await connectWallet())
    } catch (e) {
      const msg = (e as Error)?.message
      if (msg) setError(msg)
    }
  }

  async function disconnect() {
    if (isPasskey) forgetPasskey()
    else await disconnectWallet()
    setAddress(null)
    setIsPasskey(false)
    setBalance(null)
    setShowConnect(true)
    setPlayer(null)
    setExpedition(null)
  }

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
  }, [gameKey])

  useEffect(() => music.setTrack(mode || coopPlaying ? 'game' : 'menu'), [mode, coopPlaying])

  const hudRef = useRef<HudState | null>(null)
  hudRef.current = hud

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

  return (
    <>
    {!mode && !coopPlaying && <LobbyBackdrop />}
    {!mode && !coopPlaying && !address && showConnect && (
      <ConnectModal
        busy={busy}
        error={error}
        onCreate={registerPasskey}
        onLogin={loginPasskey}
        onExtension={connect}
        onClose={() => {
          setShowConnect(false)
          setError(null)
        }}
      />
    )}
    <div className={`app ${mode || coopPlaying ? '' : coop ? 'app--coop' : 'app--home'}`}>
      <header className="topbar">
        <button
          className="chip chip--brand"
          onClick={() => {
            if (mode || coopPlaying) return
            setCoop(false)
            backToLobby()
          }}
        >
          🌿 <span>SELVA BRAVA</span>
        </button>
        <div className="topbar__right">
          <MusicToggle />
          {address ? (
            <div className="pill">
              <span className="pill__avatar">
                <SpriteIcon name="player" scale={2} />
              </span>
              <a className="pill__name mono" href={`${EXPLORER}/${address.startsWith('C') ? 'contract' : 'account'}/${address}`} target="_blank" rel="noreferrer">
                {isPasskey ? '🔑' : '🟢'} {short(address)}
              </a>
              {balance !== null && (
                <span className="pill__stat" title="Saldo en Testnet">
                  <SpriteIcon name="tamal" scale={1} /> {fmtXlm(balance / STROOPS)} XLM
                </span>
              )}
              {player && (
                <span className="pill__stat" title="Tu mejor ronda">
                  🏆 {player.best_rounds}
                </span>
              )}
              {isPasskey && !mode && (
                <button className="chip chip--green" onClick={topUp} disabled={!!busy} title="Cargar XLM de Testnet">
                  ➕ XLM
                </button>
              )}
              <button className="chip chip--dark" onClick={disconnect}>
                Salir
              </button>
            </div>
          ) : (
            <button className="chip chip--gold" onClick={() => setShowConnect(true)}>
              🔌 Conectar wallet
            </button>
          )}
        </div>
      </header>
      {warning && <p className="error">⚠️ {warning}</p>}

      {!mode && coop ? (
        <Coop
          address={address}
          initialCode={urlRoom}
          onExit={() => {
            setCoop(false)
            setCoopPlaying(false)
          }}
          onConnect={() => setShowConnect(true)}
          onPlaying={setCoopPlaying}
          onWallet={() => {
            if (address) refreshPlayer(address).catch(() => {})
            refreshPublic().catch(() => {})
          }}
        />
      ) : !mode ? (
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
          stats={stats}
          onConnect={() => setShowConnect(true)}
          onEnter={onEnter}
          onResume={() => expedition && launch({ paid: true, seed: expedition.seed })}
          onCloseExpedition={() => doClaim(0, 0)}
          onPractice={() => launch({ paid: false, seed: randomSeed().toString() })}
          onCoop={() => setCoop(true)}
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
    </>
  )
}
