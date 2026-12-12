/**
 * Seeded random number generator (mulberry32).
 * Every game is reproducible from its seed: a bug report only needs the seed.
 */
export interface Rng {
  /** Float in [0, 1). */
  next(): number;
  /** Integer in [min, max], both included. */
  int(min: number, max: number): number;
  /** True with probability p. */
  chance(p: number): boolean;
  /** One element of a non-empty array. */
  pick<T>(items: readonly T[]): T;
  /** Approximately normal value (sum of uniforms), clamped to [min, max]. */
  bell(mean: number, spread: number, min: number, max: number): number;
  /** Current internal state, to save and restore a game. */
  state(): number;
}

export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    chance: (p) => next() < p,
    pick: (items) => {
      if (items.length === 0) throw new Error('pick() on an empty array');
      return items[Math.floor(next() * items.length)] as (typeof items)[number];
    },
    bell: (mean, spread, min, max) => {
      const u = (next() + next() + next() + next()) / 4; // ~N(0.5, 0.144)
      const v = mean + (u - 0.5) * 2 * spread;
      return Math.max(min, Math.min(max, Math.round(v)));
    },
    state: () => s,
  };
}
