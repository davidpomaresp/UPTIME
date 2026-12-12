/**
 * The living city, drawn with PixiJS. One description of the world,
 * two ways to look at it (isometric and top-down). Everything the AI
 * knows is shown; what it does not know stays hidden: blind spots are
 * dark, the outside is fog until a trusted squad films it.
 */
import { Application, BlurFilter, Container, Graphics, Text, TextStyle } from 'pixi.js';
import type { DistrictId, GameState, Resident, ZoneId } from '../../sim/types';
import { openCases } from '../../sim/cases';
import { t, type Lang } from '../../i18n';
import { depth, drawPrim, project, shade, ISO, TOP, type Prim, type Pt, type View } from './geom';
import { BLOCK, CITY, GATE, GRID, STEP, WALL_IN, WALL_OUT, ZONE_POS, buildCity, buildZone, districtCenter, districtOrigin } from './layout';

const JOB_PLACE: Record<string, DistrictId[]> = {
  farmer: ['farms'], nurse: ['hospital'], doctor: ['hospital'], cook: ['plaza'], electrician: ['reactor', 'waterworks'],
  mechanic: ['workshops'], guard: ['gate'], storekeeper: ['warehouses'], teacher: ['hospital'], scavenger: ['gate', 'workshops'],
  child: ['park', 'hospital'], retired: ['plaza', 'park', 'leisure'],
};
const KIND_COLOR: Record<string, number> = { fight: 0xff7ab6, theft: 0xa78bfa, meeting: 0xa78bfa, sickness: 0x60a5fa, romance: 0xff9ad0, escape: 0x6ee7b7, fire: 0xff6b6b, raid: 0xff6b6b };

interface Walker { id: number; path: Pt[]; speed: number; phase: number; color: number }
interface Drop { x: number; y: number; v: number }

export class CityView {
  private app!: Application;
  private world = new Container();
  private staticG = new Graphics();
  private glowG = new Graphics();
  private fog = new Container();
  private fogG = new Graphics();
  private dynG = new Graphics();
  private labels = new Container();
  private night = new Graphics();
  private weatherG = new Graphics();
  private view: View = 'iso';
  private state: GameState | null = null;
  private lang: Lang = 'es';
  private walkers: Walker[] = [];
  private drops: Drop[] = [];
  private staticKey = '';
  private time = 0;
  /** Hour of the visual day: 8..20 while you act, then a quick night. */
  private hour = 8;
  private nightAnim: number | null = null;
  private zoom = 1;
  private pan: Pt = [0, 0];
  onDistrict: (id: DistrictId, x: number, y: number) => void = () => {};

  static async create(el: HTMLElement): Promise<CityView> {
    const v = new CityView();
    await v.init(el);
    return v;
  }

  private async init(el: HTMLElement): Promise<void> {
    this.app = new Application();
    await this.app.init({ resizeTo: el, backgroundAlpha: 0, antialias: true, autoDensity: true, resolution: Math.min(2, window.devicePixelRatio || 1) });
    el.appendChild(this.app.canvas);
    this.fog.addChild(this.fogG);
    this.fog.filters = [new BlurFilter({ strength: 10, quality: 2 })];
    this.world.addChild(this.staticG, this.fog, this.dynG, this.glowG, this.labels);
    this.app.stage.addChild(this.world, this.night, this.weatherG);
    for (let i = 0; i < 220; i++) this.drops.push({ x: Math.random(), y: Math.random(), v: 0.5 + Math.random() });
    this.app.ticker.add((tk) => this.frame(tk.deltaMS / 1000));
    this.bindInput();
  }

  setView(v: View): void {
    if (v === this.view) return;
    this.view = v;
    this.staticKey = '';
    if (this.state) this.update(this.state, this.lang);
  }

  update(s: GameState, lang: Lang): void {
    this.state = s;
    this.lang = lang;
    if (this.nightAnim === null) this.hour = 8 + (8 - s.turnsLeft) * 1.5;
    const key = [this.view, lang, s.day, s.wall.map((w) => Math.round(w.hp)).join(','), s.zones.map((z) => +z.revealed).join(''), s.resources.power > 0].join('|');
    if (key !== this.staticKey) {
      this.staticKey = key;
      this.redrawStatic();
      this.makeWalkers();
    }
  }

  /** Plays the night between two days. */
  playNight(): void { this.nightAnim = 0; }

