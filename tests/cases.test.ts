import { describe, expect, it } from 'vitest';
import { act, endDay, newGame, voters } from '../src/sim/game';
import { openCase, openCases } from '../src/sim/cases';

describe('cases', () => {
  it('what you see at night becomes a case the next morning', () => {
    const s = newGame({ seed: 3, population: 75 });
    let found = false;
    for (let d = 0; d < 10 && !found; d++) { endDay(s); found = openCases(s).length > 0; }
    expect(found).toBe(true);
  });

  it('treating a sick resident uses medicine and earns trust', () => {
    const s = newGame({ seed: 4 });
    const r = s.residents[0]!;
    const c = openCase(s, 'sickness', { district: r.district, who: [r.id] })!;
    const meds = s.resources.meds, trust = r.trust;
    act(s, { type: 'case', case: c.id, option: 'treat' });
    expect(s.resources.meds).toBe(meds - 3);
    expect(r.trust).toBeGreaterThan(trust);
    expect(c.resolved).toBe('treat');
  });

  it('an ignored case resolves on its own when it expires', () => {
    const s = newGame({ seed: 5 });
    const r = s.residents[1]!;
    const c = openCase(s, 'hungry', { district: r.district, who: [r.id] })!;
    for (let d = 0; d < 3; d++) endDay(s);
    expect(c.resolved).toBe('ignored');
  });

  it('a refused action costs no turns', () => {
    const s = newGame({ seed: 6 });
    s.resources.meds = 0;
    const r = s.residents[0]!;
    const c = openCase(s, 'sickness', { district: r.district, who: [r.id] })!;
    expect(() => act(s, { type: 'case', case: c.id, option: 'treat' })).toThrow('need.meds');
    expect(s.turnsLeft).toBe(8);
  });

  it('arrested rebels cannot vote', () => {
    const s = newGame({ seed: 7 });
    const r = s.residents.find((x) => x.age >= 16)!;
    r.rebel = true;
    const c = openCase(s, 'rebel', { district: r.district, who: [r.id] })!;
    act(s, { type: 'case', case: c.id, option: 'arrest' });
    expect(voters(s).includes(r)).toBe(false);
  });
});

describe('city actions', () => {
  it('a camera turns a blind spot into a watched district', () => {
    const s = newGame({ seed: 8 });
    s.scrap = 20;
    act(s, { type: 'installCamera', district: 'shacks' });
    expect(s.districts.find((d) => d.id === 'shacks')!.camera).toBe(true);
    expect(s.scrap).toBe(5);
  });

  it('putting everyone on the farms gives more food', () => {
    const a = newGame({ seed: 9 }), b = newGame({ seed: 9 });
    act(b, { type: 'focus', focus: 'farms' });
    endDay(a); endDay(b);
    expect(b.resources.food).toBeGreaterThan(a.resources.food);
  });

  it('putting everyone on the plants repairs them a little', () => {
    const s = newGame({ seed: 10 });
    const w = s.infra.waterworks;
    act(s, { type: 'focus', focus: 'plants' });
    endDay(s);
    expect(s.infra.waterworks).toBeGreaterThan(w - 0.01);
  });

  it('one public apology a week', () => {
    const s = newGame({ seed: 11 });
    act(s, { type: 'apologize' });
    expect(() => act(s, { type: 'apologize' })).toThrow('need.apologyWeek');
  });

  it('a poll gives a percentage', () => {
    const s = newGame({ seed: 12 });
    act(s, { type: 'poll' });
    expect(s.lastPoll!.pct).toBeGreaterThanOrEqual(0);
    expect(s.lastPoll!.pct).toBeLessThanOrEqual(100);
  });

  it('pregnant residents give birth to new residents', () => {
    const s = newGame({ seed: 13 });
    const m = s.residents.find((r) => r.age >= 18 && r.age <= 40)!;
    m.pregnant = true;
    const n = s.residents.length;
    for (let d = 0; d < 60 && m.pregnant && !s.over; d++) { for (const r of s.residents) r.trust = 80; endDay(s); }
    expect(s.residents.length).toBeGreaterThan(n);
  });
});
