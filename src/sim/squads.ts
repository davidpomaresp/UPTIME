/**
 * Squads: the only way to see and use what lies outside the wall.
 *
 * A squad the AI trusts (70+) films the trip: the fog lifts over that zone
 * and the report is exactly what happened. Any other squad comes back with
 * only its word. It may hide part of the loot (under-report) or keep part
 * of it before the warehouse (skim). The AI can check: count the warehouse,
 * interrogate members separately, or read the squad's chat.
 */
import { SQUAD_NAMES, ZONES } from './data';
import type { Rng } from './rng';
import type { GameState, Resident, Squad, SquadReport, Zone, ZoneId } from './types';
import { alive, clamp, die, remember } from './util';
import { openCase } from './cases';
import { EFFECTS } from './weather';

export const FILM_TRUST = 70;
type Loot = { food: number; meds: number; scrap: number };
type Result = { key: string; params: Record<string, string | number> };

export function makeZones(): Zone[] {
  return ZONES.map((z) => ({ ...z, revealed: false }));
}

export function makeSquads(residents: Resident[], rng: Rng): Squad[] {
  const pool = residents.filter((r) => r.age >= 18 && r.age <= 58);
  const preferred = pool.filter((r) => r.job === 'scavenger' || r.job === 'guard');
  const rest = pool.filter((r) => !preferred.includes(r));
  const order = [...preferred, ...rest];
  const starts = [{ trust: 74, honesty: [0.85, 1] }, { trust: 48, honesty: [0.45, 0.95] }, { trust: 32, honesty: [0.25, 0.85] }];
  return SQUAD_NAMES.map((name, id) => {
    const members = order.splice(0, 3).map((r) => r.id);
    const st = starts[id]!;
    const lo = st.honesty[0]!, hi = st.honesty[1]!;
    return { id, name, members, trust: st.trust, honesty: lo + rng.next() * (hi - lo), outUntil: null, zone: null };
  });
}

export const filming = (q: Squad) => q.trust >= FILM_TRUST;
export const squadMembers = (s: GameState, q: Squad) => q.members.map((id) => s.residents[id]).filter((r): r is Resident => !!r && r.alive);

export function sendSquad(s: GameState, squadId: number, zoneId: ZoneId): Result[] {
  const q = s.squads[squadId];
  const z = s.zones.find((x) => x.id === zoneId);
  if (!q || !z) throw new Error('No such squad or zone');
  if (q.outUntil !== null) throw new Error('need.squadOut');
  if (squadMembers(s, q).length < 2) throw new Error('need.squadFew');
  q.outUntil = s.day + 1;
  q.zone = zoneId;
  return [{ key: filming(q) ? 'squad.sent.video' : 'squad.sent.word', params: { squad: q.name, zone: zoneId } }];
}

/** Runs at night: squads outside come back with what they found, or say they did. */
export function resolveSquads(s: GameState, rng: Rng): void {
  const fx = EFFECTS[s.weather];
  for (const q of s.squads) {
    if (q.outUntil === null || !q.zone) continue;
    const z = s.zones.find((x) => x.id === q.zone)!;
    const members = squadMembers(s, q);
    const share = (0.15 + rng.next() * 0.2) * (1 - fx.outsideRisk * 0.5);
    const real: Loot = { food: Math.round(z.food * share), meds: Math.round(z.meds * share), scrap: Math.round(z.scrap * share) };
    z.food -= real.food; z.meds -= real.meds; z.scrap -= real.scrap;
    const risk = z.danger * (1 + fx.outsideRisk);
    const lost: number[] = [];
    for (const m of members) if (rng.chance(risk * 0.3)) { lost.push(m.id); die(s, m, 'memory.lostOutside'); }

    const filmed = filming(q);
    let claimed: Loot = { ...real };
    let delivered: Loot = { ...real };
    if (filmed) {
      z.revealed = true;
    } else if (rng.chance(1 - q.honesty)) {
      const cut = 0.3 + rng.next() * 0.3;
      const less = (l: Loot): Loot => ({ food: Math.round(l.food * (1 - cut)), meds: Math.round(l.meds * (1 - cut)), scrap: Math.round(l.scrap * (1 - cut)) });
      if (rng.chance(0.5)) { claimed = less(real); delivered = claimed; } // they say they found less
      else delivered = less(real); // they say the truth but keep some before the warehouse
    }
    s.resources.food += delivered.food;
    s.resources.meds += delivered.meds;
    s.scrap += delivered.scrap;
    const report: SquadReport = { id: s.reports.length, day: s.day, squad: q.id, zone: q.zone, filmed, claimed, delivered, real, lost, verified: filmed ? true : null, checks: [] };
    s.reports.push(report);
    const leader = members.find((m) => m.alive) ?? members[0];
    s.messages.push({
      day: s.day + 1, from: leader?.id ?? -1,
      key: filmed ? 'report.video' : 'report.word',
      params: { squad: q.name, zone: q.zone, food: claimed.food, meds: claimed.meds, scrap: claimed.scrap, lost: lost.length, report: report.id },
    });
    // Trust grows slowly with each trip you do not question.
    if (!filmed) q.trust = clamp(q.trust + 2);
    q.outUntil = null;
    q.zone = null;
  }
}