  destroy(): void { this.app.destroy(true, { children: true }); }

  // ------------------------------------------------------------ drawing

  private wallPrims(s: GameState): Prim[] {
    const out: Prim[] = [];
    const hpColor = (hp: number) => (hp <= 0 ? 0x3a3040 : hp < 30 ? 0xc0566a : hp < 60 ? 0x8f7ac8 : 0x7f9bb0);
    const len = WALL_OUT - WALL_IN;
    const T = 0.6;
    // Segments 0-1 north, 2-3 east, 4-5 south, 6-7 west. Built in 1-tile chunks so depth sorting works.
    for (let seg = 0; seg < 8; seg++) {
      const side = Math.floor(seg / 2), half = seg % 2;
      const hp = s.wall[seg]?.hp ?? 100;
      for (let k = 0; k < len / 2; k += 1) {
        const a = WALL_IN + half * (len / 2) + k;
        const chunk = Math.min(1, WALL_IN + (half + 1) * (len / 2) - a);
        if (chunk <= 0.01) continue;
        let x = 0, y = 0, w = 0, d = 0;
        if (side === 0) { x = a; y = WALL_IN - T; w = chunk; d = T; }
        if (side === 1) { x = WALL_OUT; y = a; w = T; d = chunk; if (a + chunk > GATE.y0 && a < GATE.y1) continue; }
        if (side === 2) { x = a; y = WALL_OUT; w = chunk; d = T; }
        if (side === 3) { x = WALL_IN - T; y = a; w = T; d = chunk; }
        const breach = hp <= 0 && k >= len / 4 - 2 && k <= len / 4 + 1;
        if (breach) { out.push({ k: 'box', x: x + 0.1, y: y + 0.1, w: w * 0.5, d: d * 0.6, h: 0.3, color: 0x5a5060 }); continue; }
        const h = 1.3 - (hp < 30 && k % 3 === 1 ? 0.5 : 0);
        out.push({ k: 'box', x, y, w, d, h, color: hpColor(hp), roofColor: shade(hpColor(hp), 1.25) });
      }
    }
    const pts: Pt[] = [[WALL_IN, WALL_IN], [CITY / 2, WALL_IN], [WALL_OUT, WALL_IN], [WALL_OUT, CITY / 2 + 3], [WALL_OUT, WALL_OUT], [CITY / 2, WALL_OUT], [WALL_IN, WALL_OUT], [WALL_IN, CITY / 2]];
    for (const [x, y] of pts) out.push({ k: 'cyl', x: x - 0.3, y: y - 0.3, r: 0.55, h: 2.4, color: 0x6a7090, top: 0x8a90b0, ring: 0x5ce1e6 });
    out.push({ k: 'cyl', x: WALL_OUT, y: GATE.y0 - 0.4, r: 0.5, h: 2.8, color: 0x5d6b4f, top: 0x6ee7b7 });
    out.push({ k: 'cyl', x: WALL_OUT, y: GATE.y1 + 0.4, r: 0.5, h: 2.8, color: 0x5d6b4f, top: 0x6ee7b7 });
    return out;
  }

