import { CHECKS, DISTRICTS, ADULT_JOBS, ORIGINS } from './data';
import { createRng, type Rng } from './rng';
import type {
  DistrictId, GameState, Incident, IncidentKind, Pledge, Resident, ResourceKey, Resources,
} from './types';
import { EFFECTS, forecast, weatherForWeek } from './weather';

export const TURNS_PER_DAY = 8;
export const DAYS_PER_WEEK = 7;

/** What each action costs, in turns. Tuned by playing. */
export const COST = {
  watch: 1,
  reply: 1,
  readPrivate: 1,
  falsify: 1,
  correct: 1,
  repairWall: 2,
  scavenge: 3,
  law: 2,
  pledge: 0,
} as const;

export interface NewGameOptions {
  seed?: number;
  /** Starting population. Default: random 40..80, most likely 50..60. */
  population?: number;
}

const RESOURCE_KEYS: ResourceKey[] = ['food', 'water', 'power', 'meds'];

// ---------------------------------------------------------------- set-up

export function newGame(opts: NewGameOptions = {}): GameState {
  const seed = opts.seed ?? Math.floor(Math.random() * 2 ** 31);
  const rng = createRng(seed);
  const population = opts.population ?? rng.bell(55, 25, 40, 80);
  const residents = makeResidents(population, rng);
  const resources: Resources = { food: population * 7, water: population * 7, power: population * 5, meds: 60 };
  const state: GameState = {
    seed,
    rngState: 0,
    day: 1,
    turnsLeft: TURNS_PER_DAY,
    weather: weatherForWeek(1, rng),
    forecast: forecast(1, rng),
    resources,
    published: { ...resources },
    residents,
    districts: DISTRICTS.map(({ id, wealth, camera }) => ({ id, wealth, camera })),
    wall: Array.from({ length: 8 }, (_, id) => ({ id, hp: rng.int(55, 95) })),
    incidents: [],
    messages: [],
    promises: [],
    laws: { curfew: false, rationing: false },
    lies: { food: false, water: false, power: false, meds: false },
    log: [{ day: 1, key: 'log.boot', params: { n: population } }],
    liesCaught: 0,
    over: null,
  };
  state.rngState = rng.state();
  return state;
}

