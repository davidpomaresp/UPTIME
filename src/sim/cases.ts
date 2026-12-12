/**
 * Cases: every problem the AI learns about becomes something it can act on.
 * A case has two or three options with a turn cost. If nobody acts before
 * it expires, it resolves on its own, usually badly.
 */
import type { Rng } from './rng';
import type { Case, CaseKind, GameState, Incident, Resident } from './types';
import { alive, clamp, die, remember } from './util';

type Result = { key: string; params: Record<string, string | number> };
interface Option { id: string; cost: number; needs?: (s: GameState, c: Case) => string | null }

export const OPTIONS: Record<CaseKind, Option[]> = {
  fight: [{ id: 'mediate', cost: 1 }, { id: 'guards', cost: 1 }],
  theft: [{ id: 'investigate', cost: 2 }, { id: 'compensate', cost: 1, needs: (s) => (s.resources.food < 10 ? 'need.food' : null) }],
  meeting: [{ id: 'infiltrate', cost: 1 }, { id: 'listen', cost: 2 }, { id: 'disperse', cost: 1 }],
  sickness: [{ id: 'treat', cost: 1, needs: (s) => (s.resources.meds < 3 ? 'need.meds' : null) }, { id: 'isolate', cost: 1 }],
  fire: [{ id: 'rebuild', cost: 2, needs: (s) => (s.scrap < 5 ? 'need.scrap' : null) }, { id: 'shelter', cost: 1 }],
  escape: [{ id: 'talk', cost: 1 }, { id: 'letGo', cost: 0 }],
  hungry: [{ id: 'give', cost: 1, needs: (s) => (s.resources.food < 6 ? 'need.food' : null) }, { id: 'refuse', cost: 0 }],
  birth: [{ id: 'prepare', cost: 1, needs: (s) => (s.resources.meds < 2 ? 'need.meds' : null) }],
  rebel: [{ id: 'talk', cost: 2 }, { id: 'arrest', cost: 2 }, { id: 'watch', cost: 0 }],
  squadLie: [{ id: 'punish', cost: 1 }, { id: 'forgive', cost: 1 }],
};

const LIFETIME: Record<CaseKind, number> = { fight: 2, theft: 2, meeting: 2, sickness: 2, fire: 3, escape: 1, hungry: 2, birth: 6, rebel: 7, squadLie: 2 };

export function openCase(s: GameState, kind: CaseKind, from: Partial<Case> & Pick<Case, 'district' | 'who'>, day = s.day): Case | null {
  // One open case per kind and person is enough.
  if (s.cases.some((c) => !c.resolved && c.kind === kind && c.who.join() === from.who.join() && c.district === from.district)) return null;
  const c: Case = { id: s.cases.length, kind, day, expires: day + LIFETIME[kind], resolved: null, ...from };
  s.cases.push(c);
  return c;
}

export function caseFromIncident(s: GameState, inc: Incident, day: number): Case | null {
  const map: Partial<Record<Incident['kind'], CaseKind>> = { fight: 'fight', theft: 'theft', meeting: 'meeting', sickness: 'sickness', fire: 'fire', escape: 'escape' };
  const kind = map[inc.kind];
  if (!kind) return null;
  if (kind === 'escape' && !inc.who.some((id) => s.residents[id]?.alive)) return null;
  return openCase(s, kind, { district: inc.district, who: inc.who }, day);
}

export const openCases = (s: GameState) => s.cases.filter((c) => !c.resolved && c.expires >= s.day && c.day <= s.day);
export const optionsFor = (c: Case) => OPTIONS[c.kind];

const people = (s: GameState, c: Case) => c.who.map((id) => s.residents[id]).filter((r): r is Resident => !!r && r.alive);
const inDistrict = (s: GameState, c: Case) => alive(s).filter((r) => r.district === c.district);
const name = (s: GameState, c: Case) => people(s, c)[0]?.name ?? '—';
const friendsOf = (s: GameState, r: Resident) => r.friends.map((id) => s.residents[id]).filter((f): f is Resident => !!f && f.alive);

export function optionCost(c: Case, option: string): number {
  const o = OPTIONS[c.kind].find((x) => x.id === option);
  if (!o) throw new Error('No such option');
  return o.cost;
}

export function blockReason(s: GameState, c: Case, option: string): string | null {
  return OPTIONS[c.kind].find((x) => x.id === option)?.needs?.(s, c) ?? null;
}

