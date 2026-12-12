/**
 * The city plan: 16 districts on a 4x4 grid of 6x6-tile blocks with
 * streets between them, a wall around it all, and six places outside.
 * Each district has its own builder, so no two look alike.
 */
import { createRng, type Rng } from '../../sim/rng';
import type { DistrictId, ZoneId } from '../../sim/types';
import type { Prim, Pt } from './geom';

export const BLOCK = 6;
export const STEP = 7;
export const CITY = STEP * 4 - 1; // 27 tiles across
export const WALL_IN = -1.6;
export const WALL_OUT = CITY + 1.6;

export const GRID: DistrictId[][] = [
  ['farms', 'waterworks', 'reactor', 'warehouses'],
  ['park', 'oldtown', 'core', 'gate'],
  ['shacks', 'plaza', 'leisure', 'workshops'],
  ['camp', 'ruins', 'rowhouses', 'hospital'],
];

export function districtOrigin(id: DistrictId): Pt {
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (GRID[r]![c] === id) return [c * STEP, r * STEP];
  return [0, 0];
}
export const districtCenter = (id: DistrictId): Pt => { const [x, y] = districtOrigin(id); return [x + BLOCK / 2, y + BLOCK / 2]; };

/** Gate on the east wall, next to the barracks. */
export const GATE: { y0: number; y1: number; x: number } = { y0: STEP + 2, y1: STEP + 4, x: WALL_OUT };

export const ZONE_POS: Record<ZoneId, Pt> = {
  suburbs: [CITY / 2, -11], farmstead: [-11, 5], mall: [-11, 20],
  clinic: [CITY / 2 + 2, CITY + 10], highway: [CITY + 11, STEP + 3], depot: [CITY + 11, CITY - 2],
};

const sq = (x: number, y: number, w: number, d: number): Pt[] => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];

const C = {
  street: 0x2a3150, ground: 0x343a52, grass: 0x3f7a55, grass2: 0x4f9466, field: 0x6c8f3e, soil: 0x6b5236, water: 0x3aa3c9,
  concrete: 0x8a90a6, glass: 0x4b6fa8, brick: 0xb0654a, terracotta: 0xc9734f, rust: 0x9a5a3a, tin: 0x8c97a3,
  white: 0xe6e9f2, cream: 0xe8d8b8, cyan: 0x5ce1e6, violet: 0xa78bfa, pink: 0xff7ab6, mint: 0x6ee7b7, sky: 0x60a5fa, coral: 0xff6b6b,
  warm: 0xffd59a,
};

type Builder = (x: number, y: number, r: Rng, out: Prim[]) => void;

