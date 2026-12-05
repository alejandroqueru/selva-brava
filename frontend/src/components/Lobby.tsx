import { useState, type ReactNode } from 'react'
import { ANIMALS, BOSSES, FOODS, UPGRADES, type Behavior } from '../game/data'
import { EXPLORER, CONTRACT_ID, fmtXlm, multiplierBps, STROOPS, MAX_TAMALES } from '../config'
import type { SpriteName } from '../game/sprites'
import type { BraveEntry, Expedition, GlobalStats, PlayerStats } from '../stellar'
import { Modal } from './Modal'
import { SpriteIcon } from './SpriteIcon'

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`
const explorerLink = (a: string) => `${EXPLORER}/${a.startsWith('C') ? 'contract' : 'account'}/${a}`
const PAYOUT_ROUNDS = [3, 5, 8, 10, 15, 20, 25, 30]

const BEHAVIOR: Record<Behavior, string> = {
  chase: 'Te persigue',
  swarm: 'Enjambre en zigzag',
  hop: 'Salta rapidísimo',
  dash: 'Se prepara y se lanza',
  fly: 'Vuela en curvas',
  ranged: 'Te tira frutas de lejos',
  tank: 'Tanque lento y duro',
  boss: 'Jefe: acecha y se abalanza',
}

type Info = 'fauna' | 'comidas' | 'mejoras' | 'premios' | 'historial' | 'reglas'

interface TileDef {
  id: Info
  name: string
  sub: string
  sprite: SpriteName
  badge?: string
  tone: string
}

interface Props {
  address: string | null
  entryStroops: number
  pool: number | null
  board: BraveEntry[]
  player: PlayerStats | null
  stats: GlobalStats | null
  expedition: Expedition | null
  ttlSeconds: number | null
  busy: string | null
  error: string | null
  onConnect: () => void
  onEnter: () => void
  onResume: () => void
  onCloseExpedition: () => void
  onPractice: () => void
  onCoop: () => void
}

export function Lobby(p: Props) {
  const [info, setInfo] = useState<Info | null>(null)
  const fee = p.entryStroops / STROOPS
  const maxReward = (fee * multiplierBps(30, MAX_TAMALES)) / 10_000
  const mm = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

  const tiles: TileDef[] = [
    { id: 'fauna', name: 'Fauna', sub: `${ANIMALS.length + BOSSES.length} animales`, sprite: 'jaguar', badge: String(ANIMALS.length + BOSSES.length), tone: 'orange' },
    { id: 'comidas', name: 'Comidas', sub: `${FOODS.length} típicas`, sprite: 'gallopinto', badge: String(FOODS.length), tone: 'yellow' },
    { id: 'mejoras', name: 'Mejoras', sub: 'Armas y objetos', sprite: 'machete', badge: String(UPGRADES.length), tone: 'purple' },
    { id: 'premios', name: 'Premios', sub: `Hasta ${fmtXlm(maxReward)} XLM`, sprite: 'tamal', tone: 'gold' },
    { id: 'historial', name: 'Mi historial', sub: p.player?.expeditions ? `${p.player.expeditions} expediciones` : 'Sin partidas', sprite: 'player', tone: 'blue' },
    { id: 'reglas', name: 'Cómo jugar', sub: 'Reglas y TTL', sprite: 'carreta', tone: 'green' },
  ]

  let play: { label: string; sub: string; action: () => void }
  if (!p.address) play = { label: 'JUGAR', sub: 'Conectá tu wallet', action: p.onConnect }
  else if (p.expedition)
    play = {
      label: 'JUGAR',
      sub: `Expedición pagada · ${p.ttlSeconds === null ? '…' : mm(p.ttlSeconds)}`,
      action: p.onResume,
    }
  else play = { label: 'JUGAR', sub: `Entrada ${fmtXlm(fee)} XLM`, action: p.onEnter }

  return (
    <div className="home">
      <div className="logo">
        <div className="logo__sprites">
          <SpriteIcon name="player" scale={5} />
          <SpriteIcon name="machete" scale={4} />
          <SpriteIcon name="jaguar" scale={5} />
        </div>
        <h1 className="logo__title">
          SELVA <span>BRAVA</span>
        </h1>
        <p className="logo__sub">Survivor tico en Stellar · Testnet 🇨🇷</p>
      </div>

      <div className="home__play">
        {p.error && <p className="error">{p.error}</p>}

        <div className="modes">
          <button className="mode mode--play" onClick={play.action} disabled={!!p.busy}>
            <span className="mode__orb">
              <SpriteIcon name="cacique" scale={3} />
            </span>
            <span className="mode__text">
              <b>{play.label}</b>
              <small>{p.busy ? p.busy : play.sub}</small>
            </span>
            {p.busy && <span className="spinner" />}
          </button>

          <div className="modes__side">
            <button className="mode mode--green" onClick={p.onPractice}>
              <SpriteIcon name="pipa" scale={3} />
              <span className="mode__text">
                <b>Práctica</b>
                <small>Gratis, sin wallet</small>
              </span>
              <span className="tag">GRATIS</span>
            </button>
            <button className="mode mode--coop" onClick={p.onCoop}>
              <span className="duo">
                <SpriteIcon name="player" scale={2} />
                <SpriteIcon name="player" scale={2} />
              </span>
              <span className="mode__text">
                <b>Cooperativo</b>
                <small>2-4 jugadores · gratis o con fondo</small>
              </span>
            </button>
            <div className="mode mode--blue mode--static">
              <SpriteIcon name="tamal" scale={3} />
              <span className="mode__text">
                <b>{p.pool === null ? '…' : `${fmtXlm(p.pool / STROOPS)} XLM`}</b>
                <small>Pozo de premios · máx {fmtXlm(maxReward)} XLM</small>
              </span>
            </div>
          </div>
        </div>

        {p.expedition && !p.busy && (
          <div className="banner">
            <SpriteIcon name="heart" scale={3} />
            <span>
              <b>Tenés una expedición pagada</b>
              <small>Plazo on-chain: {p.ttlSeconds === null ? '…' : mm(p.ttlSeconds)}. Si vence, la entrada queda en el pozo.</small>
            </span>
            <button className="chip" onClick={p.onCloseExpedition}>
              Cerrar sin jugar
            </button>
          </div>
        )}
      </div>

      <div className="home__info">
        <div className="tiles">
          {tiles.map((t) => (
            <button key={t.id} className={`tile tile--${t.tone}`} onClick={() => setInfo(t.id)}>
              {t.badge && <span className="tile__badge">{t.badge}</span>}
              <span className="tile__icon">
                <SpriteIcon name={t.sprite} scale={t.sprite === 'carreta' ? 1 : 2} />
              </span>
              <b>{t.name}</b>
              <small>{t.sub}</small>
            </button>
          ))}
        </div>

        <small className="hint">WASD / flechas para moverte · P o Esc pausa · F pantalla completa · las armas atacan solas</small>
      </div>

      <div className="home__rank">
        <Ranking board={p.board} address={p.address} stats={p.stats} player={p.player} />
      </div>

      {info && (
        <Modal
          title={tiles.find((t) => t.id === info)!.name}
          icon={<SpriteIcon name={tiles.find((t) => t.id === info)!.sprite} scale={2} />}
          wide={info === 'fauna' || info === 'mejoras'}
          onClose={() => setInfo(null)}
        >
          <InfoBody info={info} fee={fee} player={p.player} />
        </Modal>
      )}
    </div>
  )
}

function Ranking({
  board,
  address,
  stats,
  player,
}: {
  board: BraveEntry[]
  address: string | null
  stats: GlobalStats | null
  player: PlayerStats | null
}) {
  return (
    <aside className="ranking">
      <header className="ranking__head">
        <SpriteIcon name="jaguar" scale={2} />
        <span>
          <b>Tabla de valientes</b>
          <small>Top 10 por rondas · guardada on-chain</small>
        </span>
      </header>
      <div className="ranking__body">
        {board.length === 0 && <p className="dim center">Nadie ha cobrado todavía. ¡Estrená la tabla!</p>}
        {board.map((e, i) => (
          <a
            key={e.player}
            href={explorerLink(e.player)}
            target="_blank"
            rel="noreferrer"
            className={`rank ${i < 3 ? `rank--top rank--${i + 1}` : ''} ${e.player === address ? 'rank--me' : ''}`}
          >
            <span className="rank__pos">{['🥇', '🥈', '🥉'][i] ?? i + 1}</span>
            <span className="rank__who">
              <b className="mono">{short(e.player)}</b>
              {i < 3 && <small>{fmtXlm(e.reward / STROOPS)} XLM cobrados</small>}
            </span>
            <span className="rank__score">
              <b>{e.rounds}</b>
              <small>rondas</small>
            </span>
          </a>
        ))}
      </div>
      {stats && (
        <div className="ranking__stats">
          <span>
            <b>{stats.expeditions}</b>
            <small>expediciones</small>
          </span>
          <span>
            <b>{stats.claims}</b>
            <small>cobros</small>
          </span>
          <span>
            <b>{fmtXlm(stats.total_paid_out / STROOPS)}</b>
            <small>XLM pagados</small>
          </span>
        </div>
      )}
      {player && player.expeditions > 0 && (
        <div className="ranking__me">
          Tu mejor: <b>{player.best_rounds} rondas</b> · ganaste <b>{fmtXlm(player.total_won / STROOPS)} XLM</b>
        </div>
      )}
      <a className="ranking__cta" href={`${EXPLORER}/contract/${CONTRACT_ID}`} target="_blank" rel="noreferrer">
        Ver contrato en Stellar Expert ↗
      </a>
    </aside>
  )
}

function Row({ icon, title, children }: { icon: ReactNode; title: ReactNode; children: ReactNode }) {
  return (
    <li className="info-row">
      <span className="info-row__icon">{icon}</span>
      <span>
        <b>{title}</b>
        <small>{children}</small>
      </span>
    </li>
  )
}

function InfoBody({ info, fee, player }: { info: Info; fee: number; player: PlayerStats | null }) {
  switch (info) {
    case 'fauna':
      return (
        <>
          <ul className="info-grid">
            {ANIMALS.map((a) => (
              <Row key={a.id} icon={<SpriteIcon name={a.id} scale={3} />} title={a.name}>
                Desde la ronda {a.from} · {BEHAVIOR[a.behavior]}
              </Row>
            ))}
          </ul>
          <h3 className="info-sub">Jefes · uno distinto cada 5 rondas</h3>
          <ul className="info-grid">
            {BOSSES.map((b) => (
              <Row key={b.id} icon={<SpriteIcon name={b.id} scale={3} fit={48} />} title={b.name}>
                Ronda {b.round} · {b.attacks.join(' · ')}
              </Row>
            ))}
          </ul>
          <p className="dim center">A los animales no se les hace daño: solo se espantan. 🌱</p>
        </>
      )
    case 'comidas':
      return (
        <ul className="info-list">
          {FOODS.map((f) => (
            <Row key={f.id} icon={<SpriteIcon name={f.id} scale={3} />} title={f.name}>
              {f.effect}
            </Row>
          ))}
        </ul>
      )
    case 'mejoras':
      return (
        <>
          <ul className="info-grid">
            {UPGRADES.map((u) => (
              <Row
                key={u.id}
                icon={u.sprite ? <SpriteIcon name={u.sprite} scale={u.sprite === 'cacique' ? 2 : 3} /> : <span className="emoji">{u.icon}</span>}
                title={`${u.name} · máx ${u.max}`}
              >
                {u.describe(0)}
              </Row>
            ))}
          </ul>
          <p className="dim center">Al superar cada ronda elegís una de tres mejoras al azar.</p>
        </>
      )
    case 'premios':
      return (
        <>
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
          <p className="dim center">
            Menos de 3 rondas no paga. Desde la ronda 10 ganás más de lo que pagaste. Cada tamal suma +5 % (uno por
            ronda, máximo 10). El premio sale del pozo y nunca pasa del 50 % del pozo.
          </p>
        </>
      )
    case 'historial':
      return player && player.expeditions > 0 ? (
        <div className="stat-grid">
          <span>
            <b>{player.best_rounds}</b>
            <small>mejor ronda</small>
          </span>
          <span>
            <b>{player.expeditions}</b>
            <small>expediciones</small>
          </span>
          <span>
            <b>{player.claims}</b>
            <small>cobros</small>
          </span>
          <span>
            <b>{player.total_tamales}</b>
            <small>tamales</small>
          </span>
          <span>
            <b>{fmtXlm(player.total_paid / STROOPS)}</b>
            <small>XLM pagados</small>
          </span>
          <span>
            <b className="gold">{fmtXlm(player.total_won / STROOPS)}</b>
            <small>XLM ganados</small>
          </span>
        </div>
      ) : (
        <p className="dim center">Todavía no tenés expediciones. Conectá tu wallet y entrá a la selva.</p>
      )
    case 'reglas':
      return (
        <ul className="info-list">
          <Row icon="💰" title="1. Pagá la entrada">
            {fmtXlm(fee)} XLM. El contrato abre tu expedición y saca una semilla aleatoria on-chain para el mapa.
          </Row>
          <Row icon="🌿" title="2. Sobreviví">
            Rondas de 30 s. Tus armas atacan solas; vos esquivás y agarrás comida. Cada 5 rondas llega un jefe distinto, con ataques que se avisan en rojo en el suelo.
          </Row>
          <Row icon="⬆️" title="3. Mejorá">
            Al superar una ronda elegís una mejora. El mapa es infinito: lagos, potreros, selva y carretas.
          </Row>
          <Row icon="🏆" title="4. Cobrá">
            Al caer o rendirte cobrás según las rondas superadas. El contrato revisa que el tiempo alcance.
          </Row>
          <Row icon="⏳" title="TTL de la expedición">
            Dura ~30 minutos en almacenamiento temporal. Si no cobrás antes, vence y la entrada queda en el pozo.
          </Row>
        </ul>
      )
  }
}