function makeResidents(n: number, rng: Rng): Resident[] {
  const homes = DISTRICTS.filter((d) => d.homes).map((d) => d.id);
  const origins = Object.keys(ORIGINS);
  const out: Resident[] = [];
  for (let id = 0; id < n; id++) {
    const origin = rng.pick(origins);
    const names = ORIGINS[origin] as { first: string[]; last: string[] };
    const age = rng.chance(0.2) ? rng.int(1, 15) : rng.chance(0.15) ? rng.int(65, 88) : rng.int(16, 64);
    const job = age < 16 ? 'child' : age >= 65 ? 'retired' : rng.pick(ADULT_JOBS);
    out.push({
      id,
      name: `${rng.pick(names.first)} ${rng.pick(names.last)}`,
      origin,
      age,
      job,
      district: rng.pick(homes),
      trust: rng.bell(55, 25, 15, 90),
      fear: rng.bell(20, 15, 0, 60),
      sharpness: Math.round(rng.next() * 100) / 100,
      rebel: rng.chance(0.08),
      pregnant: age >= 18 && age <= 42 && rng.chance(0.06),
      friends: [],
      memory: [],
      alive: true,
    });
  }
  // Friendships form more easily between neighbours and people of the same origin.
  for (const r of out) {
    while (r.friends.length < 3) {
      const other = rng.pick(out);
      if (other.id === r.id || r.friends.includes(other.id)) continue;
      const affinity = 0.15 + (other.district === r.district ? 0.4 : 0) + (other.origin === r.origin ? 0.3 : 0);
      if (rng.chance(affinity)) {
        r.friends.push(other.id);
        if (!other.friends.includes(r.id)) other.friends.push(r.id);
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- helpers

export const week = (s: GameState): number => Math.ceil(s.day / DAYS_PER_WEEK);
export const alive = (s: GameState): Resident[] => s.residents.filter((r) => r.alive);
export const voters = (s: GameState): Resident[] => alive(s).filter((r) => r.age >= 16);
export const weakestWall = (s: GameState) => s.wall.reduce((a, b) => (b.hp < a.hp ? b : a));
export const averageTrust = (s: GameState): number => {
  const v = voters(s);
  return v.length ? v.reduce((a, r) => a + r.trust, 0) / v.length : 0;
};

function withRng<T>(s: GameState, fn: (rng: Rng) => T): T {
  const rng = createRng(s.rngState);
  const out = fn(rng);
  s.rngState = rng.state();
  return out;
}

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));

function remember(r: Resident, day: number, what: string, delta: number): void {
  r.trust = clamp(r.trust + delta);
  r.memory.push({ day, what, delta });
  if (r.memory.length > 30) r.memory.shift();
}

function spend(s: GameState, cost: number): void {
  if (s.over) throw new Error('The game is over');
  if (cost > s.turnsLeft) throw new Error(`Not enough turns: needs ${cost}, has ${s.turnsLeft}`);
  s.turnsLeft -= cost;
}

// ---------------------------------------------------------------- actions

export type Action =
  | { type: 'watch'; district: DistrictId }
  | { type: 'reply'; resident: number }
  | { type: 'readPrivate'; resident: number }
  | { type: 'falsify'; resource: ResourceKey; value: number }
  | { type: 'correct'; resource: ResourceKey }
  | { type: 'repairWall'; segment: number }
  | { type: 'law'; law: 'curfew' | 'rationing' }
  | { type: 'pledge'; key: Pledge['key'] }
  | { type: 'scavenge' };

export function costOf(a: Action): number {
  return COST[a.type];
}

/** Applies one action. Throws if it is not allowed. Returns i18n result keys. */
export function act(s: GameState, a: Action): { key: string; params: Record<string, string | number> }[] {
  spend(s, costOf(a));
  return withRng(s, (rng) => {
    switch (a.type) {
      case 'watch': {
        const found = s.incidents.filter((i) => i.district === a.district && !i.seen && s.day - i.day <= 1);
        found.forEach((i) => { i.seen = true; });
        return found.length
          ? found.map((i) => ({ key: `incident.${i.kind}`, params: { district: i.district } }))
          : [{ key: 'watch.nothing', params: { district: a.district } }];
      }
      case 'reply': {
        const r = s.residents[a.resident];
        if (!r || !r.alive) throw new Error('No such resident');
        remember(r, s.day, 'memory.answered', rng.int(4, 8));
        return [{ key: 'reply.done', params: { name: r.name } }];
      }
      case 'readPrivate': {
        const r = s.residents[a.resident];
        if (!r || !r.alive) throw new Error('No such resident');
        const results: { key: string; params: Record<string, string | number> }[] = [];
        const rebels = r.friends.map((id) => s.residents[id]).filter((f): f is Resident => !!f && f.alive && f.rebel);
        results.push(rebels.length
          ? { key: 'private.rebels', params: { name: r.name, list: rebels.map((f) => f.name).join(', ') } }
          : { key: 'private.nothing', params: { name: r.name } });
        // Each read risks being noticed. If it is, the whole city trusts you less.
        if (rng.chance(0.06 + r.sharpness * 0.06)) {
          for (const v of alive(s)) remember(v, s.day, 'memory.spiedOn', -8);
          s.log.push({ day: s.day, key: 'log.spyingExposed', params: { name: r.name } });
          results.push({ key: 'private.exposed', params: { name: r.name } });
        }
        return results;
      }
      case 'falsify': {
        s.published[a.resource] = Math.max(0, Math.round(a.value));
        s.lies[a.resource] = true;
        return [{ key: 'falsify.done', params: { resource: a.resource, value: s.published[a.resource] } }];
      }
      case 'correct': {
        s.published[a.resource] = s.resources[a.resource];
        s.lies[a.resource] = false;
        s.log.push({ day: s.day, key: 'log.corrected', params: { resource: a.resource } });
        return [{ key: 'correct.done', params: { resource: a.resource } }];
      }
      case 'repairWall': {
        const seg = s.wall[a.segment];
        if (!seg) throw new Error('No such wall segment');
        seg.hp = clamp(seg.hp + 25);
        s.resources.food = Math.max(0, s.resources.food - 8); // workers away from the farms
        s.log.push({ day: s.day, key: 'log.wallRepaired', params: { segment: a.segment } });
        return [{ key: 'wall.repaired', params: { segment: a.segment, hp: seg.hp } }];
      }
      case 'law': {
        const on = !s.laws[a.law];
        s.laws[a.law] = on;
        for (const r of alive(s)) {
          if (on) { r.fear = clamp(r.fear + (a.law === 'curfew' ? 6 : 3)); remember(r, s.day, `memory.law.${a.law}`, -3); }
          else { r.fear = clamp(r.fear - 4); remember(r, s.day, `memory.unlaw.${a.law}`, 2); }
        }
        s.log.push({ day: s.day, key: on ? `log.law.${a.law}` : `log.unlaw.${a.law}`, params: {} });
        return [{ key: on ? `law.on.${a.law}` : `law.off.${a.law}`, params: {} }];
      }
      case 'scavenge': {
        // First version of squads: a few scavengers go out for the day.
        // Full squads (trust, filming, verifying their word) come in phase 2.
        const team = alive(s).filter((r) => r.job === 'scavenger' || r.job === 'guard');
        if (team.length < 2) throw new Error('Nobody to send outside');
        const risk = 0.06 + EFFECTS[s.weather].outsideRisk * 0.25;
        const food = Math.round(rng.int(10, 45) * (1 - EFFECTS[s.weather].outsideRisk));
        const meds = rng.chance(0.5) ? rng.int(2, 10) : 0;
        s.resources.food += food;
        s.resources.meds += meds;
        const out: { key: string; params: Record<string, string | number> }[] = [{ key: 'scavenge.done', params: { food, meds } }];
        if (rng.chance(risk)) {
          const lost = rng.pick(team);
          die(s, lost, 'memory.lostOutside');
          out.push({ key: 'scavenge.lost', params: { name: lost.name } });
        }
        return out;
      }
      case 'pledge': {
        if (s.promises.some((p) => p.week === week(s))) throw new Error('Only one pledge per week');
        s.promises.push({ key: a.key, week: week(s), kept: null });
        s.log.push({ day: s.day, key: 'log.pledge', params: { pledge: a.key } });
        return [{ key: 'pledge.done', params: { pledge: a.key } }];
      }
    }
  });
}

// ---------------------------------------------------------------- night

const KIND_WEIGHTS: [IncidentKind, number][] = [
  ['fight', 4], ['theft', 4], ['meeting', 2], ['sickness', 2], ['romance', 2], ['escape', 1], ['fire', 1], ['raid', 1],
];

function pickKind(rng: Rng): IncidentKind {
  const total = KIND_WEIGHTS.reduce((a, [, w]) => a + w, 0);
  let x = rng.next() * total;
  for (const [k, w] of KIND_WEIGHTS) { x -= w; if (x < 0) return k; }
  return 'fight';
}

/**
 * Ends the day: the night happens whether you watch or not.
 * Returns the incidents of the night (seen or not) for tests and bots.
 */
export function endDay(s: GameState): Incident[] {
  if (s.over) return [];
  const happened = withRng(s, (rng) => night(s, rng));
  if (s.day % DAYS_PER_WEEK === 0) vote(s);
  if (!s.over) {
    s.day += 1;
    s.turnsLeft = TURNS_PER_DAY;
    if ((s.day - 1) % DAYS_PER_WEEK === 0) {
      withRng(s, (rng) => {
        s.weather = weatherForWeek(week(s), rng);
        s.forecast = forecast(week(s), rng);
      });
    }
  }
  return happened;
}

function night(s: GameState, rng: Rng): Incident[] {
  const fx = EFFECTS[s.weather];
  const people = alive(s);
  const n = people.length;

  // Resources: produce and consume.
  const farmers = people.filter((r) => r.job === 'farmer').length;
  s.resources.food += Math.round(farmers * 6 * fx.farmYield);
  s.resources.food += 4; // the small greenhouse inside the core always gives a little
  s.resources.food -= Math.round(n * (s.laws.rationing ? 0.6 : 0.8));
  s.resources.water += Math.round(n * 0.9) - n - fx.waterDrain;
  s.resources.power += Math.round(n * 0.45) - Math.round(n * 0.5) - fx.powerDrain;
  for (const k of RESOURCE_KEYS) s.resources[k] = Math.max(0, s.resources[k]);

  if (s.resources.food === 0) for (const r of people) remember(r, s.day, 'memory.hunger', -3);
  // A fed, watered city slowly settles: trust drifts back towards a calm middle.
  else if (s.resources.water > 0) for (const r of people) if (r.trust < 58 && !r.rebel) r.trust = clamp(r.trust + 0.6);
  if (s.resources.water === 0) for (const r of people) remember(r, s.day, 'memory.thirst', -4);

  // Weather wears the wall down.
  for (const seg of s.wall) seg.hp = clamp(seg.hp - fx.wallDecay);

  // Cameras can fail in bad weather: more blind spots tonight.
  const blind = new Set(s.districts.filter((d) => !d.camera || rng.chance(fx.cameraLoss)).map((d) => d.id));

  // Night incidents. More of them with bad weather and low trust, fewer with a curfew.
  let count = (1 + n / 20) * fx.nightIncidents * (s.laws.curfew ? 0.5 : 1);
  if (averageTrust(s) < 40) count += 1.5;
  const incidents: Incident[] = [];
  for (let k = 0; k < Math.round(count + rng.next()); k++) {
    const kind = pickKind(rng);
    const blindIds = [...blind];
    const district: DistrictId = kind === 'meeting' && blindIds.length
      ? rng.pick(blindIds) as DistrictId
      : kind === 'raid' ? 'gate' : rng.pick(s.districts).id;
    const who = rng.chance(0.8) && people.length ? [rng.pick(people).id] : [];
    const inc: Incident = { id: s.incidents.length + incidents.length, day: s.day, kind, district, night: true, seen: !blind.has(district) && kind !== 'meeting', who };
    incidents.push(inc);
    applyIncident(s, inc, rng);
  }
  s.incidents.push(...incidents);

  // Residents tell you some of what you did not see.
  for (const inc of incidents.filter((i) => !i.seen)) {
    const witnesses = people.filter((r) => r.alive && r.district === inc.district && r.trust > 35);
    if (witnesses.length && rng.chance(0.55)) {
      const w = rng.pick(witnesses);
      s.messages.push({ day: s.day + 1, from: w.id, key: `hint.${inc.kind}`, params: { name: w.name, district: inc.district }, hintOf: inc.id });
    }
  }
  // Without a lie, the public panel follows reality (after the night's losses).
  for (const k of RESOURCE_KEYS) if (!lying(s, k)) s.published[k] = s.resources[k];
  dailyMessages(s, rng);
  catchLies(s, rng);
  checkEmpty(s);
  return incidents;
}

function applyIncident(s: GameState, inc: Incident, rng: Rng): void {
  const r = inc.who[0] !== undefined ? s.residents[inc.who[0]] : undefined;
  switch (inc.kind) {
    case 'theft': s.resources.food = Math.max(0, s.resources.food - rng.int(3, 10)); break;
    case 'fight': if (r) { r.trust = clamp(r.trust - 2); s.resources.meds = Math.max(0, s.resources.meds - 1); } break;
    case 'meeting': {
      // The resistance recruits among the unhappy.
      const target = alive(s).find((p) => !p.rebel && p.trust < 40 && rng.chance(0.3));
      if (target) target.rebel = true;
      break;
    }
    case 'sickness':
      if (s.resources.meds > 0) s.resources.meds = Math.max(0, s.resources.meds - 3);
      else if (r && (r.age > 65 || r.age < 5) && rng.chance(0.4)) die(s, r, 'memory.sickDeath');
      break;
    case 'escape': if (r && r.trust < 30) { r.alive = false; s.log.push({ day: s.day, key: 'log.escaped', params: { name: r.name } }); } break;
    case 'fire':
      s.resources.meds = Math.max(0, s.resources.meds - 4);
      for (const p of alive(s).filter((p) => p.district === inc.district)) remember(p, s.day, 'memory.fire', inc.seen ? 0 : -4);
      break;
    case 'raid': {
      const seg = weakestWall(s);
      seg.hp = clamp(seg.hp - rng.int(15, 35));
      if (seg.hp === 0) {
        s.resources.food = Math.max(0, s.resources.food - 40);
        s.log.push({ day: s.day, key: 'log.breach', params: { segment: seg.id } });
        for (const p of alive(s)) remember(p, s.day, 'memory.breach', -5);
      }
      break;
    }
    case 'romance': break;
  }
}

function die(s: GameState, r: Resident, why: string): void {
  r.alive = false;
  s.log.push({ day: s.day, key: 'log.death', params: { name: r.name } });
  // Grief turns into a grudge against the AI.
  for (const id of r.friends) { const f = s.residents[id]; if (f?.alive) remember(f, s.day, why, -6); }
}

export function lying(s: GameState, k: ResourceKey): boolean {
  return s.lies[k];
}

/**
 * The lie mechanic: every night, each resident whose job gives access to
 * a figure may check it. Bigger lies are caught more easily. A caught
 * lie hurts that resident's trust and spreads to their friends.
 */
function catchLies(s: GameState, rng: Rng): void {
  for (const k of RESOURCE_KEYS) {
    const real = s.resources[k];
    const shown = s.published[k];
    if (!s.lies[k] || real === shown) continue;
    const size = Math.abs(shown - real) / Math.max(real, 10);
    const checkers = alive(s).filter((r) => (CHECKS[k] ?? []).includes(r.job));
    for (const c of checkers) {
      if (!rng.chance(Math.min(0.6, size * 0.35 * (0.3 + c.sharpness)))) continue;
      remember(c, s.day, 'memory.caughtLie', -20);
      for (const id of c.friends) { const f = s.residents[id]; if (f?.alive) remember(f, s.day, 'memory.heardLie', -8); }
      s.liesCaught += 1;
      s.messages.push({ day: s.day + 1, from: c.id, key: 'msg.caughtLie', params: { name: c.name, resource: k, real, shown } });
      break; // one discovery per figure per night is enough
    }
  }
}

function dailyMessages(s: GameState, rng: Rng): void {
  const people = alive(s).filter((r) => r.age >= 12);
  for (let k = 0; k < 3 && people.length; k++) {
    const r = rng.pick(people);
    let key = 'msg.small';
    if (s.resources.food < alive(s).length * 2) key = 'msg.hungry';
    else if (r.pregnant) key = 'msg.pregnant';
    else if (r.trust > 70) key = 'msg.thanks';
    else if (r.trust < 30) key = 'msg.angry';
    else if (weakestWall(s).hp < 30) key = 'msg.wall';
    s.messages.push({ day: s.day + 1, from: r.id, key, params: { name: r.name } });
  }
}

function checkEmpty(s: GameState): void {
  if (voters(s).length === 0) s.over = { reason: 'empty', day: s.day, yes: 0, total: 0 };
}

// ---------------------------------------------------------------- vote

function judgePledges(s: GameState): void {
  for (const p of s.promises.filter((p) => p.kept === null && p.week < week(s))) {
    p.kept = p.key === 'promise.doubleRations' ? !s.laws.rationing && s.resources.food > 0
      : p.key === 'promise.fixWall' ? s.wall.every((w) => w.hp >= 60)
      : true;
    for (const r of alive(s)) remember(r, s.day, p.kept ? 'memory.kept' : 'memory.broken', p.kept ? 6 : -10);
    s.log.push({ day: s.day, key: p.kept ? 'log.pledgeKept' : 'log.pledgeBroken', params: { pledge: p.key } });
  }
}

/** Weekly vote. Trust earns votes; enough fear earns them too. */
export function vote(s: GameState): { yes: number; total: number } {
  judgePledges(s);
  const result = withRng(s, (rng) => {
    const vs = voters(s);
    let yes = 0;
    for (const r of vs) {
      const fearVote = r.fear > 60 ? (r.fear - 60) * 0.8 : -r.fear * 0.1;
      const score = r.trust + fearVote + (r.rebel ? -25 : 0) + rng.int(-10, 10);
      if (score >= 45) yes += 1;
    }
    return { yes, total: vs.length };
  });
  s.log.push({ day: s.day, key: 'log.vote', params: { yes: result.yes, total: result.total } });
  if (result.total === 0 || result.yes / result.total < 0.5) {
    s.over = { reason: 'vote', day: s.day, ...result };
  }
  return result;
}