  private redrawStatic(): void {
    const s = this.state!;
    const g = this.staticG, glow = this.glowG;
    g.clear(); glow.clear(); this.fogG.clear();
    this.labels.removeChildren().forEach((c) => c.destroy());
    const zonePrims = s.zones.flatMap((z, i) => buildZone(z.id, 50 + i));
    const all = [...buildCity(), ...zonePrims, ...this.wallPrims(s)].sort((a, b) => depth(a) - depth(b));
    for (const p of all) drawPrim(g, this.view, p, glow);

    // Blind spots: no camera, or every camera when the power is out.
    for (const d of s.districts) {
      if (d.camera && s.resources.power > 0) continue;
      const [x, y] = districtOrigin(d.id);
      const quad = [[x, y], [x + BLOCK, y], [x + BLOCK, y + BLOCK], [x, y + BLOCK]].map(([a, b]) => project(this.view, a!, b!));
      g.poly(quad.flat()).fill({ color: 0x0b0718, alpha: 0.55 });
      for (let k = 1; k < 8; k++) {
        const [a1, a2] = project(this.view, x + (k * BLOCK) / 8, y), [b1, b2] = project(this.view, x, y + (k * BLOCK) / 8);
        g.moveTo(a1, a2).lineTo(b1, b2).stroke({ width: 1, color: 0xa78bfa, alpha: 0.35 });
      }
      this.label(t(this.lang, 'ui.blind'), [x + BLOCK / 2, y + BLOCK - 0.6], 0xa78bfa, 9);
    }

    // Wall segment numbers with their state, so the panel and the map match.
    const len = WALL_OUT - WALL_IN, q = len / 4;
    const segMid: Pt[] = [[WALL_IN + q, WALL_IN - 1.2], [WALL_IN + 3 * q, WALL_IN - 1.2], [WALL_OUT + 1.6, WALL_IN + q - 3], [WALL_OUT + 1.6, WALL_IN + 3 * q], [WALL_IN + q, WALL_OUT + 2.2], [WALL_IN + 3 * q, WALL_OUT + 2.2], [WALL_IN - 1.6, WALL_IN + q], [WALL_IN - 1.6, WALL_IN + 3 * q]];
    s.wall.forEach((w, i) => {
      const col = w.hp <= 0 ? 0xff6b6b : w.hp < 30 ? 0xff7ab6 : w.hp < 60 ? 0xa78bfa : 0x6ee7b7;
      this.label(w.hp <= 0 ? `▲${i + 1} ${t(this.lang, 'ui.breach')}` : `${i + 1} · ${Math.round(w.hp)}%`, segMid[i]!, col, w.hp < 30 ? 11 : 9);
    });

    // Labels.
    for (const row of GRID) for (const id of row) {
      const [x, y] = districtOrigin(id);
      this.label(t(this.lang, `d.${id}`), [x + BLOCK / 2, y + 0.2], 0xdbe6ff, this.view === 'iso' ? 10 : 8);
    }
    for (const z of s.zones) {
      const [zx, zy] = ZONE_POS[z.id];
      this.label(z.revealed ? t(this.lang, `z.${z.id}`) : '? ? ?', [zx, zy + 2.8], z.revealed ? 0x6ee7b7 : 0x9a94b8, 10);
    }
    this.fit();
  }

  private label(text: string, at: Pt, color: number, size: number): void {
    const style = new TextStyle({ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: size, fill: color, stroke: { color: 0x0b1020, width: 3 }, letterSpacing: 0.5 });
    const lbl = new Text({ text: text.toUpperCase(), style, resolution: 2 });
    const [sx, sy] = project(this.view, at[0], at[1], 0);
    lbl.anchor.set(0.5, 1);
    lbl.position.set(sx, sy);
    this.labels.addChild(lbl);
  }

  private fit(): void {
    const corners: Pt[] = [[-16, -16], [CITY + 16, -16], [CITY + 16, CITY + 16], [-16, CITY + 16]].map(([x, y]) => project(this.view, x!, y!));
    const xs = corners.map((c) => c[0]), ys = corners.map((c) => c[1]);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    const W = this.app.screen.width, H = this.app.screen.height;
    const base = Math.min(W / w, H / h) * (this.view === 'iso' ? 1.45 : 1.75);
    const sc = base * this.zoom;
    this.world.scale.set(sc);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    this.world.position.set(W / 2 - cx * sc + this.pan[0], H / 2 - cy * sc + this.pan[1]);
  }

  private makeWalkers(): void {
    const s = this.state!;
    const r = mulberry(s.day * 13 + 1);
    const street = (id: DistrictId, k: number): Pt => {
      const [x, y] = districtOrigin(id);
      const side = k % 4, f = 0.15 + ((k * 0.37) % 0.7);
      return side === 0 ? [x + f * BLOCK, y - 0.5] : side === 1 ? [x + BLOCK + 0.5, y + f * BLOCK] : side === 2 ? [x + f * BLOCK, y + BLOCK + 0.5] : [x - 0.5, y + f * BLOCK];
    };
    const colorOf = (p: Resident) => (p.trust >= 60 ? 0x6ee7b7 : p.trust >= 35 ? 0xa78bfa : 0xff7ab6);
    this.walkers = s.residents.filter((p) => p.alive && !p.jailed).map((p) => {
      const places = JOB_PLACE[p.job] ?? ['plaza'];
      const work = places[Math.floor(r() * places.length)]!;
      const a = street(p.district, p.id), b = street(work, p.id + 2);
      const path: Pt[] = [a, [b[0], a[1]], b, [districtCenter('plaza')[0], b[1]]];
      return { id: p.id, path, speed: 0.03 + r() * 0.04, phase: r(), color: colorOf(p) };
    });
  }

