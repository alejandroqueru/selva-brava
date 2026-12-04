import type { SpriteName } from './sprites'

// ------------------------------------------------------------ fauna brava

export type Behavior = 'chase' | 'swarm' | 'hop' | 'dash' | 'fly' | 'ranged' | 'tank' | 'boss'

export interface AnimalDef {
  id: SpriteName
  name: string
  hp: number
  speed: number
  damage: number
  radius: number
  /** Ronda desde la que aparece. */
  from: number
  weight: number
  behavior: Behavior
  /** Cuántos llegan juntos. */
  pack?: [number, number]
  /** Frase cuando se espanta. */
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

export const JAGUAR: AnimalDef = {
  id: 'jaguar',
  name: 'Jaguar',
  hp: 260,
  speed: 50,
  damage: 24,
  radius: 9,
  from: 5,
  weight: 0,
  behavior: 'boss',
  shout: '¡GRRR!',
}

// --------------------------------------------------------- comidas típicas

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

// ------------------------------------------------------------- mejoras

export type WeaponId = 'machete' | 'honda' | 'bombetas' | 'chile'
export type StatId = 'botas' | 'corazon' | 'sombrero' | 'iman'
export type UpgradeId = WeaponId | StatId

export interface UpgradeDef {
  id: UpgradeId
  name: string
  icon: string
  /** Si está, se muestra este sprite pixel art en vez del emoji. */
  sprite?: SpriteName
  describe: (level: number) => string
  max: number
}

export const UPGRADES: UpgradeDef[] = [
  { id: 'machete', name: 'Machete', icon: '🗡️', max: 5, describe: (l) => (l === 0 ? 'Machetazo automático al más cercano' : `Más alcance y daño${l + 1 >= 3 ? ', corta a ambos lados' : ''}`) },
  { id: 'honda', name: 'Honda de jocotes', icon: '🪀', sprite: 'jocoteIcon', max: 5, describe: (l) => (l === 0 ? 'Dispara al animal más cercano' : `+1 jocote por tiro${l + 1 >= 4 ? ', atraviesan' : ''}`) },
  { id: 'bombetas', name: 'Bombetas', icon: '🧨', max: 5, describe: (l) => (l === 0 ? 'Revientan y espantan en área' : 'Más seguido y más grandes') },
  { id: 'chile', name: 'Aura de chile', icon: '🌶️', max: 5, describe: (l) => (l === 0 ? 'Pica a todo lo que se acerque' : 'Más radio y más picante') },
  { id: 'botas', name: 'Chancletas', icon: '🩴', max: 5, describe: () => '+12 % velocidad' },
  { id: 'corazon', name: 'Cachique', icon: '❤️', max: 5, describe: () => '+20 vida máxima y te cura' },
  { id: 'sombrero', name: 'Chonete', icon: '👒', max: 5, describe: () => '−10 % daño recibido' },
  { id: 'iman', name: 'Agarrado', icon: '🤲', max: 3, describe: () => 'Agarrás comida de más lejos' },
]

export const ROUND_SECONDS = 30
export const MAX_ROUNDS = 30
