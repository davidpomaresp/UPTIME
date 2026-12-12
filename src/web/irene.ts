import { DAYS_PER_WEEK, weakestWall } from '../sim/game';
import type { GameState } from '../sim/types';

/** Picks what Irene says this morning. The most urgent thing wins. */
export function ireneLine(s: GameState): string {
  if (s.day === 1) return 'irene.start';
  if (s.day % DAYS_PER_WEEK === 0 && s.day > DAYS_PER_WEEK) return 'irene.vote';
  if (weakestWall(s).hp < 25) return 'irene.wall';
  if (s.infra.waterworks < 45) return 'irene.water';
  if (s.infra.reactor < 45 || s.resources.power < 30) return 'irene.power';
  if (Object.values(s.lies).some(Boolean)) return 'irene.lie';
  const fear = s.residents.reduce((a, r) => a + r.fear, 0) / s.residents.length;
  if (fear > 55) return 'irene.fear';
  if (s.day <= 3 && s.zones.every((z) => !z.revealed)) return 'irene.fog';
  return 'irene.calm';
}
