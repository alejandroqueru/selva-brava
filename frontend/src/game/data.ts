import type { SpriteName } from './sprites'

export type Behavior = 'chase' | 'swarm' | 'hop' | 'dash' | 'fly' | 'ranged' | 'tank' | 'boss'

export interface AnimalDef {
  id: SpriteName
  name: string
  hp: number
  speed: number
  damage: number
  radius: number
  from: number
  weight: number
  behavior: Behavior
  pack?: [number, number]
  shout: string
}

export const ANIMALS: AnimalDef[] = [
  { id: 'zancudo', name: 'Zancudo', hp: 3, speed: 52, damage: 3, radius: 4, from: 1, weight: 5, behavior: 'swarm', pack: [3, 6], shout: 'bzz' },
  { id: 'mapache', name: 'Mapache', hp: 10, speed: 36, damage: 7, radius: 6, from: 1, weight: 4, behavior: 'chase', shout: '¡ñiii!' },
  { id: 'pizote', name: 'Pizote', hp: 8, speed: 44, damage: 6, radius: 6, from: 2, weight: 3, behavior: 'chase', pack: [3, 5], shout: '¡chss!' },
  { id: 'rana', name: 'Rana venenosa', hp: 6, speed: 70, damage: 6, radius: 4, from: 3, weight: 2, behavior: 'hop', pack: [2, 3], shout: '¡croac!' },
  { id: 'terciopelo', name: 'Terciopelo', hp: 14, speed: 26, damage: 14, radius: 6, from: 4, weight: 2, behavior: 'dash', shout: '¡sss!' },
  { id: 'lapa', name: 'Lapa roja', hp: 9, speed: 58, damage: 7, radius: 5, from: 5, weight: 2, behavior: 'fly', pack: [2, 3], shout: '¡raaa!' },
  { id: 'congo', name: 'Mono congo', hp: 18, speed: 30, damage: 8, radius: 6, from: 6, weight: 2, behavior: 'ranged', shout: '¡AUUU!' },
  { id: 'danta', name: 'Danta', hp: 55, speed: 21, damage: 16, radius: 8, from: 8, weight: 1, behavior: 'tank', shout: '¡fuu!' },
  { id: 'cocodrilo', name: 'Cocodrilo del Tárcoles', hp: 75, speed: 17, damage: 22, radius: 9, from: 12, weight: 1, behavior: 'tank', shout: '¡clac!' },
]

export type BossId = 'jaguar' | 'oso' | 'boa' | 'vampiro' | 'saino' | 'cocorey'

/** Jefe: llega solo en las rondas múltiplo de 5, con sprite propio y ataques telegrafiados. */
export interface BossDef extends AnimalDef {
  id: BossId
  /** Ronda en la que aparece por primera vez (después rotan). */
  round: number
  /** Escala con la que se dibuja (los jefes son grandes). */
  scale: number
  flying?: boolean
  attacks: string[]
}

export const BOSSES: BossDef[] = [
  {
    id: 'jaguar', name: 'Jaguar', hp: 260, speed: 52, damage: 24, radius: 11, from: 5, weight: 0, behavior: 'boss', shout: '¡GRRR!',
    round: 5, scale: 1.6, attacks: ['Zarpazo en abanico', 'Salto sobre tu posición'],
  },
  {
    id: 'oso', name: 'Oso caballo', hp: 330, speed: 34, damage: 22, radius: 12, from: 10, weight: 0, behavior: 'boss', shout: '¡SNIFF!',
    round: 10, scale: 1.4, attacks: ['Lengüetazo de 3 metros', 'Hormigueros que revientan'],
  },
  {
    id: 'boa', name: 'Boa constrictora', hp: 380, speed: 40, damage: 24, radius: 10, from: 15, weight: 0, behavior: 'boss', shout: '¡SSSSS!',
    round: 15, scale: 1.5, attacks: ['Anillo que te aprieta', 'Coletazo en círculo'],
  },
  {
    id: 'vampiro', name: 'Murciélago vampiro', hp: 340, speed: 62, damage: 20, radius: 11, from: 20, weight: 0, behavior: 'boss', shout: '¡IIIIK!',
    round: 20, scale: 1.4, flying: true, attacks: ['Chillido en ondas', 'Picada en línea', 'Llama a su colonia'],
  },
  {
    id: 'saino', name: 'Saíno rey', hp: 430, speed: 46, damage: 24, radius: 11, from: 25, weight: 0, behavior: 'boss', shout: '¡JOINK!',
    round: 25, scale: 1.5, attacks: ['Estampida de la manada', 'Doble embestida'],
  },
  {
    id: 'cocorey', name: 'Cocodrilo rey', hp: 560, speed: 30, damage: 30, radius: 14, from: 30, weight: 0, behavior: 'boss', shout: '¡CLAAAC!',
    round: 30, scale: 1.4, attacks: ['Mordida', 'Coletazo giratorio', 'Olas del Tárcoles'],
  },
]

