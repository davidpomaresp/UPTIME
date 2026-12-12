/**
 * World primitives and the two projections (isometric and top-down).
 * The city is described once in world units (tiles, height) and drawn
 * either way, so the toggle never needs a second set of art.
 */
import type { Graphics } from 'pixi.js';

export type View = 'iso' | 'top';
export type Pt = [number, number];

export type Prim =
  | { k: 'ground'; pts: Pt[]; color: number; alpha?: number; line?: number }
  | { k: 'box'; x: number; y: number; w: number; d: number; h: number; color: number; roof?: 'flat' | 'gable' | 'saw' | 'dome'; roofColor?: number; windows?: number; accent?: number }
  | { k: 'cyl'; x: number; y: number; r: number; h: number; color: number; top?: number; ring?: number }
  | { k: 'tree'; x: number; y: number; r: number; color: number }
  | { k: 'tent'; x: number; y: number; w: number; d: number; h: number; color: number }
  | { k: 'pole'; x: number; y: number; h: number; color: number; light?: number };

export const ISO = { tw: 16, th: 8, tz: 11 };
export const TOP = { t: 14 };

export function project(view: View, x: number, y: number, z = 0): Pt {
  if (view === 'iso') return [(x - y) * ISO.tw, (x + y) * ISO.th - z * ISO.tz];
  return [x * TOP.t, y * TOP.t];
}

/** Painter's order: far things first. */
export function depth(p: Prim): number {
  switch (p.k) {
    case 'ground': return -1e6;
    case 'box': case 'tent': return p.x + p.w + p.y + p.d;
    case 'cyl': case 'tree': return p.x + p.y + (p.k === 'cyl' ? p.r * 2 : p.r);
    case 'pole': return p.x + p.y + 0.1;
  }
}

export function shade(c: number, f: number): number {
  const r = Math.min(255, Math.max(0, Math.round(((c >> 16) & 255) * f)));
  const g = Math.min(255, Math.max(0, Math.round(((c >> 8) & 255) * f)));
  const b = Math.min(255, Math.max(0, Math.round((c & 255) * f)));
  return (r << 16) | (g << 8) | b;
}

const flat = (pts: Pt[]) => pts.flatMap((p) => p);

export function drawPrim(g: Graphics, view: View, p: Prim, glow?: Graphics): void {
  const P = (x: number, y: number, z = 0) => project(view, x, y, z);
  switch (p.k) {
    case 'ground': {
      g.poly(flat(p.pts.map(([x, y]) => P(x, y)))).fill({ color: p.color, alpha: p.alpha ?? 1 });
      if (p.line !== undefined) g.stroke({ width: 1, color: p.line, alpha: 0.5 });
      return;
    }
    case 'box': return view === 'iso' ? isoBox(g, p, P, glow) : topBox(g, p, P);
    case 'cyl': {
      if (view === 'iso') {
        const [cx, cy] = P(p.x, p.y, 0);
        const [, ty] = P(p.x, p.y, p.h);
        const rx = p.r * ISO.tw * 1.41, ry = p.r * ISO.th * 1.41;
        g.rect(cx - rx, ty, rx * 2, cy - ty).fill(shade(p.color, 0.8));
        g.ellipse(cx, cy, rx, ry).fill(shade(p.color, 0.7));
        g.rect(cx - rx, ty, rx, cy - ty).fill(shade(p.color, 0.92));
        g.ellipse(cx, ty, rx, ry).fill(p.top ?? shade(p.color, 1.15));
        if (p.ring) g.ellipse(cx, ty + (cy - ty) * 0.35, rx, ry).stroke({ width: 1.5, color: p.ring, alpha: 0.9 });
      } else {
        const [cx, cy] = P(p.x, p.y);
        g.circle(cx + p.h * 1.2, cy + p.h * 1.2, p.r * TOP.t).fill({ color: 0x000000, alpha: 0.25 });
        g.circle(cx, cy, p.r * TOP.t).fill(p.top ?? shade(p.color, 1.1));
        if (p.ring) g.circle(cx, cy, p.r * TOP.t * 0.6).stroke({ width: 1.5, color: p.ring });
      }
      return;
    }
    case 'tree': {
      const [cx, cy] = P(p.x, p.y, 0);
      if (view === 'iso') {
        g.rect(cx - 1, cy - 6, 2, 6).fill(0x5a3d2b);
        g.circle(cx, cy - 8 - p.r * 6, p.r * 9).fill(shade(p.color, 0.8));
        g.circle(cx - p.r * 2, cy - 10 - p.r * 7, p.r * 6).fill(p.color);
      } else {
        g.circle(cx + 2, cy + 2, p.r * TOP.t * 0.7).fill({ color: 0x000000, alpha: 0.22 });
        g.circle(cx, cy, p.r * TOP.t * 0.7).fill(shade(p.color, 0.85));
        g.circle(cx - 1.5, cy - 1.5, p.r * TOP.t * 0.4).fill(p.color);
      }
      return;
    }
    case 'tent': {
      if (view === 'iso') {
        const a = P(p.x, p.y + p.d), b = P(p.x + p.w, p.y + p.d), c = P(p.x + p.w, p.y), top = P(p.x + p.w / 2, p.y + p.d / 2, p.h);
        g.poly(flat([a, b, top])).fill(shade(p.color, 0.8));
        g.poly(flat([b, c, top])).fill(p.color);
      } else {
        const [x0, y0] = P(p.x, p.y), [x1, y1] = P(p.x + p.w, p.y + p.d);
        g.poly([x0, y0, x1, y0, (x0 + x1) / 2, (y0 + y1) / 2]).fill(p.color);
        g.poly([x0, y1, x1, y1, (x0 + x1) / 2, (y0 + y1) / 2]).fill(shade(p.color, 0.8));
        g.poly([x0, y0, x0, y1, (x0 + x1) / 2, (y0 + y1) / 2]).fill(shade(p.color, 0.9));
        g.poly([x1, y0, x1, y1, (x0 + x1) / 2, (y0 + y1) / 2]).fill(shade(p.color, 0.7));
      }
      return;
    }
    case 'pole': {
      const [x0, y0] = P(p.x, p.y, 0), [x1, y1] = P(p.x, p.y, p.h);
      g.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: view === 'iso' ? 1.5 : 1, color: p.color });
      if (p.light !== undefined) (glow ?? g).circle(x1, y1, 2.2).fill(p.light);
      return;
    }
  }
}

