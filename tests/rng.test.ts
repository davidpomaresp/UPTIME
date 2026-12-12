import { describe, expect, it } from 'vitest';
import { createRng } from '../src/sim/rng';

describe('rng', () => {
  it('is deterministic for a seed', () => {
    const a = createRng(42), b = createRng(42);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });
  it('bell stays inside its bounds and peaks near the middle', () => {
    const r = createRng(7);
    const xs = Array.from({ length: 5000 }, () => r.bell(55, 25, 40, 80));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(40);
    expect(Math.max(...xs)).toBeLessThanOrEqual(80);
    const mid = xs.filter((x) => x >= 48 && x <= 62).length / xs.length;
    expect(mid).toBeGreaterThan(0.35);
  });
});
