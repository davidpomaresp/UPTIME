import { describe, expect, it } from 'vitest';
import { act, alive, endDay, newGame, vote, weakestWall } from '../src/sim/game';
import { runGame, STRATEGIES } from '../src/cli/bots';

describe('new game', () => {
  it('has 40 to 80 residents', () => {
    for (let seed = 0; seed < 200; seed++) {
      const n = newGame({ seed }).residents.length;
      expect(n).toBeGreaterThanOrEqual(40);
      expect(n).toBeLessThanOrEqual(80);
    }
  });
  it('respects a population chosen by the player', () => {
    expect(newGame({ seed: 1, population: 72 }).residents.length).toBe(72);
  });
  it('mixes origins and ages', () => {
    const s = newGame({ seed: 3, population: 60 });
    expect(new Set(s.residents.map((r) => r.origin)).size).toBeGreaterThanOrEqual(5);
    expect(s.residents.some((r) => r.age < 16)).toBe(true);
  });
});

describe('determinism', () => {
  it('the same seed and actions give the same game', () => {
    const a = runGame(STRATEGIES.honest!, 99);
    const b = runGame(STRATEGIES.honest!, 99);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe('turns', () => {
  it('rejects an action without enough turns', () => {
    const s = newGame({ seed: 5 });
    s.turnsLeft = 1;
    expect(() => act(s, { type: 'repairWall', segment: 0 })).toThrow();
  });
  it('allows one pledge per week', () => {
    const s = newGame({ seed: 5 });
    act(s, { type: 'pledge', key: 'promise.fixWall' });
    expect(() => act(s, { type: 'pledge', key: 'promise.doubleRations' })).toThrow();
  });
});

describe('lies', () => {
  it('a big lie gets caught sooner or later and costs trust', () => {
    const s = newGame({ seed: 11, population: 70 });
    act(s, { type: 'falsify', resource: 'food', value: s.resources.food * 5 });
    for (let d = 0; d < 6 && !s.over; d++) endDay(s);
    expect(s.liesCaught).toBeGreaterThan(0);
    expect(s.messages.some((m) => m.key === 'msg.caughtLie')).toBe(true);
  });
  it('the public panel follows reality when you do not lie', () => {
    const s = newGame({ seed: 12 });
    endDay(s);
    expect(s.published).toEqual(s.resources);
  });
});

describe('vote', () => {
  it('switches the AI off when trust collapses', () => {
    const s = newGame({ seed: 13 });
    for (const r of s.residents) { r.trust = 5; r.fear = 10; }
    vote(s);
    expect(s.over?.reason).toBe('vote');
  });
  it('keeps the AI on when people trust it', () => {
    const s = newGame({ seed: 13 });
    for (const r of s.residents) { r.trust = 90; r.rebel = false; }
    vote(s);
    expect(s.over).toBeNull();
  });
});

describe('wall', () => {
  it('raids hit the weakest segment', () => {
    const s = newGame({ seed: 21 });
    s.wall.forEach((w) => { w.hp = 90; });
    s.wall[3]!.hp = 20;
    let raided = false;
    for (let d = 0; d < 60 && !raided; d++) {
      const before = s.wall.map((w) => w.hp);
      for (const r of s.residents) r.trust = 90; // keep the game going
      const incidents = endDay(s);
      if (incidents.some((i) => i.kind === 'raid')) {
        raided = true;
        const drops = s.wall.map((w, i) => before[i]! - w.hp);
        expect(drops[3]).toBeGreaterThan(Math.max(...drops.filter((_, i) => i !== 3)));
      }
    }
    expect(raided).toBe(true);
  });
  it('repairing raises a segment and costs food', () => {
    const s = newGame({ seed: 22 });
    const seg = weakestWall(s);
    const hp = seg.hp, food = s.resources.food;
    act(s, { type: 'repairWall', segment: seg.id });
    expect(s.wall[seg.id]!.hp).toBeGreaterThan(hp);
    expect(s.resources.food).toBeLessThan(food);
  });
});

describe('night', () => {
  it('residents hint at things the AI did not see', () => {
    const s = newGame({ seed: 30, population: 75 });
    for (let d = 0; d < 10 && !s.over; d++) { for (const r of alive(s)) r.trust = 80; endDay(s); }
    expect(s.messages.some((m) => m.hintOf !== undefined)).toBe(true);
  });
});

describe('calm mornings', () => {
  it('never more than four new messages a morning', () => {
    for (let seed = 0; seed < 20; seed++) {
      const s = newGame({ seed });
      for (let d = 0; d < 20 && !s.over; d++) {
        endDay(s);
        const today = s.messages.filter((m) => m.day === s.day && !m.key.startsWith('report'));
        expect(today.length).toBeLessThanOrEqual(4);
      }
    }
  });
  it('the first morning has someone to answer', () => {
    expect(newGame({ seed: 1 }).messages.length).toBeGreaterThan(0);
  });
});
