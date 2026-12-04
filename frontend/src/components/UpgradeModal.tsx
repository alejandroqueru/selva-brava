import type { UpgradeDef, UpgradeId } from '../game/data'

interface Props {
  round: number
  choices: UpgradeDef[]
  levels: Record<UpgradeId, number>
  onPick: (id: UpgradeId) => void
}

export function UpgradeModal({ round, choices, levels, onPick }: Props) {
  return (
    <div className="overlay">
      <div className="panel">
        <h2>¡Ronda {round} superada! 🌿</h2>
        <p className="dim">Elegí una mejora para la siguiente ronda:</p>
        <div className="choices">
          {choices.map((u) => {
            const lvl = levels[u.id]
            return (
              <button key={u.id} className="choice" onClick={() => onPick(u.id)}>
                <span className="choice__icon">{u.icon}</span>
                <span className="choice__name">{u.name}</span>
                <span className="choice__lvl">{lvl === 0 ? 'NUEVO' : `NIVEL ${lvl} → ${lvl + 1}`}</span>
                <span className="choice__desc">{u.describe(lvl)}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
