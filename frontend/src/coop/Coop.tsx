import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import './coop.css'
import { EXPLORER, STROOPS, coopBreakEven, coopMultiplierBps, fmtXlm } from '../config'
import { randomSeed } from '../game/rng'
import { TEAM_COLORS } from '../game/sprites'
import {
  coopStart,
  getConfig,
  getCoopBoard,
  getCoopStats,
  getPot,
  potCancel,
  potJoin,
  potLeave,
  potOpen,
  type CoopEntry,
  type CoopPot,
  type CoopStats,
} from '../stellar'
import { SpriteIcon } from '../components/SpriteIcon'
import { CoopGame } from './CoopGame'
import {
  DIFFICULTY_NAMES,
  LobbyNet,
  MAX_PLAYERS,
  RoomNet,
  STAKE_STEPS,
  TEAM_NAMES,
  cleanCode,
  randomCode,
  type Difficulty,
  type Invite,
  type LobbyPeer,
  type Member,
  type RoomInfo,
  type RoomSettings,
} from './net'

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`
const explorerLink = (a: string) => `${EXPLORER}/${a.startsWith('C') ? 'contract' : 'account'}/${a}`
const JOIN_TIMEOUT = 15_000
const MATCH_WAIT = 20
const INVITE_TTL = 5 * 60_000

interface Props {
  address: string | null
  initialCode: string | null
  onExit: () => void
  onConnect: () => void
  onPlaying: (playing: boolean) => void
  /** Se movió plata de la wallet: refrescar el saldo. */
  onWallet?: () => void
}

interface Playing {
  seed: string
  order: string[]
  difficulty: Difficulty
  hostId: string
  members: Record<string, Member>
  pot: { host: string; stake: number } | null
}

function Pills<T extends string | number>({
  value,
  options,
  onChange,
  disabled,
}: {
  value: T
  options: { value: T; label: ReactNode }[]
  onChange: (v: T) => void
  disabled?: boolean
}) {
  return (
    <div className="pills">
      {options.map((o) => (
        <button
          key={String(o.value)}
          className={`pills__item ${o.value === value ? 'pills__item--on' : ''}`}
          onClick={() => onChange(o.value)}
          disabled={disabled}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Coop(p: Props) {
  const [name, setName] = useState(
    () => localStorage.getItem('selva:name') || `Explorador ${Math.floor(Math.random() * 900 + 100)}`,
  )
  const lobbyRef = useRef<LobbyNet | null>(null)
  const [peers, setPeers] = useState<LobbyPeer[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [invited, setInvited] = useState<Record<string, true>>({})

  const [room, setRoom] = useState<RoomNet | null>(null)
  const [, setTick] = useState(0)
  const [selfId, setSelfId] = useState('')
  const [joining, setJoining] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [filters, setFilters] = useState({ team: 0, diff: -1 })
  const [codeBoxes, setCodeBoxes] = useState(['', '', '', ''])
  const boxRefs = useRef<(HTMLInputElement | null)[]>([])
  const [playing, setPlaying] = useState<Playing | null>(null)
  const [ranked, setRanked] = useState(false)
  const [matchAt, setMatchAt] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())

  const starting = useRef(false)
  const joinedInitial = useRef(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [rankTeam, setRankTeam] = useState(2)
  const [rankDiff, setRankDiff] = useState<Difficulty>(0)
  const [board, setBoard] = useState<CoopEntry[] | null>(null)
  const [coopStats, setCoopStats] = useState<CoopStats | null>(null)

  const [entryFee, setEntryFee] = useState(STROOPS)
  const [pot, setPot] = useState<CoopPot | null>(null)
  /** Fondo al que puse plata y que todavía no arranca (para poder recuperarla). */
  const [paidPot, setPaidPot] = useState<string | null>(null)
  const launchedPot = useRef(0)

  useEffect(() => {
    localStorage.setItem('selva:name', name)
  }, [name])

  useEffect(() => {
    if (playing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') p.onExit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [playing])

  useEffect(() => {
    const lobby = new LobbyNet({ name, address: p.address, room: null, searching: false })
    lobbyRef.current = lobby
    const refresh = () => setPeers(lobby.peers())
    const off = lobby.onChange(refresh)
    const offInvite = lobby.onInvite((inv) =>
      setInvites((list) => [inv, ...list.filter((i) => i.code !== inv.code)].slice(0, 8)),
    )
    const timer = setInterval(() => {
      refresh()
      setNow(Date.now())
    }, 1000)
    if (p.initialCode && !joinedInitial.current) {
      joinedInitial.current = true
      joinCode(p.initialCode)
    }
    return () => {
      off()
      offInvite()
      clearInterval(timer)
      lobby.leave()
      lobbyRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      room?.leave()
    }
  }, [room])

  useEffect(() => {
    setBoard(null)
    getCoopBoard(rankTeam, rankDiff)
      .then(setBoard)
      .catch(() => setBoard([]))
  }, [rankTeam, rankDiff])

  useEffect(() => {
    getCoopStats()
      .then(setCoopStats)
      .catch(() => {})
    getConfig()
      .then((c) => setEntryFee(c.entry_fee))
      .catch(() => {})
  }, [])

  const members = room ? room.members() : {}
  const settings = room?.settings() ?? null
  const hostId = room?.hostId() ?? null
  const isHost = !!room && !!selfId && hostId === selfId
  const order = settings ? settings.order.filter((id) => members[id]) : []
  const extra = Object.keys(members).filter((id) => !order.includes(id))
  const seats = [...order, ...extra]
  const count = Object.keys(members).length
  const potHost = hostId ? (members[hostId]?.address ?? null) : null
  const stakeStroops = (settings?.stake ?? 0) * entryFee

  const myRoomInfo: RoomInfo | null =
    room && isHost && settings
      ? {
          code: room.code,
          host: name,
          players: count,
          max: settings.max,
          difficulty: settings.difficulty,
          open: settings.open && settings.phase === 'lobby' && count < settings.max,
          stake: settings.stake,
        }
      : null

  useEffect(() => {
    lobbyRef.current?.update({ name, address: p.address, room: myRoomInfo, searching })
  }, [name, p.address, JSON.stringify(myRoomInfo), searching])

  useEffect(() => {
    if (!room) return
    const off = room.onChange(() => setTick((t) => t + 1))
    const offKick = room.onKicked((reason) => {
      leaveRoom()
      setError(reason)
    })
    const offFull = room.onFull(() => {
      leaveRoom()
      setError('Esa sala ya está llena.')
    })
    room.ready().then(setSelfId)
    return () => {
      off()
      offKick()
      offFull()
    }
  }, [room])

  useEffect(() => {
    if (!joining || !room) return
    if (hostId) {
      setJoining(null)
      return
    }
    const t = setTimeout(() => {
      leaveRoom()
      setError(`No encontramos la sala ${joining}. Revisá el código o pedile al anfitrión que la abra.`)
    }, JOIN_TIMEOUT)
    return () => clearTimeout(t)
  }, [joining, room, hostId])

  useEffect(() => {
    if (!room || !isHost || !settings) return
    const ids = Object.keys(members)
    const kept = [selfId, ...settings.order.filter((id) => id !== selfId && ids.includes(id))]
    for (const id of ids) {
      if (kept.includes(id)) continue
      if (settings.phase !== 'lobby') room.kick(id, 'Esa partida ya empezó.')
      else if (kept.length >= settings.max) room.kick(id, 'Esa sala ya está llena.')
      else kept.push(id)
    }
    if (kept.join() !== settings.order.join()) room.setSettings({ ...settings, order: kept })
  })

  useEffect(() => {
    if (!room || !settings || !selfId || playing) return
    if (settings.phase !== 'playing' || !settings.order.includes(selfId) || !hostId) return
    setSearching(false)
    setMatchAt(null)
    setPlaying({
      seed: settings.seed,
      order: settings.order,
      difficulty: settings.difficulty,
      hostId,
      members,
      pot: settings.stake > 0 && potHost ? { host: potHost, stake: stakeStroops } : null,
    })
    setPaidPot(null)
    p.onPlaying(true)
  })

  // Mientras se juntan los aportes, todos miran el fondo on-chain.
  useEffect(() => {
    if (settings?.phase !== 'funding' || !potHost) {
      setPot(null)
      return
    }
    let alive = true
    const poll = () =>
      getPot(potHost)
        .then((x) => alive && setPot(x))
        .catch(() => {})
    poll()
    const t = setInterval(poll, 3000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [settings?.phase, potHost])

  // Con el último aporte el contrato arranca la partida: el anfitrión la lanza.
  useEffect(() => {
    if (!room || !isHost || !settings || settings.phase !== 'funding' || !pot) return
    if (pot.players.length < pot.size || launchedPot.current === pot.opened_at) return
    launchedPot.current = pot.opened_at
    room.setSettings({ ...settings, phase: 'playing', seed: randomSeed().toString() })
  }, [pot])

  useEffect(() => {
    if (!room || !isHost || !settings?.match || settings.phase !== 'lobby' || busy) {
      if (matchAt !== null) setMatchAt(null)
      return
    }
    if (count < 2) {
      if (matchAt !== null) setMatchAt(null)
      return
    }
    if (count >= settings.max) {
      startGame()
      return
    }
    if (matchAt === null) setMatchAt(Date.now() + MATCH_WAIT * 1000)
    else if (now >= matchAt) startGame()
  })

  function memberSelf(host: boolean): Member {
    return { name: name.trim() || 'Jugador', address: p.address, host }
  }

  function openRoom(opts: { difficulty: Difficulty; open: boolean; max: number; match: boolean; stake?: number }) {
    leaveRoom(true)
    setError(null)
    setNotice(null)
    const code = randomCode()
    const r = new RoomNet(code, memberSelf(true))
    const cfg: RoomSettings = { stake: 0, ...opts, phase: 'lobby', seed: '', order: [] }
    r.ready().then((id) => r.setSettings({ ...cfg, order: [id] }))
    setRoom(r)
    setRanked(false)
  }

  function joinCode(raw: string, fromSearch = false) {
    const code = cleanCode(raw)
    if (code.length !== 4) {
      setError('El código tiene 4 letras o números.')
      return
    }
    if (room?.code === code) return
    leaveRoom(fromSearch)
    setError(null)
    setNotice(null)
    setRoom(new RoomNet(code, memberSelf(false)))
    setJoining(code)
    setInvites((list) => list.filter((i) => i.code !== code))
  }

  function leaveRoom(keepSearching = false) {
    setRoom(null)
    setSelfId('')
    setJoining(null)
    setMatchAt(null)
    setInvited({})
    if (!keepSearching) setSearching(false)
  }

  function search() {
    setError(null)
    setNotice(null)
    setSearching(true)
  }

  async function startGame() {
    if (!room || !settings || !isHost || busy || starting.current) return
    const ids = [selfId, ...settings.order.filter((id) => id !== selfId && members[id])]
    if (ids.length < 2) return
    if (settings.stake > 0) return startFunding(ids)
    starting.current = true
    let ok = false
    setNotice(null)
    if (p.address) {
      const mates = [
        ...new Set(
          ids
            .slice(1)
            .map((id) => members[id]?.address)
            .filter((a): a is string => !!a && a !== p.address),
        ),
      ]
      try {
        setBusy('Abriendo la partida en Stellar…')
        await coopStart(p.address, mates, ids.length, settings.difficulty, setBusy)
        ok = true
      } catch (e) {
        setNotice(`No se pudo abrir on-chain (${(e as Error).message}). Se juega sin clasificación.`)
      } finally {
        setBusy(null)
      }
    }
    setRanked(ok)
    await room.setSettings({ ...settings, order: ids, phase: 'playing', seed: randomSeed().toString() })
    starting.current = false
  }

  async function startFunding(ids: string[]) {
    if (!room || !settings || !p.address) return
    const wallets = ids.map((id) => members[id]?.address)
    if (wallets.some((a) => !a) || new Set(wallets).size !== wallets.length) {
      setError('Para jugar con fondo, cada jugador necesita su propia wallet conectada.')
      return
    }
    starting.current = true
    setError(null)
    setNotice(null)
    try {
      setBusy('Abriendo el fondo del equipo…')
      try {
        await potOpen(p.address, ids.length, settings.difficulty, stakeStroops, setBusy)
      } catch (e) {
        if ((e as { code?: number }).code !== 10) throw e
        const old = await getPot(p.address)
        if (old && old.players.length >= old.size)
          throw new Error('Tenés un fondo de otra partida que ya arrancó y no se ha repartido. Se libera solo en menos de 30 minutos.')
        setBusy('Devolviendo un fondo viejo…')
        await potCancel(p.address, setBusy)
        await potOpen(p.address, ids.length, settings.difficulty, stakeStroops, setBusy)
      }
      p.onWallet?.()
      await room.setSettings({ ...settings, order: ids, phase: 'funding', seed: '' })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
      starting.current = false
    }
  }

  async function fund() {
    if (!p.address || !potHost) return
    setError(null)
    try {
      setBusy('Poniendo tu parte…')
      const next = await potJoin(p.address, potHost, setBusy)
      setPot(next.value)
      setPaidPot(potHost)
      p.onWallet?.()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  async function refundMine(host: string) {
    if (!p.address) return
    setError(null)
    try {
      setBusy('Recuperando tu aporte…')
      await potLeave(p.address, host, setBusy)
      setPaidPot(null)
      setNotice('Te devolvimos tu aporte ✓')
      p.onWallet?.()
      return true
    } catch (e) {
      setError((e as Error).message)
      return false
    } finally {
      setBusy(null)
    }
  }

  async function cancelFunding() {
    if (!room || !settings || !isHost || !p.address) return
    setError(null)
    try {
      setBusy('Devolviendo los aportes…')
      await potCancel(p.address, setBusy)
      p.onWallet?.()
      await room.setSettings({ ...settings, phase: 'lobby' })
      setNotice('Fondo cancelado: a todos se les devolvió su parte.')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  async function leaveFromRoom() {
    if (settings?.phase === 'funding') {
      if (isHost) {
        await cancelFunding()
      } else if (potHost && p.address && pot?.players.includes(p.address)) {
        if (!(await refundMine(potHost))) return
      }
    }
    leaveRoom()
  }

  function backToRoom() {
    setPlaying(null)
    p.onPlaying(false)
    if (room && isHost && settings) room.setSettings({ ...settings, phase: 'lobby', seed: '' })
    refreshBoard()
  }

  function leaveGame() {
    setPlaying(null)
    p.onPlaying(false)
    leaveRoom()
  }

  function refreshBoard() {
    getCoopBoard(rankTeam, rankDiff)
      .then(setBoard)
      .catch(() => {})
    getCoopStats()
      .then(setCoopStats)
      .catch(() => {})
  }

  function invite(peer: LobbyPeer) {
    if (!room || !settings) return
    lobbyRef.current?.sendInvite(peer.peerId, {
      code: room.code,
      from: name,
      fromAddress: p.address,
      difficulty: settings.difficulty,
      players: count,
      max: settings.max,
      stake: settings.stake,
      at: Date.now(),
    })
    setInvited((m) => ({ ...m, [peer.userId]: true }))
  }

  function copy(text: string, label: string) {
    navigator.clipboard
      ?.writeText(text)
      .then(() => setNotice(`${label} copiado ✓`))
      .catch(() => setNotice(text))
  }

  const strandedPot = paidPot && !(settings?.phase === 'funding' && potHost === paidPot) ? paidPot : null

  // Si el fondo se canceló, ya arrancó o expiró, no hay nada que recuperar.
  useEffect(() => {
    if (!strandedPot || !p.address) return
    getPot(strandedPot)
      .then((x) => {
        if (!x || !x.players.includes(p.address!) || x.players.length >= x.size) setPaidPot(null)
      })
      .catch(() => {})
  }, [strandedPot])

  const searchingNow = peers.filter((x) => x.searching).length + (searching ? 1 : 0)
  const publicRooms = peers
    .map((x) => x.room)
    .filter((r): r is RoomInfo => !!r && r.open && r.code !== room?.code)
  const searchResults = publicRooms
    .filter((r) => (filters.team === 0 || r.max === filters.team) && (filters.diff < 0 || r.difficulty === filters.diff))
    .sort((a, b) => b.players - a.players)
  const roomRow = (r: RoomInfo) => (
    <div key={r.code} className="proom">
      <span className="proom__who">
        <b>Sala de {r.host}</b>
        <small>
          {TEAM_NAMES[r.max] ?? `${r.max} jugadores`} · {DIFFICULTY_NAMES[r.difficulty]}
          {r.stake ? ` · 💰 ${fmtXlm((r.stake * entryFee) / STROOPS)} XLM` : ' · gratis'}
        </small>
      </span>
      <span className="proom__seats">
        {r.players}/{r.max}
      </span>
      <button className="mini-btn mini-btn--green" onClick={() => joinCode(r.code)}>
        Entrar
      </button>
    </div>
  )
  const freshInvites = invites.filter((i) => now - i.at < INVITE_TTL && i.code !== room?.code)
  const mine = useMemo(
    () => (p.address && board ? board.findIndex((e) => e.host === p.address || e.mates.includes(p.address!)) : -1),
    [board, p.address],
  )

  if (playing && room) {
    return (
      <CoopGame
        net={room}
        selfId={selfId}
        hostId={playing.hostId}
        isHost={isHost}
        members={playing.members}
        order={playing.order}
        seed={playing.seed}
        difficulty={playing.difficulty}
        ranked={ranked}
        address={p.address}
        onBack={backToRoom}
        onLeave={leaveGame}
        onRegistered={refreshBoard}
        pot={playing.pot}
        onWallet={p.onWallet}
      />
    )
  }

  const codeValue = codeBoxes.join('')

  return (
    <div className="coop">
      <div className="coop__top">
        <button className="chip chip--dark" onClick={p.onExit}>
          <kbd>Esc</kbd> Volver
        </button>
        <div className="coop__title">
          <b>Cooperativo</b>
          <small>Jugá con tus amigos</small>
        </div>
        <label className="coop__name">
          <SpriteIcon name="player" scale={2} />
          <input className="input" value={name} maxLength={18} onChange={(e) => setName(e.target.value)} aria-label="Tu nombre" />
        </label>
      </div>

      {(error || notice || strandedPot) && (
        <div className="coop__msgs">
          {error && <p className="error">{error}</p>}
          {notice && <p className="coop__notice">{notice}</p>}
          {strandedPot && (
            <p className="coop__notice">
              💰 Pusiste plata en un fondo que no llegó a arrancar.{' '}
              <button className="mini-btn mini-btn--gold" disabled={!!busy} onClick={() => refundMine(strandedPot)}>
                Recuperar mi aporte
              </button>
            </p>
          )}
        </div>
      )}

      <div className="coop__grid">
        <div className="coop__col">
          {room ? (
            <section className="cpanel cpanel--green">
              <header className="cpanel__head">
                <span>📨 Invitar jugadores</span>
                <small>{peers.length} en línea</small>
              </header>
              <div className="cpanel__body cpanel__body--scroll">
                {peers.length === 0 && <p className="dim center">No hay nadie más en el cooperativo ahora. Pasales el código o el link de la sala.</p>}
                {peers.map((x) => {
                  const here = !!members[x.userId]
                  return (
                    <div key={x.userId} className="peer">
                      <SpriteIcon name="player" scale={2} />
                      <span className="peer__who">
                        <b>{x.name}</b>
                        <small>
                          {x.address ? short(x.address) : 'sin wallet'}
                          {x.room ? ` · en sala ${x.room.code}` : x.searching ? ' · buscando' : ''}
                        </small>
                      </span>
                      {here ? (
                        <span className="tag tag--static">EN SALA</span>
                      ) : (
                        <button className="mini-btn" disabled={!!invited[x.userId] || count >= (settings?.max ?? 4)} onClick={() => invite(x)}>
                          {invited[x.userId] ? 'Invitado ✓' : 'Invitar'}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </section>
          ) : (
            <section className="cpanel cpanel--green">
              <header className="cpanel__head">
                <span>👥 Con amigos</span>
                <small>2-4 jugadores</small>
              </header>
              <div className="cpanel__body">
                <div className="cbox">
                  <h3>Creá una sala</h3>
                  <p>Elegís la dificultad e invitás a tus amigos con un código de 4 letras.</p>
                  <button
                    className="big-btn big-btn--green"
                    onClick={() => openRoom({ difficulty: 0, open: false, max: MAX_PLAYERS, match: false })}
                  >
                    <SpriteIcon name="player" scale={2} /> Crear sala
                  </button>
                </div>
                <div className="or">o</div>
                <form
                  className="cbox"
                  onSubmit={(e) => {
                    e.preventDefault()
                    joinCode(codeValue)
                  }}
                >
                  <h3>Unite con un código</h3>
                  <p>Te lo pasa quien creó la sala.</p>
                  <div className="code-boxes">
                    {codeBoxes.map((c, i) => (
                      <input
                        key={i}
                        ref={(el) => {
                          boxRefs.current[i] = el
                        }}
                        className="code-boxes__cell"
                        value={c}
                        maxLength={4}
                        aria-label={`Letra ${i + 1} del código`}
                        onChange={(e) => {
                          const v = cleanCode(e.target.value)
                          const next = [...codeBoxes]
                          if (v.length > 1) {
                            v.split('').forEach((ch, k) => i + k < 4 && (next[i + k] = ch))
                            boxRefs.current[Math.min(3, i + v.length)]?.focus()
                          } else {
                            next[i] = v
                            if (v && i < 3) boxRefs.current[i + 1]?.focus()
                          }
                          setCodeBoxes(next)
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Backspace' && !codeBoxes[i] && i > 0) boxRefs.current[i - 1]?.focus()
                        }}
                      />
                    ))}
                  </div>
                  <button className="big-btn big-btn--gray" disabled={codeValue.length !== 4} type="submit">
                    Unirse
                  </button>
                </form>
              </div>
            </section>
          )}

          <section className="cpanel cpanel--purple cpanel--grow">
            <header className="cpanel__head">
              <span>✨ Cómo se juega</span>
            </header>
            <div className="cpanel__body cpanel__body--scroll">
              <Rule icon={<SpriteIcon name="zancudo" scale={2} />} title="Una horda para cada uno">
                Cada jugador atrae su propia horda: cuantos más sean, más animales.
              </Rule>
              <Rule icon={<SpriteIcon name="jaguar" scale={1} />} title="Los jefes son de todos">
                Cada 5 rondas llega un jefe distinto (jaguar, oso caballo, boa…) que aguanta más según el tamaño del equipo.
              </Rule>
              <Rule icon={<SpriteIcon name="heart" scale={2} />} title="Nadie se queda atrás">
                Si caés, un compañero a tu lado por 3 s te reanima. Tenés 60 s; si no, volvés en la próxima ronda.
              </Rule>
              <Rule icon={<SpriteIcon name="machete" scale={2} />} title="Cada quien su mejora">
                Al pasar la ronda cada uno elige su mejora. La siguiente empieza cuando todos eligieron.
              </Rule>
              <Rule icon={<SpriteIcon name="tamal" scale={2} />} title="Gratis o con fondo">
                Gratis: solo la clasificación. Con fondo, cada uno pone 1, 2 o 5 XLM y, según las rondas y la dificultad,
                todos recuperan o ganan lo mismo del pozo.
              </Rule>
            </div>
          </section>
        </div>

        <div className="coop__col coop__col--main">
          {room ? (
            <RoomPanel
              code={room.code}
              joining={!!joining}
              isHost={isHost}
              selfId={selfId}
              seats={seats}
              members={members}
              settings={settings}
              busy={busy}
              matchLeft={matchAt ? Math.max(0, Math.ceil((matchAt - now) / 1000)) : null}
              hasWallet={!!p.address}
              address={p.address}
              entryFee={entryFee}
              pot={pot}
              onFund={fund}
              onUnfund={() => potHost && refundMine(potHost)}
              onCancelFunding={cancelFunding}
              onSettings={(s) => room.setSettings(s)}
              onStart={startGame}
              onKick={(id) => room.kick(id, 'El anfitrión te sacó de la sala.')}
              onLeave={leaveFromRoom}
              onCopy={copy}
              onConnect={p.onConnect}
            />
          ) : (
            <section className="search">
              {searching ? (
                <div className="search__left results">
                  <div className="results__head">
                    <h2 className="search__title">Salas disponibles</h2>
                    <button className="mini-btn" onClick={() => setSearching(false)}>
                      ✕ Cancelar
                    </button>
                  </div>
                  <small>
                    {searchResults.length} {searchResults.length === 1 ? 'sala' : 'salas'} con estos filtros · se actualiza sola
                  </small>
                  <div className="results__list">
                    {searchResults.length === 0 ? (
                      <div className="busy">
                        <span className="spinner" /> Buscando salas abiertas… Cuando alguien abra una que coincida, aparece acá. También
                        podés crear la tuya en «Con amigos».
                      </div>
                    ) : (
                      searchResults.map(roomRow)
                    )}
                  </div>
                </div>
              ) : (
                <div className="search__left">
                  <h2 className="search__title">Buscar partida</h2>
                  <p>Mirá las salas abiertas de otros jugadores y unite a la que te guste.</p>
                  <button className="big-btn big-btn--red" onClick={search}>
                    <SpriteIcon name="jaguar" scale={1} /> Buscar partida
                  </button>
                  <small>
                    {searchingNow} {searchingNow === 1 ? 'jugador buscando' : 'jugadores buscando'} ahora · {peers.length + 1} en línea
                  </small>
                </div>
              )}
              <div className="search__filters">
                <div className="filter">
                  <span>EQUIPO</span>
                  <Pills
                    value={filters.team}
                    onChange={(team) => setFilters((f) => ({ ...f, team }))}
                    options={[
                      { value: 0, label: 'Cualquiera' },
                      { value: 2, label: 'Dúo' },
                      { value: 3, label: 'Trío' },
                      { value: 4, label: 'Escuadra' },
                    ]}
                  />
                </div>
                <div className="filter">
                  <span>DIFICULTAD</span>
                  <Pills
                    value={filters.diff}
                    onChange={(diff) => setFilters((f) => ({ ...f, diff }))}
                    options={[{ value: -1, label: 'Cualquiera' }, ...DIFFICULTY_NAMES.map((n, i) => ({ value: i, label: n }))]}
                  />
                </div>
                <div className="filter">
                  <span>MAPA</span>
                  <div className="map-pick">
                    <SpriteIcon name="carreta" scale={1} />
                    <span>
                      <b>Selva infinita</b>
                      <small>Lagos, potreros y carretas al azar</small>
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

          <section className="cpanel cpanel--orange cpanel--grow">
            <header className="cpanel__head">
              <span>🏆 Clasificación cooperativa</span>
              <small>{coopStats ? `${coopStats.finished} equipos · ${coopStats.runs} partidas` : 'on-chain'}</small>
            </header>
            <div className="rankbar">
              <Pills
                value={rankTeam}
                onChange={setRankTeam}
                options={[2, 3, 4].map((n) => ({ value: n, label: TEAM_NAMES[n] }))}
              />
              <Pills
                value={rankDiff}
                onChange={setRankDiff}
                options={DIFFICULTY_NAMES.map((n, i) => ({ value: i as Difficulty, label: n }))}
              />
            </div>
            <div className="cpanel__body cpanel__body--scroll">
              {board === null && <p className="dim center">Cargando…</p>}
              {board && board.length === 0 && (
                <p className="dim center">
                  Ningún {TEAM_NAMES[rankTeam].toLowerCase()} ha registrado partidas en {DIFFICULTY_NAMES[rankDiff].toLowerCase()}. ¡Estrenen la tabla!
                </p>
              )}
              {board?.map((e, i) => (
                <a
                  key={`${e.host}-${i}`}
                  className={`crank ${i < 3 ? `crank--${i + 1}` : ''} ${i === mine ? 'crank--me' : ''}`}
                  href={explorerLink(e.host)}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span className="crank__pos">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
                  <span className="crank__team">
                    {[e.host, ...e.mates].map((a, k) => (
                      <span key={a} className="crank__avatar" style={{ background: TEAM_COLORS[k % 4] }}>
                        <SpriteIcon name="player" scale={1} />
                      </span>
                    ))}
                  </span>
                  <span className="crank__who">
                    <b>{[e.host, ...e.mates].map(short).join(' · ')}</b>
                    <small>
                      {e.mates.length + 1 < rankTeam ? `${rankTeam - e.mates.length - 1} sin wallet · ` : ''}
                      {e.scared} espantados
                    </small>
                  </span>
                  <span className="crank__score">
                    <b>{e.rounds}</b>
                    <small>rondas</small>
                  </span>
                </a>
              ))}
            </div>
            <footer className="crank-foot">
              <SpriteIcon name="player" scale={2} />
              <span>
                <small>TU MEJOR EQUIPO</small>
                <b>
                  {!p.address
                    ? 'Conectá tu wallet para aparecer en la tabla'
                    : mine >= 0
                      ? `Puesto #${mine + 1} · ${board![mine].rounds} rondas`
                      : 'Todavía no tenés equipo en esta tabla'}
                </b>
              </span>
              {!p.address && (
                <button className="mini-btn mini-btn--gold" onClick={p.onConnect}>
                  Conectar
                </button>
              )}
            </footer>
          </section>
        </div>

        <div className="coop__col">
          <section className="cpanel cpanel--blue cpanel--grow">
            <header className="cpanel__head">
              <span>💌 Invitaciones</span>
              {freshInvites.length > 0 && <small>{freshInvites.length}</small>}
            </header>
            <div className="cpanel__body cpanel__body--scroll">
              {freshInvites.length === 0 ? (
                <div className="empty">
                  <SpriteIcon name="carreta" scale={2} />
                  <p>Cuando alguien te invite a su sala, aparecerá aquí.</p>
                </div>
              ) : (
                freshInvites.map((inv) => (
                  <div key={inv.code} className="invite">
                    <span className="invite__head">
                      <b>{inv.from}</b> te invita
                    </span>
                    <small>
                      Sala {inv.code} · {inv.players}/{inv.max} · {DIFFICULTY_NAMES[inv.difficulty]}
                      {inv.stake ? ` · 💰 ${fmtXlm((inv.stake * entryFee) / STROOPS)} XLM` : ''} · hace{' '}
                      {Math.max(1, Math.round((now - inv.at) / 60000))} min
                    </small>
                    <div className="invite__actions">
                      <button className="mini-btn mini-btn--green" onClick={() => joinCode(inv.code)}>
                        Unirme
                      </button>
                      <button className="mini-btn" onClick={() => setInvites((l) => l.filter((i) => i.code !== inv.code))}>
                        ✕
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="cpanel cpanel--teal cpanel--grow">
            <header className="cpanel__head">
              <span>🚪 Salas públicas</span>
              <small>{publicRooms.length}</small>
            </header>
            <div className="cpanel__body cpanel__body--scroll">
              {publicRooms.length === 0 ? (
                <p className="dim center">No hay salas abiertas ahora. Buscá partida y la tuya aparecerá acá para los demás.</p>
              ) : (
                publicRooms.map(roomRow)
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

function Rule({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="rule">
      <span className="rule__icon">{icon}</span>
      <span>
        <b>{title}</b>
        <small>{children}</small>
      </span>
    </div>
  )
}

function RoomPanel(p: {
  code: string
  joining: boolean
  isHost: boolean
  selfId: string
  seats: string[]
  members: Record<string, Member>
  settings: RoomSettings | null
  busy: string | null
  matchLeft: number | null
  hasWallet: boolean
  address: string | null
  entryFee: number
  pot: CoopPot | null
  onFund: () => void
  onUnfund: () => void
  onCancelFunding: () => void
  onSettings: (s: RoomSettings) => void
  onStart: () => void
  onKick: (id: string) => void
  onLeave: () => void
  onCopy: (text: string, label: string) => void
  onConnect: () => void
}) {
  const s = p.settings
  const max = s?.max ?? MAX_PLAYERS
  const link = `${location.origin}${location.pathname}?sala=${p.code}`
  const slots = Array.from({ length: max }, (_, i) => p.seats[i] ?? null)
  const count = p.seats.length
  const stake = s?.stake ?? 0
  const stakeXlm = (stake * p.entryFee) / STROOPS
  const funding = s?.phase === 'funding'
  const team = Math.min(MAX_PLAYERS, Math.max(2, funding ? (p.pot?.size ?? count) : count))
  const difficulty = s?.difficulty ?? 0
  const noWallet = p.seats.filter((id) => !p.members[id]?.address).map((id) => p.members[id]?.name ?? 'Alguien')
  const paid = (id: string) => {
    const a = p.members[id]?.address
    return !!a && !!p.pot?.players.includes(a)
  }
  const iPaid = !!p.address && !!p.pot?.players.includes(p.address)

  return (
    <section className="search search--room">
      <div className="search__left">
        <span className="search__beta">{s?.match ? 'PARTIDA RÁPIDA' : s?.open ? 'SALA PÚBLICA' : 'SALA PRIVADA'}</span>
        <h2 className="search__title">Sala {p.code}</h2>
        <div className="room-code">
          {p.code.split('').map((c, i) => (
            <span key={i}>{c}</span>
          ))}
        </div>
        <div className="room-share">
          <button className="mini-btn" onClick={() => p.onCopy(p.code, 'Código')}>
            📋 Código
          </button>
          <button className="mini-btn" onClick={() => p.onCopy(link, 'Link')}>
            🔗 Link
          </button>
        </div>
        {p.joining ? (
          <div className="busy">
            <span className="spinner" /> Buscando la sala…
          </div>
        ) : funding ? (
          <div className="fund">
            <b className="fund__title">💰 Fondo del equipo</b>
            <small>
              Cada uno pone <b>{fmtXlm(stakeXlm)} XLM</b> · {p.pot ? `${p.pot.players.length}/${p.pot.size}` : '…'} aportes
            </small>
            {p.busy ? (
              <div className="busy">
                <span className="spinner" /> {p.busy}
              </div>
            ) : p.isHost ? (
              <>
                <small className="waiting">⏳ Esperando los aportes del equipo…</small>
                <button className="mini-btn" onClick={p.onCancelFunding}>
                  ✕ Cancelar y devolver la plata
                </button>
              </>
            ) : iPaid ? (
              <>
                <small className="waiting">✓ Ya pusiste tu parte. Arranca cuando estén todos.</small>
                <button className="mini-btn" onClick={p.onUnfund}>
                  Bajarme y recuperar mi aporte
                </button>
              </>
            ) : p.address ? (
              <button className="big-btn big-btn--green" onClick={p.onFund}>
                💰 Poner mis {fmtXlm(stakeXlm)} XLM
              </button>
            ) : (
              <button className="mini-btn mini-btn--gold" onClick={p.onConnect}>
                🔌 Conectá tu wallet para aportar
              </button>
            )}
          </div>
        ) : p.busy ? (
          <div className="busy">
            <span className="spinner" /> {p.busy}
          </div>
        ) : p.isHost ? (
          <>
            <button
              className="big-btn big-btn--red"
              disabled={count < 2 || (stake > 0 && noWallet.length > 0)}
              onClick={p.onStart}
            >
              <SpriteIcon name="machete" scale={2} /> {stake > 0 ? 'Abrir el fondo' : '¡A la selva!'}
            </button>
            <small>
              {count < 2
                ? 'Necesitás al menos un compañero'
                : stake > 0 && noWallet.length > 0
                  ? `Con fondo todos necesitan wallet: falta ${noWallet.join(', ')}`
                  : p.matchLeft !== null
                    ? `Empieza solo en ${p.matchLeft}s`
                    : `${count} de ${max} listos`}
              {stake === 0 && !p.hasWallet && ' · sin wallet no entra al ranking'}
            </small>
          </>
        ) : (
          <small className="waiting">⏳ Esperando que el anfitrión empiece…</small>
        )}
        <button className="link-btn" onClick={p.onLeave}>
          ← Salir de la sala
        </button>
      </div>

      <div className="search__filters">
        <div className="seats">
          {slots.map((id, i) => {
            const m = id ? p.members[id] : null
            return (
              <div key={id ?? `empty-${i}`} className={`seat ${m ? '' : 'seat--empty'}`} style={{ borderColor: m ? TEAM_COLORS[i] : undefined }}>
                {m ? (
                  <>
                    <span className="seat__avatar" style={{ background: TEAM_COLORS[i] }}>
                      <SpriteIcon name="player" scale={2} />
                    </span>
                    <span className="seat__who">
                      <b>
                        {m.name}
                        {id === p.selfId ? ' (vos)' : ''}
                      </b>
                      <small>{m.address ? short(m.address) : 'sin wallet'}</small>
                    </span>
                    {funding && (
                      <span className={`tag tag--static ${paid(id!) ? 'tag--paid' : ''}`}>{paid(id!) ? '✓ APORTÓ' : '⏳'}</span>
                    )}
                    {m.host ? (
                      <span className="tag tag--static">ANFITRIÓN</span>
                    ) : (
                      p.isHost && (
                        <button className="mini-btn" title="Sacar de la sala" onClick={() => p.onKick(id!)}>
                          ✕
                        </button>
                      )
                    )}
                  </>
                ) : (
                  <span className="seat__empty">Lugar libre</span>
                )}
              </div>
            )
          })}
        </div>
        {s && (
          <>
            <div className="filter">
              <span>DIFICULTAD</span>
              <Pills
                value={s.difficulty}
                disabled={!p.isHost || !!p.busy || funding}
                onChange={(difficulty) => p.onSettings({ ...s, difficulty })}
                options={DIFFICULTY_NAMES.map((n, i) => ({ value: i as Difficulty, label: n }))}
              />
            </div>
            <div className="filter">
              <span>FONDO POR PERSONA</span>
              <Pills
                value={stake}
                disabled={!p.isHost || !!p.busy || s.match || funding}
                onChange={(v) => p.onSettings({ ...s, stake: v })}
                options={[
                  { value: 0, label: 'Gratis' },
                  ...STAKE_STEPS.map((k) => ({ value: k, label: `💰 ${fmtXlm((k * p.entryFee) / STROOPS)} XLM` })),
                ]}
              />
              {stake > 0 && (
                <small className="fund__hint">
                  {TEAM_NAMES[team]} en {DIFFICULTY_NAMES[difficulty].toLowerCase()}: recuperan la plata en la ronda{' '}
                  {coopBreakEven(team, difficulty)}; en la 15 cada uno cobra{' '}
                  {fmtXlm((stakeXlm * coopMultiplierBps(15, team, difficulty)) / 10_000)} XLM y en la 30,{' '}
                  {fmtXlm((stakeXlm * coopMultiplierBps(30, team, difficulty)) / 10_000)} XLM.
                </small>
              )}
            </div>
            <div className="filter">
              <span>VISIBLE</span>
              <Pills
                value={s.open ? 1 : 0}
                disabled={!p.isHost || !!p.busy}
                onChange={(v) => p.onSettings({ ...s, open: v === 1 })}
                options={[
                  { value: 0, label: '🔒 Solo con código' },
                  { value: 1, label: '🌍 Pública' },
                ]}
              />
            </div>
          </>
        )}
        {p.isHost && !p.hasWallet && (
          <button className="mini-btn mini-btn--gold" onClick={p.onConnect}>
            🔌 Conectá tu wallet para registrar al equipo
          </button>
        )}
      </div>
    </section>
  )
}
