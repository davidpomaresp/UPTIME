import { describe, expect, it } from 'vitest';
import { act, endDay, newGame } from '../src/sim/game';
import { FILM_TRUST } from '../src/sim/squads';

describe('squads', () => {
  it('starts with three squads of people old enough to go out', () => {
    const s = newGame({ seed: 1 });
    expect(s.squads).toHaveLength(3);
    for (const q of s.squads) for (const id of q.members) expect(s.residents[id]!.age).toBeGreaterThanOrEqual(18);
  });

  it('a trusted squad films: the fog lifts and the report is true', () => {
    const s = newGame({ seed: 2 });
    const q = s.squads.find((x) => x.trust >= FILM_TRUST)!;
    act(s, { type: 'sendSquad', squad: q.id, zone: 'farmstead' });
    endDay(s);
    expect(s.zones.find((z) => z.id === 'farmstead')!.revealed).toBe(true);
    const r = s.reports.at(-1)!;
    expect(r.filmed).toBe(true);
    expect(r.claimed).toEqual(r.real);
    expect(r.delivered).toEqual(r.real);
  });

  it('an untrusted squad does not lift the fog', () => {
    const s = newGame({ seed: 3 });
    const q = s.squads.find((x) => x.trust < FILM_TRUST)!;
    act(s, { type: 'sendSquad', squad: q.id, zone: 'mall' });
    endDay(s);
    expect(s.zones.find((z) => z.id === 'mall')!.revealed).toBe(false);
    expect(s.reports.at(-1)!.verified).toBeNull();
  });

  it('a squad cannot go out twice at once', () => {
    const s = newGame({ seed: 4 });
    act(s, { type: 'sendSquad', squad: 0, zone: 'mall' });
    expect(() => act(s, { type: 'sendSquad', squad: 0, zone: 'clinic' })).toThrow();
  });

  it('dishonest squads get caught by checks, sooner or later', () => {
    let caught = 0;
    for (let seed = 0; seed < 40; seed++) {
      const s = newGame({ seed });
      const q = s.squads[2]!;
      q.honesty = 0; // always lies
      act(s, { type: 'sendSquad', squad: q.id, zone: 'depot' });
      endDay(s);
      const r = s.reports.at(-1);
      if (!r || r.filmed) continue;
      act(s, { type: 'verify', report: r.id, how: 'count' });
      if (r.verified !== false) act(s, { type: 'verify', report: r.id, how: 'chat' });
      if (r.verified === false) caught++;
    }
    expect(caught).toBeGreaterThan(20);
  });

  it('two clean checks raise trust in an honest squad', () => {
    const s = newGame({ seed: 6 });
    const q = s.squads[1]!;
    q.honesty = 1;
    const before = q.trust;
    act(s, { type: 'sendSquad', squad: q.id, zone: 'suburbs' });
    endDay(s);
    const r = s.reports.at(-1)!;
    act(s, { type: 'verify', report: r.id, how: 'count' });
    act(s, { type: 'verify', report: r.id, how: 'interrogate' });
    expect(r.verified).toBe(true);
    expect(q.trust).toBeGreaterThan(before);
  });
});

describe('plants', () => {
  it('repairing a plant uses spare parts', () => {
    const s = newGame({ seed: 7 });
    const before = s.infra.waterworks;
    act(s, { type: 'repairInfra', plant: 'waterworks' });
    expect(s.infra.waterworks).toBeGreaterThan(before);
    expect(s.scrap).toBe(10);
    act(s, { type: 'repairInfra', plant: 'reactor' });
    s.turnsLeft = 8;
    expect(() => act(s, { type: 'repairInfra', plant: 'reactor' })).toThrow();
  });

  it('plants wear down every day', () => {
    const s = newGame({ seed: 8 });
    const w = s.infra.waterworks;
    endDay(s);
    expect(s.infra.waterworks).toBeLessThan(w);
  });
});

describe('laws', () => {
  it('fear builds up while a curfew is in force', () => {
    const s = newGame({ seed: 9 });
    act(s, { type: 'law', law: 'curfew' });
    const f0 = s.residents[0]!.fear;
    for (let i = 0; i < 3; i++) endDay(s);
    expect(s.residents[0]!.fear).toBeGreaterThan(f0);
  });
});
