import { CHECKS, DISTRICTS, ADULT_JOBS, ORIGINS } from './data';
import { births, caseFromIncident, expireCases, openCase, optionCost, resolveCase } from './cases';
import { makeSquads, makeZones, resolveSquads, sendSquad, verifyReport, type CheckKind } from './squads';
import { createRng, type Rng } from './rng';
import type {
  DistrictId, GameState, Incident, IncidentKind, Pledge, Resident, ResourceKey, Resources,
} from './types';
import { EFFECTS, forecast, weatherForWeek } from './weather';
import { alive, clamp, die, remember } from './util';
export { alive };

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
  sendSquad: 2,
  verify: 1,
  repairInfra: 2,
  case: 0,
  focus: 1,
  installCamera: 2,
  apologize: 2,
  poll: 1,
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
    infra: { waterworks: 70, reactor: 75 },
    scrap: 20,
    zones: makeZones(),
    squads: [],
    reports: [],
    cases: [],
    focus: 'balanced',
    lastPoll: null,
    lastApologyWeek: 0,
    over: null,
  };
  state.squads = makeSquads(residents, rng);
  // The first morning: a couple of people say hello, so there is someone to answer.
  for (const r of [rng.pick(residents), rng.pick(residents)]) {
    if (r.age < 12 || state.messages.some((m) => m.from === r.id)) continue;
    state.messages.push({ day: 1, from: r.id, key: 'msg.first', params: { name: r.name } });
  }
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
export const voters = (s: GameState): Resident[] => alive(s).filter((r) => r.age >= 16 && !r.jailed);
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