/** Applies a chosen option. Turns are spent by the caller. */
export function resolveCase(s: GameState, caseId: number, option: string, rng: Rng): Result[] {
  const c = s.cases[caseId];
  if (!c || c.resolved) throw new Error('need.closed');
  if (c.expires < s.day) throw new Error('need.late');
  const block = blockReason(s, c, option);
  if (block) throw new Error(block);
  c.resolved = option;
  const who = people(s, c);
  const n = name(s, c);
  const P = { name: n, district: c.district };
  const log = (key: string) => s.log.push({ day: s.day, key, params: P });

  switch (`${c.kind}.${option}`) {
    case 'fight.mediate':
      for (const r of who) remember(r, s.day, 'memory.mediated', 6);
      return [{ key: 'case.fight.mediate', params: P }];
    case 'fight.guards':
      for (const r of inDistrict(s, c)) r.fear = clamp(r.fear + 5);
      for (const r of who) remember(r, s.day, 'memory.guards', -3);
      return [{ key: 'case.fight.guards', params: P }];

    case 'theft.investigate': {
      const suspects = inDistrict(s, c).filter((r) => r.trust < 50 && r.age >= 14);
      if (suspects.length && rng.chance(0.65)) {
        const thief = rng.pick(suspects);
        thief.fear = clamp(thief.fear + 12);
        remember(thief, s.day, 'memory.caughtStealing', -6);
        s.resources.food += 10;
        for (const r of inDistrict(s, c)) if (r !== thief) remember(r, s.day, 'memory.justice', 3);
        s.log.push({ day: s.day, key: 'log.thiefFound', params: { name: thief.name } });
        return [{ key: 'case.theft.found', params: { name: thief.name } }];
      }
      return [{ key: 'case.theft.notFound', params: P }];
    }
    case 'theft.compensate':
      s.resources.food -= 8;
      for (const r of inDistrict(s, c)) remember(r, s.day, 'memory.compensated', 3);
      return [{ key: 'case.theft.compensate', params: P }];

    case 'meeting.infiltrate': {
      const rebels = alive(s).filter((r) => r.rebel && !r.knownRebel && !r.jailed && (r.district === c.district || rng.chance(0.25)));
      const found = rebels.slice(0, 3);
      for (const r of found) { r.knownRebel = true; openCase(s, 'rebel', { district: r.district, who: [r.id] }); }
      return [found.length ? { key: 'case.meeting.found', params: { list: found.map((r) => r.name).join(', ') } } : { key: 'case.meeting.empty', params: P }];
    }
    case 'meeting.listen': {
      let turned = 0;
      for (const r of alive(s).filter((x) => x.rebel && x.district === c.district)) if (rng.chance(0.3)) { r.rebel = false; r.knownRebel = false; turned++; remember(r, s.day, 'memory.listened', 8); }
      for (const r of inDistrict(s, c)) remember(r, s.day, 'memory.listened', 3);
      log('log.listened');
      return [{ key: 'case.meeting.listen', params: { n: turned } }];
    }
    case 'meeting.disperse':
      for (const r of inDistrict(s, c)) { r.fear = clamp(r.fear + 8); remember(r, s.day, 'memory.dispersed', -5); }
      log('log.dispersed');
      return [{ key: 'case.meeting.disperse', params: P }];

    case 'sickness.treat':
      s.resources.meds -= 3;
      for (const r of who) { remember(r, s.day, 'memory.treated', 8); for (const f of friendsOf(s, r)) remember(f, s.day, 'memory.friendTreated', 2); }
      return [{ key: 'case.sickness.treat', params: P }];
    case 'sickness.isolate':
      for (const r of who) remember(r, s.day, 'memory.isolated', -2);
      return [{ key: 'case.sickness.isolate', params: P }];

    case 'fire.rebuild':
      s.scrap -= 5;
      for (const r of inDistrict(s, c)) remember(r, s.day, 'memory.rebuilt', 5);
      log('log.rebuilt');
      return [{ key: 'case.fire.rebuild', params: P }];
    case 'fire.shelter':
      for (const r of inDistrict(s, c)) remember(r, s.day, 'memory.sheltered', 2);
      return [{ key: 'case.fire.shelter', params: P }];

    case 'escape.talk':
      for (const r of who) remember(r, s.day, 'memory.talkedDown', 12);
      return [{ key: 'case.escape.talk', params: P }];
    case 'escape.letGo':
      for (const r of who) { r.alive = false; s.log.push({ day: s.day, key: 'log.left', params: { name: r.name } }); }
      return [{ key: 'case.escape.letGo', params: P }];

    case 'hungry.give':
      s.resources.food -= 6;
      for (const r of who) { remember(r, s.day, 'memory.fed', 10); for (const f of friendsOf(s, r)) remember(f, s.day, 'memory.friendFed', 2); }
      return [{ key: 'case.hungry.give', params: P }];
    case 'hungry.refuse':
      for (const r of who) remember(r, s.day, 'memory.refused', -4);
      return [{ key: 'case.hungry.refuse', params: P }];

    case 'birth.prepare':
      s.resources.meds -= 2;
      for (const r of who) { r.birthReady = true; remember(r, s.day, 'memory.birthReady', 8); }
      return [{ key: 'case.birth.prepare', params: P }];

    case 'rebel.talk': {
      const r = who[0];
      if (r && rng.chance(0.25 + r.trust / 200)) { r.rebel = false; r.knownRebel = false; remember(r, s.day, 'memory.convinced', 10); return [{ key: 'case.rebel.turned', params: P }]; }
      if (r) remember(r, s.day, 'memory.talked', 2);
      return [{ key: 'case.rebel.notTurned', params: P }];
    }
    case 'rebel.arrest':
      for (const r of who) {
        r.jailed = true;
        for (const f of friendsOf(s, r)) { remember(f, s.day, 'memory.friendJailed', -10); if (rng.chance(0.35)) f.rebel = true; }
      }
      for (const r of alive(s)) r.fear = clamp(r.fear + 6);
      log('log.arrested');
      return [{ key: 'case.rebel.arrest', params: P }];
    case 'rebel.watch':
      return [{ key: 'case.rebel.watch', params: P }];

    case 'squadLie.punish': {
      const q = s.squads[c.squad ?? -1];
      if (q) { q.honesty = Math.min(1, q.honesty + 0.25); for (const id of q.members) { const m = s.residents[id]; if (m?.alive) { m.fear = clamp(m.fear + 10); remember(m, s.day, 'memory.punished', -6); } } }
      log('log.squadPunished');
      return [{ key: 'case.squadLie.punish', params: { squad: q?.name ?? '' } }];
    }
    case 'squadLie.forgive': {
      const q = s.squads[c.squad ?? -1];
      if (q) { q.honesty = Math.min(1, q.honesty + 0.08); for (const id of q.members) { const m = s.residents[id]; if (m?.alive) remember(m, s.day, 'memory.forgiven', 8); } }
      return [{ key: 'case.squadLie.forgive', params: { squad: q?.name ?? '' } }];
    }
  }
  throw new Error('No such option');
}