type Proj = (x: number, y: number, z?: number) => Pt;

function isoBox(g: Graphics, b: Extract<Prim, { k: 'box' }>, P: Proj, glow?: Graphics): void {
  const { x, y, w, d, h } = b;
  const right = shade(b.color, 0.95), front = shade(b.color, 0.72);
  // +x face and +y face are the two the camera sees.
  g.poly(flat([P(x + w, y, 0), P(x + w, y + d, 0), P(x + w, y + d, h), P(x + w, y, h)])).fill(right);
  g.poly(flat([P(x, y + d, 0), P(x + w, y + d, 0), P(x + w, y + d, h), P(x, y + d, h)])).fill(front);
  if (b.windows !== undefined && h > 0.8) {
    const layer = glow ?? g;
    for (let z = 0.6; z < h - 0.3; z += 0.9) {
      for (let t = 0.3; t < d - 0.2; t += 0.7) {
        const [a1, a2] = P(x + w, y + t, z), [b1, b2] = P(x + w, y + t + 0.3, z);
        layer.moveTo(a1, a2).lineTo(b1, b2).stroke({ width: 2, color: b.windows, alpha: ((t * 7 + z * 3) % 1) > 0.35 ? 0.9 : 0.15 });
      }
      for (let t = 0.3; t < w - 0.2; t += 0.7) {
        const [a1, a2] = P(x + t, y + d, z), [b1, b2] = P(x + t + 0.3, y + d, z);
        layer.moveTo(a1, a2).lineTo(b1, b2).stroke({ width: 2, color: b.windows, alpha: ((t * 5 + z * 7) % 1) > 0.4 ? 0.8 : 0.12 });
      }
    }
  }
  const roof = b.roofColor ?? shade(b.color, 1.18);
  const roofType = b.roof ?? 'flat';
  if (roofType === 'gable') {
    const rh = Math.min(w, d) * 0.55;
    if (w >= d) {
      const m = y + d / 2;
      g.poly(flat([P(x, y, h), P(x + w, y, h), P(x + w, m, h + rh), P(x, m, h + rh)])).fill(shade(roof, 1.15));
      g.poly(flat([P(x, y + d, h), P(x + w, y + d, h), P(x + w, m, h + rh), P(x, m, h + rh)])).fill(roof);
      g.poly(flat([P(x + w, y, h), P(x + w, y + d, h), P(x + w, m, h + rh)])).fill(right);
    } else {
      const m = x + w / 2;
      g.poly(flat([P(x, y, h), P(x, y + d, h), P(m, y + d, h + rh), P(m, y, h + rh)])).fill(shade(roof, 1.15));
      g.poly(flat([P(x + w, y, h), P(x + w, y + d, h), P(m, y + d, h + rh), P(m, y, h + rh)])).fill(roof);
      g.poly(flat([P(x, y + d, h), P(x + w, y + d, h), P(m, y + d, h + rh)])).fill(front);
    }
  } else if (roofType === 'saw') {
    g.poly(flat([P(x, y, h), P(x + w, y, h), P(x + w, y + d, h), P(x, y + d, h)])).fill(shade(roof, 0.9));
    for (let t = 0; t < d - 0.1; t += 1) {
      g.poly(flat([P(x, y + t, h), P(x + w, y + t, h), P(x + w, y + t + 0.5, h + 0.6), P(x, y + t + 0.5, h + 0.6)])).fill(roof);
      g.poly(flat([P(x, y + t + 0.5, h + 0.6), P(x + w, y + t + 0.5, h + 0.6), P(x + w, y + t + 1, h), P(x, y + t + 1, h)])).fill(0x7fd8e8);
    }
  } else {
    g.poly(flat([P(x, y, h), P(x + w, y, h), P(x + w, y + d, h), P(x, y + d, h)])).fill(roof);
    if (roofType === 'dome') {
      const [cx, cy] = P(x + w / 2, y + d / 2, h);
      const rr = Math.min(w, d) * ISO.tw * 0.6;
      g.ellipse(cx, cy, rr, rr * 0.55).fill(shade(roof, 0.9));
      g.ellipse(cx, cy - rr * 0.35, rr * 0.75, rr * 0.5).fill(shade(roof, 1.1));
    }
  }
  if (b.accent !== undefined) {
    g.poly(flat([P(x, y + d, h * 0.15), P(x + w, y + d, h * 0.15), P(x + w, y + d, h * 0.3), P(x, y + d, h * 0.3)])).fill(b.accent);
  }
}