const BUILDERS: Record<DistrictId, Builder> = {
  core: (x, y, r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x3b4466 });
    // The AI's own tower in the middle, stepped, with an antenna.
    o.push({ k: 'box', x: x + 2.2, y: y + 2.2, w: 1.8, d: 1.8, h: 9, color: 0x3d4f86, windows: C.cyan, roofColor: 0x2b3866 });
    o.push({ k: 'box', x: x + 2.5, y: y + 2.5, w: 1.2, d: 1.2, h: 11, color: 0x34457a, windows: C.cyan });
    o.push({ k: 'pole', x: x + 3.1, y: y + 3.1, h: 14, color: 0xc8d2ff, light: C.pink });
    const towers: [number, number, number, number, number][] = [[0.3, 0.3, 1.6, 1.4, 6], [4.1, 0.3, 1.5, 1.7, 7.5], [0.3, 4.2, 1.7, 1.5, 5], [4.2, 4.3, 1.4, 1.4, 6.5], [0.4, 2.3, 1.2, 1.4, 3.5], [4.4, 2.4, 1.2, 1.3, 4]];
    towers.forEach(([dx, dy, w, d, h], i) => o.push({ k: 'box', x: x + dx, y: y + dy, w, d, h: h + r.next(), color: [C.glass, 0x5a6c9a, 0x6b5fa8, 0x4f7f9a][i % 4]!, windows: i % 2 ? C.cyan : C.warm }));
  },
  oldtown: (x, y, r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x5a4a44 });
    // Narrow irregular houses with tiled roofs, and a church tower.
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      if (i === 1 && j === 1) continue;
      const w = 1 + r.next() * 0.4, d = 1 + r.next() * 0.4;
      o.push({ k: 'box', x: x + 0.2 + i * 1.45, y: y + 0.2 + j * 1.45, w, d, h: 1.2 + r.next() * 1.3, color: r.pick([C.cream, 0xd9c3a0, 0xc4b08c, 0xe0cfb1]), roof: 'gable', roofColor: r.pick([C.terracotta, 0xb35d3e, 0xa9533a]) });
    }
    o.push({ k: 'box', x: x + 1.7, y: y + 1.7, w: 1.6, d: 1.2, h: 2.4, color: 0xd8c6a2, roof: 'gable', roofColor: 0x8e4a35 });
    o.push({ k: 'box', x: x + 1.75, y: y + 2.95, w: 0.6, d: 0.6, h: 5, color: 0xcdb892, roofColor: 0x8e4a35 });
    o.push({ k: 'pole', x: x + 2.05, y: y + 3.25, h: 6.2, color: 0xe8d8b8, light: C.warm });
  },
  reactor: (x, y, _r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x3a3f50 });
    o.push({ k: 'cyl', x: x + 1.6, y: y + 1.6, r: 1.3, h: 6, color: 0xb9bfcc, top: 0x2d3348, ring: C.violet });
    o.push({ k: 'cyl', x: x + 4.3, y: y + 1.5, r: 1.0, h: 4.5, color: 0xaab0bd, top: 0x2d3348 });
    o.push({ k: 'box', x: x + 1, y: y + 3.6, w: 3, d: 2, h: 2.2, color: 0x7d8496, roof: 'dome', roofColor: 0x9aa3b8 });
    o.push({ k: 'box', x: x + 4.4, y: y + 3.4, w: 0.5, d: 0.5, h: 5.5, color: 0xa04a3a, accent: C.white });
    o.push({ k: 'pole', x: x + 4.65, y: y + 3.65, h: 6, color: 0x999999, light: C.coral });
  },
  waterworks: (x, y, _r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x3a4a58 });
    o.push({ k: 'ground', pts: sq(x + 0.4, y + 0.4, 2.4, 2.4), color: C.water });
    o.push({ k: 'ground', pts: sq(x + 3.2, y + 0.4, 2.4, 2.4), color: 0x2f8fb3 });
    o.push({ k: 'cyl', x: x + 1.3, y: y + 4.3, r: 0.9, h: 2.2, color: 0x9fb4c4, top: 0x6fb7d6 });
    o.push({ k: 'cyl', x: x + 3.4, y: y + 4.4, r: 0.8, h: 2.6, color: 0x9fb4c4, top: 0x6fb7d6 });
    o.push({ k: 'box', x: x + 4.6, y: y + 3.4, w: 1.1, d: 2.2, h: 1.6, color: 0x7f8ea0, windows: C.cyan });
  },
  farms: (x, y, r, o) => {
    for (let i = 0; i < 6; i++) o.push({ k: 'ground', pts: sq(x, y + i, BLOCK * 0.62, 0.92), color: i % 2 ? C.field : 0x8aa04a, line: 0x3d5a2a });
    o.push({ k: 'ground', pts: sq(x + 3.9, y, 2.1, BLOCK), color: C.soil });
    o.push({ k: 'box', x: x + 4.1, y: y + 0.4, w: 1.7, d: 2.6, h: 1.2, color: 0x9ad7c0, roof: 'gable', roofColor: 0xbfeee0 });
    o.push({ k: 'box', x: x + 4.2, y: y + 3.6, w: 1.5, d: 1.6, h: 1.8, color: 0xa3442f, roof: 'gable', roofColor: 0x6b2c22 });
    for (let i = 0; i < 3; i++) o.push({ k: 'tree', x: x + 4 + r.next() * 1.8, y: y + 5.6, r: 0.4, color: C.grass2 });
  },
  plaza: (x, y, r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x9a8f86 });
    o.push({ k: 'ground', pts: sq(x + 1.5, y + 1.5, 3, 3), color: 0xb8ab9e, line: 0x7a6f66 });
    o.push({ k: 'cyl', x: x + 3, y: y + 3, r: 0.6, h: 0.4, color: 0xd0d6e0, top: C.water });
    // The canteen: long hall with striped awnings.
    o.push({ k: 'box', x: x + 0.3, y: y + 0.2, w: 5.4, d: 1.1, h: 1.6, color: 0xd9b48a, roof: 'gable', roofColor: 0x7a8f6b, accent: C.pink, windows: C.warm });
    for (let i = 0; i < 4; i++) o.push({ k: 'tent', x: x + 0.4 + i * 1.4, y: y + 4.9, w: 1, d: 0.8, h: 0.9, color: r.pick([C.pink, C.cyan, C.mint, C.violet, 0xffb4a0]) });
    for (const [dx, dy] of [[1, 1.8], [5, 1.8], [1, 4.2], [5, 4.2]] as const) o.push({ k: 'tree', x: x + dx, y: y + dy, r: 0.35, color: C.grass2 });
  },
  leisure: (x, y, r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x4a3f63 });
    // Theatre with a lit marquee, bars with terraces, a small arcade.
    o.push({ k: 'box', x: x + 0.3, y: y + 0.3, w: 3.2, d: 2.4, h: 2.8, color: 0x7c4f9a, roof: 'dome', roofColor: 0x9b6fc4, accent: C.warm, windows: C.pink });
    o.push({ k: 'box', x: x + 4, y: y + 0.4, w: 1.7, d: 1.4, h: 1.6, color: 0x2f7a7a, accent: C.cyan, windows: C.mint });
    o.push({ k: 'box', x: x + 0.3, y: y + 3.6, w: 1.8, d: 2, h: 1.9, color: 0xa8546e, roof: 'gable', roofColor: 0x6b2f4a, windows: C.warm });
    o.push({ k: 'box', x: x + 4, y: y + 3.4, w: 1.7, d: 2.3, h: 2.4, color: 0x3d5e8f, accent: C.pink, windows: C.cyan });
    for (let i = 0; i < 5; i++) o.push({ k: 'cyl', x: x + 2.5 + r.next() * 1.1, y: y + 3.4 + i * 0.5, r: 0.22, h: 0.7, color: 0x555555, top: r.pick([C.pink, C.cyan, C.mint, 0xffb4a0]) });
    for (let i = 0; i < 4; i++) o.push({ k: 'pole', x: x + 0.2 + i * 1.8, y: y + 3.1, h: 1.6, color: 0x888899, light: r.pick([C.pink, C.cyan, C.warm]) });
  },
  workshops: (x, y, _r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x4d4a48 });
    o.push({ k: 'box', x: x + 0.3, y: y + 0.3, w: 3, d: 2.5, h: 1.8, color: 0x8a6d57, roof: 'saw', roofColor: 0x6a5a50 });
    o.push({ k: 'box', x: x + 0.3, y: y + 3.4, w: 2.6, d: 2.3, h: 1.6, color: 0x7d7468, roof: 'saw', roofColor: 0x5e5650 });
    o.push({ k: 'box', x: x + 4, y: y + 3.6, w: 1.8, d: 2, h: 1.2, color: 0x9a5a3a });
    // A crane over the yard.
    o.push({ k: 'box', x: x + 4.6, y: y + 0.6, w: 0.3, d: 0.3, h: 6, color: 0xe0a040 });
    o.push({ k: 'box', x: x + 3.4, y: y + 0.6, w: 2.4, d: 0.25, h: 0.3, color: 0xe0a040 });
    o.push({ k: 'box', x: x + 3.4, y: y + 0.6, w: 2.4, d: 0.25, h: 6.3, color: 0xe0a040 });
  },
  shacks: (x, y, r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x5b4a3a });
    // Dense, irregular, patched-up shacks.
    for (let i = 0; i < 26; i++) {
      const w = 0.6 + r.next() * 0.6, d = 0.6 + r.next() * 0.6;
      o.push({ k: 'box', x: x + r.next() * (BLOCK - w), y: y + r.next() * (BLOCK - d), w, d, h: 0.6 + r.next() * 0.6, color: r.pick([C.rust, C.tin, 0x7a6a5a, 0x6f8a8c, 0xa07a50]), roofColor: r.pick([C.rust, C.tin, 0x5f8f9f, 0xb0573a]) });
    }
  },
  park: (x, y, r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: C.grass });
    o.push({ k: 'ground', pts: [[x + 2.4, y + 3], [x + 4.4, y + 2.4], [x + 5.2, y + 4], [x + 3.4, y + 5.2], [x + 2.2, y + 4.4]], color: C.water });
    o.push({ k: 'ground', pts: sq(x, y + 1.3, BLOCK, 0.4), color: 0xb7a98a });
    o.push({ k: 'ground', pts: sq(x + 1.3, y, 0.4, BLOCK), color: 0xb7a98a });
    for (let i = 0; i < 16; i++) o.push({ k: 'tree', x: x + 0.3 + r.next() * 5.4, y: y + 0.3 + r.next() * 5.4, r: 0.3 + r.next() * 0.25, color: r.pick([C.grass2, 0x5aa070, 0x7bb06a, 0x9a7ac4]) });
    o.push({ k: 'box', x: x + 0.3, y: y + 4.5, w: 0.9, d: 0.9, h: 1, color: 0xe0d0b0, roof: 'gable', roofColor: C.mint });
  },
  hospital: (x, y, _r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x5f6a7c });
    o.push({ k: 'box', x: x + 0.4, y: y + 0.4, w: 3.4, d: 2.6, h: 3.2, color: C.white, windows: C.sky, roofColor: 0xdfe5ee });
    o.push({ k: 'ground', pts: sq(x + 4.2, y + 0.6, 1.4, 1.4), color: 0x2d6a4f });
    // School with a playground.
    o.push({ k: 'box', x: x + 0.4, y: y + 3.8, w: 2.6, d: 1.8, h: 1.8, color: 0xf0c98a, roof: 'gable', roofColor: 0x5b7fc4, windows: C.warm });
    o.push({ k: 'ground', pts: sq(x + 3.4, y + 3.6, 2.3, 2.1), color: 0xc98a5a });
    o.push({ k: 'pole', x: x + 4.5, y: y + 4.6, h: 1.4, color: C.pink });
  },
  gate: (x, y, _r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x48505a });
    o.push({ k: 'ground', pts: sq(x + 1, y + 2, BLOCK + 2.6, 2), color: C.street });
    o.push({ k: 'box', x: x + 0.3, y: y + 0.3, w: 4.6, d: 1.3, h: 1.5, color: 0x5d6b4f, roofColor: 0x4a5640, windows: C.warm });
    o.push({ k: 'box', x: x + 0.3, y: y + 4.4, w: 4.6, d: 1.3, h: 1.5, color: 0x5d6b4f, roofColor: 0x4a5640, windows: C.warm });
    o.push({ k: 'box', x: x + 5, y: y + 0.4, w: 0.8, d: 0.8, h: 3.5, color: 0x6f7a60 });
    o.push({ k: 'pole', x: x + 5.4, y: y + 0.8, h: 4.2, color: 0x999999, light: C.mint });
  },
  camp: (x, y, r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x6a5c44 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o.push({ k: 'tent', x: x + 0.3 + i * 1.4 + r.next() * 0.2, y: y + 0.3 + j * 1.4, w: 1, d: 1, h: 0.9, color: r.pick([0x6f8f5a, 0x8a7a5a, 0x5a7a8f, C.coral, 0xd0a060]) });
    o.push({ k: 'pole', x: x + 3, y: y + 3, h: 0.2, color: 0xff9a40, light: 0xffb060 });
  },
  ruins: (x, y, r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x4a4650 });
    // Workers' blocks: some still standing and patched, some collapsed.
    const spots: [number, number][] = [[0.3, 0.3], [3.3, 0.3], [0.3, 3.3], [3.3, 3.3]];
    spots.forEach(([dx, dy], i) => {
      const broken = i === 1;
      o.push({ k: 'box', x: x + dx, y: y + dy, w: 2.4, d: 2.4, h: broken ? 1 : 3 + r.next() * 1.5, color: broken ? 0x6a6470 : r.pick([0x8a7a8f, 0x9a8a80, 0x7a8a9a]), windows: broken ? undefined : C.warm, roofColor: 0x5a5560 });
      if (broken) for (let k = 0; k < 5; k++) o.push({ k: 'box', x: x + dx + r.next() * 2, y: y + dy + 2.4 + r.next() * 0.4, w: 0.4, d: 0.3, h: 0.3, color: 0x6a6470 });
    });
  },
  rowhouses: (x, y, r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x4f7a5a });
    // Neat row houses with gardens: the richest street left.
    for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) {
      o.push({ k: 'box', x: x + 0.2 + i * 1.45, y: y + 0.3 + row * 3, w: 1.3, d: 1.5, h: 1.6, color: r.pick([0xf2e6d0, 0xe0e8f0, 0xf0d8d8, 0xe6f0dc]), roof: 'gable', roofColor: r.pick([0x445577, 0x556b7a, 0x6a4a5a]), windows: C.warm });
      o.push({ k: 'tree', x: x + 0.85 + i * 1.45, y: y + 2.3 + row * 3, r: 0.3, color: C.grass2 });
    }
  },
  warehouses: (x, y, r, o) => {
    o.push({ k: 'ground', pts: sq(x, y, BLOCK, BLOCK), color: 0x45464f });
    o.push({ k: 'box', x: x + 0.3, y: y + 0.3, w: 2.6, d: 3.4, h: 2.2, color: 0x7a8696, roof: 'gable', roofColor: 0x5a6676 });
    o.push({ k: 'box', x: x + 3.3, y: y + 0.3, w: 2.4, d: 2.4, h: 2, color: 0x8a7f6a, roofColor: 0x6b6250 });
    for (let i = 0; i < 6; i++) o.push({ k: 'box', x: x + 0.3 + (i % 3) * 1.1, y: y + 4.2 + Math.floor(i / 3) * 0.8, w: 1, d: 0.6, h: 0.6, color: r.pick([C.coral, C.sky, C.mint, 0xd09040, C.violet]) });
    o.push({ k: 'box', x: x + 3.6, y: y + 3.4, w: 2, d: 2.2, h: 1.4, color: 0x6f7a8a, roof: 'saw', roofColor: 0x5a6676 });
  },
};