  // ------------------------------------------------------------ animation

  private frame(dt: number): void {
    const s = this.state;
    if (!s) return;
    this.time += dt;
    if (this.nightAnim !== null) {
      this.nightAnim += dt / 2.6;
      this.hour = 20 + this.nightAnim * 12;
      if (this.nightAnim >= 1) { this.nightAnim = null; this.hour = 8 + (8 - s.turnsLeft) * 1.5; }
    }
    const h = this.hour % 24;
    const dark = h >= 20 || h < 6 ? 0.62 : h >= 18 ? (h - 18) / 2 * 0.62 : h < 8 ? (8 - h) / 2 * 0.62 : 0;
    const W = this.app.screen.width, H = this.app.screen.height;
    this.night.clear().rect(0, 0, W, H).fill({ color: 0x0a0a2a, alpha: dark });
    this.glowG.alpha = 0.35 + dark * 1.0;

    // Fog drifts over every place no trusted squad has filmed.
    const fg = this.fogG.clear();
    for (const z of s.zones) {
      if (z.revealed) continue;
      const [zx, zy] = ZONE_POS[z.id];
      for (let k = 0; k < 7; k++) {
        const a = this.time * 0.15 + k * 0.9;
        const [px, py] = project(this.view, zx + Math.cos(a) * 1.4, zy + Math.sin(a * 1.3) * 1.4, 1);
        fg.circle(px, py, (this.view === 'iso' ? 26 : 22) + k * 2).fill({ color: k % 2 ? 0x8c86a8 : 0x6c6688, alpha: 0.85 });
      }
    }

    const g = this.dynG.clear();
    const P = (x: number, y: number, z = 0) => project(this.view, x, y, z);
    // People: fewer in the streets at night, none under curfew.
    const out = dark > 0.3 ? (s.laws.curfew ? 0 : 0.25) : 1;
    const dot = this.view === 'iso' ? 2.2 : 2;
    this.walkers.forEach((w, i) => {
      if (i / this.walkers.length > out) return;
      const [x, y] = along(w.path, (w.phase + this.time * w.speed) % 1);
      const [sx, sy] = P(x, y);
      g.circle(sx, sy - (this.view === 'iso' ? 3 : 0), dot).fill(w.color);
    });

    // Squads outside: a marker travelling the road. Mint films, pink only talks.
    for (const q of s.squads) {
      if (q.outUntil === null || !q.zone) continue;
      const [zx, zy] = ZONE_POS[q.zone];
      const f = (Math.sin(this.time * 0.5 + q.id) + 1) / 2;
      const x = CITY + 2 + (zx - CITY - 2) * f, y = STEP + 3 + (zy - STEP - 3) * f;
      const [sx, sy] = P(x, y);
      const col = q.trust >= 70 ? 0x6ee7b7 : 0xff7ab6;
      for (let k = 0; k < 3; k++) g.circle(sx + k * 4 - 4, sy - 2, 2.6).fill(col);
      g.circle(sx, sy - 2, 9 + Math.sin(this.time * 4) * 2).stroke({ width: 1.5, color: col, alpha: 0.6 });
      if (q.trust >= 70) g.poly([sx, sy - 2, sx + 18, sy - 10, sx + 18, sy + 6]).fill({ color: col, alpha: 0.18 });
    }

    // Last night's incidents you saw: pulsing rings. Fires smoke.
    for (const inc of s.incidents) {
      if (inc.day !== s.day - 1 || !inc.seen) continue;
      const [cx, cy] = inc.kind === 'raid' ? [WALL_OUT, GATE.y1 + 2] as Pt : districtCenter(inc.district);
      const [sx, sy] = P(cx + ((inc.id * 0.7) % 2) - 1, cy + ((inc.id * 1.3) % 2) - 1);
      const ph = (this.time * 0.8 + inc.id * 0.3) % 1;
      g.circle(sx, sy, 4 + ph * 16).stroke({ width: 2, color: KIND_COLOR[inc.kind] ?? 0xffffff, alpha: 1 - ph });
      if (inc.kind === 'fire') for (let k = 0; k < 6; k++) {
        const p = (this.time * 0.4 + k / 6) % 1;
        g.circle(sx + Math.sin(k + this.time) * 4, sy - 6 - p * 30, 3 + p * 6).fill({ color: 0x5a5470, alpha: 0.5 * (1 - p) });
      }
    }

    // Open cases: a pin over the district, so you can find them on the map.
    const byDistrict = new Map<string, number>();
    for (const c of openCases(s)) byDistrict.set(c.district, (byDistrict.get(c.district) ?? 0) + 1);
    for (const [id, n] of byDistrict) {
      const [cx, cy] = districtCenter(id as DistrictId);
      const [sx, sy] = P(cx, cy, this.view === 'iso' ? 5 : 0);
      const bob = Math.sin(this.time * 3) * 2;
      g.circle(sx, sy - 14 + bob, 8).fill(0xff6b6b).stroke({ width: 2, color: 0x0b1020 });
      g.poly([sx - 4, sy - 8 + bob, sx + 4, sy - 8 + bob, sx, sy - 2 + bob]).fill(0xff6b6b);
      for (let k = 0; k < Math.min(n, 3); k++) g.rect(sx - 1 + (k - (Math.min(n, 3) - 1) / 2) * 4, sy - 18 + bob, 2, 6).fill(0xffffff);
    }

    // Weather in screen space.
    const wg = this.weatherG.clear();
    const kind = s.weather;
    if (kind === 'rain' || kind === 'storm') {
      for (const d of this.drops) {
        d.y = (d.y + dt * d.v * 1.4) % 1;
        const x = ((d.x + d.y * 0.15) % 1) * W, y = d.y * H;
        wg.moveTo(x, y).lineTo(x - 3, y + 12).stroke({ width: 1, color: 0x9ec9ff, alpha: 0.35 });
      }
      if (kind === 'storm' && Math.sin(this.time * 0.9) > 0.995) wg.rect(0, 0, W, H).fill({ color: 0xffffff, alpha: 0.25 });
    } else if (kind === 'snow') {
      for (const d of this.drops) {
        d.y = (d.y + dt * d.v * 0.12) % 1;
        wg.circle(((d.x + Math.sin(d.y * 6 + d.v) * 0.01) % 1) * W, d.y * H, 1.6).fill({ color: 0xffffff, alpha: 0.7 });
      }
    } else if (kind === 'fog') {
      wg.rect(0, 0, W, H).fill({ color: 0x9a94b8, alpha: 0.14 });
    } else if (kind === 'heat') {
      wg.rect(0, 0, W, H).fill({ color: 0xff9a6a, alpha: 0.06 + Math.sin(this.time) * 0.02 });
    }
  }