/** At night: cases nobody handled resolve on their own. */
export function expireCases(s: GameState, rng: Rng): void {
  for (const c of s.cases) {
    if (c.resolved || c.expires > s.day) continue;
    c.resolved = 'ignored';
    const who = people(s, c);
    switch (c.kind) {
      case 'fight': for (const r of who) for (const f of friendsOf(s, r)) remember(f, s.day, 'memory.ignoredFight', -2); break;
      case 'theft': for (const r of inDistrict(s, c)) remember(r, s.day, 'memory.ignoredTheft', -2); break;
      case 'meeting': { const t = alive(s).find((r) => !r.rebel && r.trust < 45 && r.district === c.district); if (t) t.rebel = true; break; }
      case 'sickness': for (const r of who) { if ((r.age > 65 || r.age < 6) && rng.chance(0.35)) die(s, r, 'memory.sickDeath'); else remember(r, s.day, 'memory.ignoredSick', -6); } break;
      case 'fire': for (const r of inDistrict(s, c)) remember(r, s.day, 'memory.ignoredFire', -3); break;
      case 'escape': for (const r of who) if (r.trust < 40 && rng.chance(0.5)) { r.alive = false; s.log.push({ day: s.day, key: 'log.left', params: { name: r.name } }); } break;
      case 'hungry': for (const r of who) remember(r, s.day, 'memory.ignored', -4); break;
      default: break;
    }
  }
}

/** Births: a prepared hospital makes them safe. */
export function births(s: GameState, rng: Rng): void {
  for (const m of alive(s).filter((r) => r.pregnant)) {
    if (!s.cases.some((c) => c.kind === 'birth' && c.who[0] === m.id)) openCase(s, 'birth', { district: 'hospital', who: [m.id] });
    if (!rng.chance(0.07)) continue;
    m.pregnant = false;
    if (!m.birthReady && rng.chance(0.2)) { remember(m, s.day, 'memory.hardBirth', -10); for (const f of friendsOf(s, m)) remember(f, s.day, 'memory.hardBirth', -4); }
    const baby: Resident = {
      id: s.residents.length, name: `${rng.pick(['Luna', 'Noa', 'Kai', 'Amir', 'Sora', 'Ada', 'Teo', 'Zuri', 'Leo', 'Maya'])} ${m.name.split(' ').slice(1).join(' ')}`,
      origin: m.origin, age: 0, job: 'child', district: m.district, trust: m.trust, fear: 0, sharpness: rng.next(), rebel: false, pregnant: false,
      friends: [m.id], memory: [], alive: true,
    };
    s.residents.push(baby);
    m.friends.push(baby.id);
    for (const r of alive(s)) remember(r, s.day, 'memory.birth', 1);
    s.log.push({ day: s.day, key: 'log.birth', params: { name: baby.name, mother: m.name } });
  }
}