export function buildCity(seed = 7): Prim[] {
  const r = createRng(seed);
  const out: Prim[] = [];
  // Outside ground and the roads to each zone.
  out.push({ k: 'ground', pts: sq(-60, -60, CITY + 120, CITY + 120), color: 0x2b2a35 });
  out.push({ k: 'ground', pts: sq(WALL_IN, WALL_IN, WALL_OUT - WALL_IN, WALL_OUT - WALL_IN), color: C.street });
  for (const [, [zx, zy]] of Object.entries(ZONE_POS)) {
    const [cx, cy] = [CITY + 2, STEP + 3]; // all roads leave from the gate
    out.push({ k: 'ground', pts: [[cx, cy - 0.4], [zx, zy - 0.4], [zx, zy + 0.4], [cx, cy + 0.4]], color: 0x3a3848 });
  }
  for (let r0 = 0; r0 < 4; r0++) for (let c = 0; c < 4; c++) {
    const id = GRID[r0]![c]!;
    BUILDERS[id](c * STEP, r0 * STEP, r, out);
  }
  // Street lamps at the crossings.
  for (let i = 1; i < 4; i++) for (let j = 1; j < 4; j++) out.push({ k: 'pole', x: i * STEP - 0.5, y: j * STEP - 0.5, h: 1.5, color: 0x777788, light: C.warm });
  return out;
}