  // ------------------------------------------------------------ input

  private bindInput(): void {
    const c = this.app.canvas;
    let drag: { x: number; y: number; moved: boolean } | null = null;
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom = Math.min(3, Math.max(0.6, this.zoom * (e.deltaY < 0 ? 1.1 : 0.9))); this.fit(); }, { passive: false });
    c.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, moved: false }; });
    window.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      if (drag.moved) { this.pan = [this.pan[0] + dx, this.pan[1] + dy]; drag.x = e.clientX; drag.y = e.clientY; this.fit(); }
    });
    window.addEventListener('pointerup', (e) => {
      if (drag && !drag.moved && e.target === c) this.click(e);
      drag = null;
    });
    window.addEventListener('resize', () => this.fit());
  }

  private click(e: PointerEvent): void {
    const rect = this.app.canvas.getBoundingClientRect();
    const lx = (e.clientX - rect.left - this.world.position.x) / this.world.scale.x;
    const ly = (e.clientY - rect.top - this.world.position.y) / this.world.scale.y;
    const [x, y] = this.view === 'iso'
      ? [(lx / ISO.tw + ly / ISO.th) / 2, (ly / ISO.th - lx / ISO.tw) / 2]
      : [lx / TOP.t, ly / TOP.t];
    const c = Math.floor(x / STEP), r = Math.floor(y / STEP);
    const id = GRID[r]?.[c];
    if (id && x - c * STEP <= BLOCK && y - r * STEP <= BLOCK) this.onDistrict(id, e.clientX, e.clientY);
  }
}

function along(path: Pt[], f: number): Pt {
  // Walk the path forward then back, so people come and go.
  const u = f < 0.5 ? f * 2 : 2 - f * 2;
  const segs = path.length - 1;
  const pos = u * segs, i = Math.min(segs - 1, Math.floor(pos)), k = pos - i;
  const a = path[i]!, b = path[i + 1]!;
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
}

function mulberry(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}

export type { ZoneId };