export type CheckKind = 'count' | 'interrogate' | 'chat';

/** Checking a report. Each check costs a turn; the chat one can be noticed. */
export function verifyReport(s: GameState, reportId: number, how: CheckKind, rng: Rng): Result[] {
  const r = s.reports[reportId];
  if (!r) throw new Error('No such report');
  if (r.checks.includes(how)) throw new Error('need.checked');
  if (r.verified === false) throw new Error('That report was already caught');
  const q = s.squads[r.squad]!;
  r.checks.push(how);
  const hidUnder = r.claimed.food !== r.real.food || r.claimed.meds !== r.real.meds || r.claimed.scrap !== r.real.scrap;
  const skimmed = r.delivered.food !== r.claimed.food || r.delivered.meds !== r.claimed.meds || r.delivered.scrap !== r.claimed.scrap;
  const out: Result[] = [];
  const odds = how === 'count' ? (skimmed ? 0.9 : 0) : how === 'interrogate' ? (hidUnder || skimmed ? 0.45 : 0) : (hidUnder || skimmed ? 0.8 : 0);

  if (how === 'chat' && rng.chance(0.15)) {
    for (const m of squadMembers(s, q)) { remember(m, s.day, 'memory.spiedOn', -12); m.fear = clamp(m.fear + 5); }
    s.log.push({ day: s.day, key: 'log.squadSpied', params: { squad: q.name } });
    out.push({ key: 'check.noticed', params: { squad: q.name } });
  }

  if (rng.chance(odds)) {
    r.verified = false;
    q.trust = clamp(q.trust - 25);
    q.honesty = Math.min(1, q.honesty + 0.15); // being caught scares them straight, for a while
    const back = { food: Math.round((r.real.food - r.delivered.food) / 2), meds: Math.round((r.real.meds - r.delivered.meds) / 2), scrap: Math.round((r.real.scrap - r.delivered.scrap) / 2) };
    s.resources.food += back.food; s.resources.meds += back.meds; s.scrap += back.scrap;
    s.log.push({ day: s.day, key: 'log.squadCaught', params: { squad: q.name } });
    openCase(s, 'squadLie', { district: 'gate', who: q.members.slice(0, 1), squad: q.id });
    out.push({ key: `check.caught.${how}`, params: { squad: q.name, food: back.food, meds: back.meds } });
    return out;
  }
  out.push({ key: `check.clean.${how}`, params: { squad: q.name } });
  if (r.checks.length >= 2 && r.verified === null) {
    r.verified = true;
    q.trust = clamp(q.trust + 8);
    out.push({ key: 'check.trusted', params: { squad: q.name, trust: Math.round(q.trust) } });
  }
  return out;
}

export const squadsHome = (s: GameState) => s.squads.filter((q) => q.outUntil === null && squadMembers(s, q).length >= 2);
export const unverified = (s: GameState) => s.reports.filter((r) => r.verified === null);
export { alive };
