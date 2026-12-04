/**
 * PRNG determinista (mulberry32). La semilla viene del contrato al pagar la
 * entrada, así que el mapa, las oleadas y las comidas de cada expedición
 * quedan decididos on-chain.
 */
export class Rng {
  private s: number

  constructor(seed: string | number | bigint) {
    const big = BigInt(seed)
    this.s = Number((big ^ (big >> 32n)) & 0xffffffffn) >>> 0
    if (this.s === 0) this.s = 0x9e3779b9
  }

  next(): number {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  range(min: number, max: number): number {
    return min + this.next() * (max - min)
  }

  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1))
  }

  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)]
  }

  weighted<T>(items: readonly T[], weight: (t: T) => number): T {
    const total = items.reduce((a, t) => a + weight(t), 0)
    let r = this.next() * total
    for (const t of items) {
      r -= weight(t)
      if (r <= 0) return t
    }
    return items[items.length - 1]
  }
}

export const randomSeed = () =>
  BigInt(Math.floor(Math.random() * 2 ** 32)) * 2n ** 32n + BigInt(Math.floor(Math.random() * 2 ** 32))