/** Outside places: rubble and husks, drawn under the fog. */
export function buildZone(id: ZoneId, seed: number): Prim[] {
  const r = createRng(seed);
  const [zx, zy] = ZONE_POS[id];
  const o: Prim[] = [{ k: 'ground', pts: sq(zx - 2.5, zy - 2.5, 5, 5), color: 0x3a3646 }];
  const looks: Record<ZoneId, () => void> = {
    suburbs: () => { for (let i = 0; i < 6; i++) o.push({ k: 'box', x: zx - 2.2 + (i % 3) * 1.6, y: zy - 2 + Math.floor(i / 3) * 2.2, w: 1.1, d: 1.1, h: 1.2, color: 0x8a8070, roof: 'gable', roofColor: 0x5a4a44 }); },
    farmstead: () => { o.push({ k: 'ground', pts: sq(zx - 2.4, zy - 2.4, 4.8, 2.2), color: 0x6a6a3a }); o.push({ k: 'box', x: zx - 1, y: zy + 0.3, w: 2, d: 1.5, h: 1.6, color: 0x7a3a2a, roof: 'gable', roofColor: 0x4a2a22 }); o.push({ k: 'cyl', x: zx + 1.7, y: zy + 1, r: 0.5, h: 2.4, color: 0x9a9aa0 }); },
    mall: () => { o.push({ k: 'box', x: zx - 2.2, y: zy - 1.8, w: 4.4, d: 3, h: 2, color: 0x7a7f90, windows: 0x2a3040 }); o.push({ k: 'ground', pts: sq(zx - 2.2, zy + 1.4, 4.4, 0.9), color: 0x4a4a55 }); },
    clinic: () => { o.push({ k: 'box', x: zx - 1.5, y: zy - 1.5, w: 3, d: 2.4, h: 2.6, color: 0xbfc4cc, windows: 0x2a3040 }); o.push({ k: 'box', x: zx + 1.6, y: zy - 1, w: 0.8, d: 1.6, h: 1, color: 0x9a9fa8 }); },
    highway: () => { o.push({ k: 'ground', pts: sq(zx - 2.5, zy - 0.8, 5, 1.6), color: 0x55555f }); for (let i = 0; i < 5; i++) o.push({ k: 'box', x: zx - 2.2 + i, y: zy - 0.5 + r.next() * 0.4, w: 0.7, d: 0.4, h: 0.4, color: r.pick([0x8a3a3a, 0x3a5a8a, 0x8a8a3a, 0x5a5a5a]) }); },
    depot: () => { for (let i = 0; i < 3; i++) o.push({ k: 'box', x: zx - 2.2 + i * 1.5, y: zy - 2, w: 1.2, d: 2.6, h: 1.4, color: 0x5a6a4a, roof: 'gable', roofColor: 0x4a5a3a }); o.push({ k: 'box', x: zx + 1.6, y: zy + 1, w: 0.5, d: 0.5, h: 3, color: 0x6a6a5a }); },
  };
  looks[id]();
  return o;
}
