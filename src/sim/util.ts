import type { GameState, Resident } from './types';

export const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
export const alive = (s: GameState): Resident[] => s.residents.filter((r) => r.alive);

export function remember(r: Resident, day: number, what: string, delta: number): void {
  r.trust = clamp(r.trust + delta);
  r.memory.push({ day, what, delta });
  if (r.memory.length > 30) r.memory.shift();
}

export function die(s: GameState, r: Resident, why: string): void {
  r.alive = false;
  s.log.push({ day: s.day, key: 'log.death', params: { name: r.name } });
  // Grief turns into a grudge against the AI.
  for (const id of r.friends) { const f = s.residents[id]; if (f?.alive) remember(f, s.day, why, -6); }
}