function topBox(g: Graphics, b: Extract<Prim, { k: 'box' }>, P: Proj): void {
  const { x, y, w, d, h } = b;
  const [x0, y0] = P(x, y), [x1, y1] = P(x + w, y + d);
  const off = Math.min(10, h * 1.6);
  g.poly([x1, y0, x1 + off, y0 + off, x1 + off, y1 + off, x0 + off, y1 + off, x0, y1, x1, y1]).fill({ color: 0x050816, alpha: 0.32 });
  const roof = b.roofColor ?? shade(b.color, 1.12);
  const roofType = b.roof ?? 'flat';
  if (roofType === 'gable') {
    if (w >= d) {
      g.rect(x0, y0, x1 - x0, (y1 - y0) / 2).fill(shade(roof, 1.15));
      g.rect(x0, (y0 + y1) / 2, x1 - x0, (y1 - y0) / 2).fill(shade(roof, 0.85));
    } else {
      g.rect(x0, y0, (x1 - x0) / 2, y1 - y0).fill(shade(roof, 1.15));
      g.rect((x0 + x1) / 2, y0, (x1 - x0) / 2, y1 - y0).fill(shade(roof, 0.85));
    }
  } else if (roofType === 'saw') {
    g.rect(x0, y0, x1 - x0, y1 - y0).fill(roof);
    for (let yy = y0; yy < y1 - 2; yy += TOP.t) g.rect(x0, yy + TOP.t / 2, x1 - x0, 2.5).fill(0x7fd8e8);
  } else {
    g.rect(x0, y0, x1 - x0, y1 - y0).fill(roof);
    g.rect(x0, y0, x1 - x0, y1 - y0).stroke({ width: 1, color: shade(roof, 0.7) });
    if (roofType === 'dome') g.circle((x0 + x1) / 2, (y0 + y1) / 2, Math.min(x1 - x0, y1 - y0) * 0.38).fill(shade(roof, 1.2));
    if (h > 5) g.rect(x0 + 2, y0 + 2, 4, 4).fill(0x0b1020); // rooftop unit on towers
  }
  if (b.accent !== undefined) g.rect(x0, y1 - 2, x1 - x0, 2).fill(b.accent);
}