/** El jefe de cada ronda múltiplo de 5 (5 → jaguar, 10 → oso caballo, …). */
export function bossForRound(round: number): BossDef {
  return BOSSES[(Math.max(1, Math.floor(round / 5)) - 1) % BOSSES.length]
}

export const JAGUAR: BossDef = BOSSES[0]

/** Murciélagos que llama el murciélago vampiro (no salen solos). */
export const MURCIELAGO: AnimalDef = {
  id: 'murcielago', name: 'Murciélago', hp: 6, speed: 74, damage: 5, radius: 4, from: 99, weight: 0, behavior: 'fly', shout: '¡iik!',
}

export type FoodId = 'gallopinto' | 'tamal' | 'chifrijo' | 'pipa' | 'cafe'

export interface FoodDef {
  id: FoodId
  name: string
  effect: string
  weight: number
}

export const FOODS: FoodDef[] = [
  { id: 'gallopinto', name: 'Gallo pinto', effect: '+35 vida', weight: 4 },
  { id: 'tamal', name: 'Tamal', effect: '+5 % recompensa on-chain', weight: 2 },
  { id: 'chifrijo', name: 'Chifrijo', effect: 'Daño x2 por 10 s', weight: 3 },
  { id: 'pipa', name: 'Agua de pipa', effect: 'Velocidad +50 % y +10 vida', weight: 3 },
  { id: 'cafe', name: 'Café chorreado', effect: 'Ataque x2 de rápido por 10 s', weight: 3 },
]

export const BUFF_SECONDS = 10

export type WeaponId = 'machete' | 'honda' | 'bombetas' | 'chile'
export type StatId = 'botas' | 'corazon' | 'sombrero' | 'iman'
export type UpgradeId = WeaponId | StatId

export interface UpgradeDef {
  id: UpgradeId
  name: string
  icon: string
  sprite?: SpriteName
  describe: (level: number) => string
  max: number
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'machete', name: 'Machete', icon: '🗡️', sprite: 'machete', max: 5, describe: (l) => (l === 0 ? 'Machetazo automático al más cercano' : `Más alcance y daño${l + 1 >= 3 ? ', corta a ambos lados' : ''}`) },
  { id: 'honda', name: 'Honda de jocotes', icon: '🪀', sprite: 'jocoteIcon', max: 5, describe: (l) => (l === 0 ? 'Dispara al animal más cercano' : `+1 jocote por tiro${l + 1 >= 4 ? ', atraviesan' : ''}`) },
  { id: 'bombetas', name: 'Bombetas', icon: '🧨', max: 5, describe: (l) => (l === 0 ? 'Revientan y espantan en área' : 'Más seguido y más grandes') },
  { id: 'chile', name: 'Aura de chile', icon: '🌶️', max: 5, describe: (l) => (l === 0 ? 'Pica a todo lo que se acerque' : 'Más radio y más picante') },
  { id: 'botas', name: 'Chancletas', icon: '🩴', max: 5, describe: () => '+12 % velocidad' },
  { id: 'corazon', name: 'Cachique', icon: '❤️', sprite: 'cacique', max: 5, describe: () => '+20 vida máxima y te cura' },
  { id: 'sombrero', name: 'Chonete', icon: '👒', max: 5, describe: () => '−10 % daño recibido' },
  { id: 'iman', name: 'Agarrado', icon: '🤲', max: 3, describe: () => 'Agarrás comida de más lejos' },
]

export const ROUND_SECONDS = 30
export const MAX_ROUNDS = 30
