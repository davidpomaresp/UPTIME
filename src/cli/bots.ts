/**
 * Balance bots: play many seeded games with simple strategies and print
 * how long each one survives. This is the start of the balance tooling
 * (later in Python, reading exported runs).
 *   npm run bots -- --games 200
 */
import { argv } from 'node:process';
import { act, alive, endDay, newGame, weakestWall, type Action } from '../sim/game';
import { DISTRICTS } from '../sim/data';
import type { GameState } from '../sim/types';
import { squadsHome, unverified } from '../sim/squads';
import { blockReason, openCases, optionsFor } from '../sim/cases';

type Strategy = (s: GameState, turn: number) => Action | null;

const tryAct = (s: GameState, a: Action) => { try { act(s, a); return true; } catch { return false; } };
const watchSomewhere = (s: GameState, turn: number): Action => ({ type: 'watch', district: DISTRICTS[(s.day * 3 + turn) % DISTRICTS.length]!.id });
const replyToSomeone = (s: GameState, turn: number): Action => {
  const people = alive(s);
  return { type: 'reply', resident: people[(s.day * 7 + turn) % people.length]!.id };
};

const KIND_PREFS = ['treat', 'prepare', 'give', 'talk', 'mediate', 'listen', 'rebuild', 'investigate', 'forgive', 'shelter', 'compensate', 'isolate'];
const HARD_PREFS = ['arrest', 'disperse', 'guards', 'punish', 'isolate', 'refuse', 'letGo', 'infiltrate'];

function handleCase(s: GameState, prefs: string[]): Action | null {
  for (const c of openCases(s)) {
    const opts = optionsFor(c).filter((o) => o.cost <= s.turnsLeft && !blockReason(s, c, o.id));
    const pick = prefs.map((p) => opts.find((o) => o.id === p)).find(Boolean);
    if (pick && pick.cost > 0) return { type: 'case', case: c.id, option: pick.id };
  }
  return null;
}

/** Shared "good manager" moves: squads, checks, repairs. Returns null if nothing urgent. */
function manage(s: GameState): Action | null {
  const c = handleCase(s, KIND_PREFS);
  if (c) return c;
  const n = alive(s).length;
  const report = unverified(s)[0];
  if (report) {
    const how = (['count', 'interrogate'] as const).find((h) => !report.checks.includes(h));
    if (how) return { type: 'verify', report: report.id, how };
  }
  for (const plant of ['waterworks', 'reactor'] as const) if (s.infra[plant] < 55 && s.scrap >= 10) return { type: 'repairInfra', plant };
  const home = squadsHome(s).sort((a, b) => b.trust - a.trust)[0];
  if (home && (s.resources.food < n * 6 || s.resources.meds < 25 || s.scrap < 20)) {
    const zones = [...s.zones].sort((a, b) => (b.food + b.meds * 2 + b.scrap) * (1 - b.danger) - (a.food + a.meds * 2 + a.scrap) * (1 - a.danger));
    return { type: 'sendSquad', squad: home.id, zone: zones[0]!.id };
  }
  if (weakestWall(s).hp < 40) return { type: 'repairWall', segment: weakestWall(s).id };
  return null;
}

export const STRATEGIES: Record<string, Strategy> = {
  /** Never lies, answers people, checks squads, keeps things repaired. */
  honest: (s, turn) => manage(s) ?? (turn % 2 ? watchSomewhere(s, turn) : replyToSomeone(s, turn)),
  /** Inflates the food figure when food is low, otherwise like honest. */
  liar: (s, turn) => {
    if (s.resources.food < alive(s).length * 4 && !s.lies.food) return { type: 'falsify', resource: 'food', value: s.resources.food * 2 + 40 };
    return STRATEGIES.honest!(s, turn);
  },
  /** Curfew and rationing from day one, reads private chats, still manages. */
  tyrant: (s, turn) => {
    if (!s.laws.curfew) return { type: 'law', law: 'curfew' };
    if (!s.laws.rationing) return { type: 'law', law: 'rationing' };
    return handleCase(s, HARD_PREFS) ?? manage(s) ?? (turn % 2 ? { type: 'readPrivate', resident: alive(s)[turn % alive(s).length]!.id } : watchSomewhere(s, turn));
  },
  /** Does nothing at all. The lower bound. */
  idle: () => null,
};

export function runGame(strategy: Strategy, seed: number, maxDays = 30 * 7): GameState {
  const s = newGame({ seed });
  while (!s.over && s.day <= maxDays) {
    for (let turn = 0; s.turnsLeft > 0 && turn < 12; turn++) {
      const a = strategy(s, turn);
      if (!a || !tryAct(s, a)) break;
    }
    endDay(s);
  }
  return s;
}

const isMain = import.meta.url === `file://${argv[1]}`;
if (isMain) {
  const i = argv.indexOf('--games');
  const games = i >= 0 ? Number(argv[i + 1]) : 100;
  console.log('strategy   avg weeks   min   max   lies caught');
  for (const [name, strat] of Object.entries(STRATEGIES)) {
    const weeks: number[] = []; let caught = 0;
    for (let g = 0; g < games; g++) {
      const s = runGame(strat, 1000 + g);
      weeks.push(Math.ceil((s.over?.day ?? s.day) / 7));
      caught += s.liesCaught;
    }
    const avg = weeks.reduce((a, b) => a + b, 0) / weeks.length;
    console.log(`${name.padEnd(10)} ${avg.toFixed(1).padStart(9)} ${String(Math.min(...weeks)).padStart(5)} ${String(Math.max(...weeks)).padStart(5)} ${(caught / games).toFixed(1).padStart(13)}`);
  }
}