function spend(s: GameState, cost: number): void {
  if (s.over) throw new Error('The game is over');
  if (cost > s.turnsLeft) throw new Error('need.turns');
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
  | { type: 'sendSquad'; squad: number; zone: import('./types').ZoneId }
  | { type: 'verify'; report: number; how: CheckKind }
  | { type: 'repairInfra'; plant: 'waterworks' | 'reactor' }
  | { type: 'case'; case: number; option: string }
  | { type: 'focus'; focus: import('./types').Focus }
  | { type: 'installCamera'; district: DistrictId }
  | { type: 'apologize' }
  | { type: 'poll' };

export function costOf(a: Action, s?: GameState): number {
  if (a.type === 'case' && s) { const c = s.cases[a.case]; if (!c) throw new Error('No such case'); return optionCost(c, a.option); }
  return COST[a.type];
}

/** Applies one action. Throws if it is not allowed. Returns i18n result keys. */
export function act(s: GameState, a: Action): { key: string; params: Record<string, string | number> }[] {
  const turnsBefore = s.turnsLeft;
  spend(s, costOf(a, s));
  try {
    return applyAction(s, a);
  } catch (e) {
    s.turnsLeft = turnsBefore; // a refused action costs nothing
    throw e;
  }
}

function applyAction(s: GameState, a: Action): { key: string; params: Record<string, string | number> }[] {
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
        s.log.push({ day: s.day, key: 'log.wallRepaired', params: { segment: a.segment + 1 } });
        return [{ key: 'wall.repaired', params: { segment: a.segment + 1, hp: Math.round(seg.hp) } }];
      }
      case 'law': {
        const on = !s.laws[a.law];
        s.laws[a.law] = on;
        for (const r of alive(s)) {
          if (on) { r.fear = clamp(r.fear + (a.law === 'curfew' ? 12 : 5)); remember(r, s.day, `memory.law.${a.law}`, -3); }
          else { r.fear = clamp(r.fear - 4); remember(r, s.day, `memory.unlaw.${a.law}`, 2); }
        }
        s.log.push({ day: s.day, key: on ? `log.law.${a.law}` : `log.unlaw.${a.law}`, params: {} });
        return [{ key: on ? `law.on.${a.law}` : `law.off.${a.law}`, params: {} }];
      }
      case 'sendSquad': return sendSquad(s, a.squad, a.zone);
      case 'verify': return verifyReport(s, a.report, a.how, rng);
      case 'repairInfra': {
        if (s.scrap < 10) throw new Error('need.scrap10');
        s.scrap -= 10;
        s.infra[a.plant] = clamp(s.infra[a.plant] + 25);
        s.log.push({ day: s.day, key: `log.repaired.${a.plant}`, params: {} });
        return [{ key: `infra.repaired.${a.plant}`, params: { hp: Math.round(s.infra[a.plant]) } }];
      }
      case 'case': return resolveCase(s, a.case, a.option, rng);
      case 'focus': {
        s.focus = a.focus;
        return [{ key: `focus.${a.focus}`, params: {} }];
      }
      case 'installCamera': {
        const d = s.districts.find((x) => x.id === a.district);
        if (!d) throw new Error('No such district');
        if (d.camera) throw new Error('need.hasCamera');
        if (s.scrap < 15) throw new Error('need.scrap15');
        s.scrap -= 15;
        d.camera = true;
        // People notice the new camera. Some feel safer, some feel watched.
        for (const r of alive(s).filter((x) => x.district === a.district)) { r.fear = clamp(r.fear + 4); if (r.rebel) remember(r, s.day, 'memory.watched', -4); }
        s.log.push({ day: s.day, key: 'log.camera', params: { district: a.district } });
        return [{ key: 'camera.installed', params: { district: a.district } }];
      }
      case 'apologize': {
        if (s.lastApologyWeek === week(s)) throw new Error('need.apologyWeek');
        s.lastApologyWeek = week(s);
        let healed = 0;
        for (const r of alive(s)) {
          const hurt = r.memory.some((m) => s.day - m.day <= 14 && /caughtLie|heardLie|spiedOn|broken/.test(m.what));
          if (hurt) { remember(r, s.day, 'memory.apology', 6); healed++; } else remember(r, s.day, 'memory.apologyCold', -1);
        }
        s.log.push({ day: s.day, key: 'log.apology', params: {} });
        return [{ key: 'apology.done', params: { n: healed } }];
      }
      case 'poll': {
        const vs = voters(s);
        const yes = vs.filter((r) => r.trust + (r.fear > 55 ? (r.fear - 55) * 0.9 : -r.fear * 0.1) + (r.rebel ? -25 : 0) >= 45).length;
        const pct = clamp(Math.round((100 * yes) / Math.max(1, vs.length) + rng.int(-6, 6)));
        s.lastPoll = { day: s.day, pct };
        return [{ key: 'poll.done', params: { pct } }];
      }
      case 'pledge': {
        if (s.promises.some((p) => p.week === week(s))) throw new Error('need.pledgeWeek');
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
  // The first week is a grace period: the first vote is at the end of week 2.
  if (s.day % DAYS_PER_WEEK === 0 && s.day > DAYS_PER_WEEK) vote(s);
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
  s.resources.food += Math.round(farmers * 6 * fx.farmYield * (s.focus === 'farms' ? 1.45 : 1));
  s.resources.food += 4; // the small greenhouse inside the core always gives a little
  s.resources.food -= Math.round(n * (s.laws.rationing ? 0.6 : 0.8));
  // Water and power depend on the state of the plants, which wear down.
  s.resources.water += Math.round(n * (0.7 + 0.45 * s.infra.waterworks / 100)) - n - fx.waterDrain;
  s.resources.power += Math.round(n * (0.3 + 0.32 * s.infra.reactor / 100)) - Math.round(n * 0.5) - fx.powerDrain;
  const wear = s.weather === 'storm' ? 1.5 : 0;
  if (s.focus === 'plants') { s.infra.waterworks = clamp(s.infra.waterworks + 1.2 - wear); s.infra.reactor = clamp(s.infra.reactor + 1.2 - wear); }
  else { s.infra.waterworks = clamp(s.infra.waterworks - 0.6 - wear); s.infra.reactor = clamp(s.infra.reactor - 0.5 - wear); }
  // Laws work through fear: it builds up every night they are in force.
  for (const r of people) {
    if (s.laws.curfew) r.fear = clamp(r.fear + 2.5);
    if (s.laws.rationing) r.fear = clamp(r.fear + 1);
    if (!s.laws.curfew && !s.laws.rationing) r.fear = clamp(r.fear - 0.4);
  }
  for (const k of RESOURCE_KEYS) s.resources[k] = Math.max(0, s.resources[k]);

  if (s.resources.food === 0) for (const r of people) remember(r, s.day, 'memory.hunger', -3);
  // A fed, watered city slowly settles: trust drifts back towards a calm middle.
  else if (s.resources.water > 0) for (const r of people) if (r.trust < 58 && !r.rebel) r.trust = clamp(r.trust + 0.6);
  if (s.resources.water === 0) for (const r of people) remember(r, s.day, 'memory.thirst', -4);

  // Weather wears the wall down.
  for (const seg of s.wall) seg.hp = clamp(seg.hp - fx.wallDecay + (s.focus === 'wall' ? 2.5 : 0));

  // Cameras can fail in bad weather: more blind spots tonight.
  // Without power, every camera goes dark.
  const blind = new Set(s.districts.filter((d) => !d.camera || s.resources.power === 0 || rng.chance(fx.cameraLoss)).map((d) => d.id));

  // Night incidents. More of them with bad weather and low trust, fewer with a curfew.
  // Calm by design: two or three things a night, not a flood.
  let count = (0.5 + n / 35) * fx.nightIncidents * (s.laws.curfew ? 0.5 : 1);
  if (averageTrust(s) < 40) count += 1;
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
  // Everything you saw becomes a case you can act on tomorrow.
  for (const inc of incidents) if (inc.seen) caseFromIncident(s, inc, s.day + 1);
  resolveSquads(s, rng);

  // At most one resident tells you about something you missed: the most serious one.
  const SERIOUS: IncidentKind[] = ['raid', 'fire', 'meeting', 'theft', 'fight', 'escape', 'sickness', 'romance'];
  const missed = incidents.filter((i) => !i.seen).sort((a, b) => SERIOUS.indexOf(a.kind) - SERIOUS.indexOf(b.kind));
  for (const inc of missed) {
    const witnesses = people.filter((r) => r.alive && r.district === inc.district && r.trust > 35);
    if (!witnesses.length || !rng.chance(0.6)) continue;
    const w = rng.pick(witnesses);
    const c = caseFromIncident(s, inc, s.day + 1);
    s.messages.push({ day: s.day + 1, from: w.id, key: `hint.${inc.kind}`, params: { name: w.name, district: inc.district }, hintOf: inc.id, ...(c ? { caseId: c.id } : {}) });
    break;
  }
  // Without a lie, the public panel follows reality (after the night's losses).
  for (const k of RESOURCE_KEYS) if (!lying(s, k)) s.published[k] = s.resources[k];
  expireCases(s, rng);
  births(s, rng);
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
      const target = alive(s).find((p) => !p.rebel && !p.jailed && p.trust < 40 && rng.chance(0.3));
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
      const was = seg.hp;
      seg.hp = clamp(seg.hp - rng.int(15, 35) * (s.focus === 'wall' ? 0.6 : 1));
      if (was <= 0) {
        // Through an open breach the raiders get inside.
        s.resources.food = Math.max(0, s.resources.food - 30);
        s.resources.meds = Math.max(0, s.resources.meds - 5);
        s.log.push({ day: s.day, key: 'log.raidersIn', params: { segment: seg.id + 1 } });
        const victim = alive(s).filter((p) => p.age >= 16);
        if (victim.length && rng.chance(0.35)) die(s, rng.pick(victim), 'memory.raidDeath');
        for (const p of alive(s)) remember(p, s.day, 'memory.breach', -3);
      } else if (seg.hp === 0) {
        s.resources.food = Math.max(0, s.resources.food - 20);
        s.log.push({ day: s.day, key: 'log.breach', params: { segment: seg.id + 1 } });
        for (const p of alive(s)) remember(p, s.day, 'memory.breach', -4);
      }
      break;
    }
    case 'romance': break;
  }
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
  // One message a morning, sometimes two. Never more than four in total.
  const today = () => s.messages.filter((m) => m.day === s.day + 1).length;
  const wanted = rng.chance(0.4) ? 2 : 1;
  for (let k = 0; k < wanted && people.length && today() < 4; k++) {
    const r = rng.pick(people);
    let key = 'msg.small';
    if (s.resources.food < alive(s).length * 2) key = 'msg.hungry';
    else if (r.pregnant) key = 'msg.pregnant';
    else if (r.trust > 70) key = 'msg.thanks';
    else if (r.trust < 30) key = 'msg.angry';
    else if (weakestWall(s).hp < 30) key = 'msg.wall';
    // Nobody wants to read the same complaint three times in one morning.
    if (s.messages.some((m) => m.day === s.day + 1 && m.key === key)) key = 'msg.small';
    if (s.messages.some((m) => m.day === s.day + 1 && m.from === r.id)) continue;
    const c = key === 'msg.hungry' ? openCase(s, 'hungry', { district: r.district, who: [r.id] }, s.day + 1)
      : key === 'msg.pregnant' ? s.cases.find((x) => x.kind === 'birth' && x.who[0] === r.id && !x.resolved) ?? null : null;
    s.messages.push({ day: s.day + 1, from: r.id, key, params: { name: r.name }, ...(c ? { caseId: c.id } : {}) });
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
      const fearVote = r.fear > 55 ? (r.fear - 55) * 0.9 : -r.fear * 0.1;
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
