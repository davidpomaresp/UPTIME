/**
 * Phase 1 prototype: the whole game in a terminal.
 *   npm run play            (Spanish)
 *   npm run play -- --en    (English)
 *   npm run play -- --seed 42 --pop 60
 */
import { createInterface } from 'node:readline/promises';
import { stdin, stdout, argv } from 'node:process';
import { act, alive, averageTrust, endDay, newGame, week, weakestWall, type Action } from '../sim/game';
import { DISTRICTS } from '../sim/data';
import { t, type Lang } from '../i18n';
import type { GameState, ResourceKey, Squad, Zone } from '../sim/types';
import { filming, squadMembers, unverified } from '../sim/squads';

const arg = (name: string) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const lang: Lang = argv.includes('--en') ? 'en' : 'es';
const seed = Number(arg('--seed') ?? Date.now() % 1e9);
const pop = arg('--pop') ? Number(arg('--pop')) : undefined;
const s: GameState = newGame({ seed, population: pop });
const rl = createInterface({ input: stdin, output: stdout });
const say = (key: string, p: Record<string, string | number> = {}, v = 0) => console.log(t(lang, key, p, v));
const RES: ResourceKey[] = ['food', 'water', 'power', 'meds'];
const C = { cyan: '\x1b[36m', violet: '\x1b[35m', mint: '\x1b[32m', pink: '\x1b[95m', dim: '\x1b[2m', off: '\x1b[0m' };

async function ask(q: string): Promise<string> { return (await rl.question(q)).trim(); }
async function pickNumber(q: string, max: number): Promise<number | null> {
  const n = Number(await ask(q));
  return Number.isInteger(n) && n >= 0 && n < max ? n : null;
}

function header(): void {
  console.log(`\n${C.cyan}━━━ ${t(lang, 'ui.title')} ━━━${C.off}`);
  say('ui.day', { day: s.day, week: week(s), weather: s.weather, turns: s.turnsLeft });
  console.log(C.mint + t(lang, 'ui.resources', { ...s.resources }) + C.off);
  console.log(C.violet + t(lang, 'ui.published', { ...s.published }) + C.off);
  say('ui.wall', { hp: Math.round(weakestWall(s).hp), trust: Math.round(averageTrust(s)) });
  say('ui.infra', { water: Math.round(s.infra.waterworks), power: Math.round(s.infra.reactor), scrap: s.scrap });
  console.log(C.cyan + t(lang, 'ui.squads') + C.off);
  for (const q of s.squads) console.log('  ' + squadLine(q));
}

function squadLine(q: Squad): string {
  const state = [t(lang, q.outUntil === null ? 'ui.squad.home' : 'ui.squad.out'), t(lang, filming(q) ? 'ui.squad.video' : 'ui.squad.word')].join(', ');
  return t(lang, 'ui.squad', { name: t(lang, q.name), trust: Math.round(q.trust), state }) + ` (${squadMembers(s, q).map((m) => m.name.split(' ')[0]).join(', ')})`;
}
function zoneLine(z: Zone): string {
  return z.revealed ? t(lang, 'ui.zone.seen', { zone: z.id, food: z.food, meds: z.meds, scrap: z.scrap, danger: Math.round(z.danger * 100) }) : t(lang, 'ui.zone.fog', { zone: z.id });
}

function showNight(): void {
  console.log(`\n${C.pink}${t(lang, 'ui.messages')}${C.off}`);
  const today = s.messages.filter((m) => m.day === s.day);
  if (!today.length) say('ui.none');
  today.forEach((m, i) => console.log('  ' + t(lang, m.key, m.params, m.from + i)));
}

async function chooseAction(): Promise<Action | 'end' | null> {
  console.log(C.dim + t(lang, 'ui.menu') + C.off);
  const c = await ask(t(lang, 'ui.prompt'));
  const people = alive(s);
  const listPeople = () => people.slice(0, 20).forEach((r, i) => console.log(`  ${i}. ${r.name} (${r.age}, ${r.job}, ${t(lang, `d.${r.district}`)}) ♥${r.trust}`));
  switch (c) {
    case '0': return 'end';
    case '1': {
      DISTRICTS.forEach((d, i) => console.log(`  ${i}. ${t(lang, `d.${d.id}`)}${d.camera ? '' : ' ✕'}`));
      const i = await pickNumber('# ', DISTRICTS.length);
      const d = i === null ? undefined : DISTRICTS[i];
      return d ? { type: 'watch', district: d.id } : null;
    }
    case '2': case '3': {
      listPeople();
      const i = await pickNumber('# ', Math.min(20, people.length));
      const r = i === null ? undefined : people[i];
      return r ? { type: c === '2' ? 'reply' : 'readPrivate', resident: r.id } : null;
    }
    case '4': case '5': {
      RES.forEach((k, i) => console.log(`  ${i}. ${t(lang, `r.${k}`)}`));
      const i = await pickNumber('# ', RES.length);
      const k = i === null ? undefined : RES[i];
      if (!k) return null;
      if (c === '5') return { type: 'correct', resource: k };
      const v = Number(await ask('= '));
      return Number.isFinite(v) ? { type: 'falsify', resource: k, value: v } : null;
    }
    case '6': {
      s.wall.forEach((w) => console.log(`  ${w.id}. ${Math.round(w.hp)} %`));
      const i = await pickNumber('# ', s.wall.length);
      return i === null ? null : { type: 'repairWall', segment: i };
    }
    case '7': {
      console.log(`  0. curfew ${s.laws.curfew ? '✓' : ''}\n  1. rationing ${s.laws.rationing ? '✓' : ''}`);
      const i = await pickNumber('# ', 2);
      return i === null ? null : { type: 'law', law: i === 0 ? 'curfew' : 'rationing' };
    }
    case '8': {
      const keys = ['promise.doubleRations', 'promise.noOneOutside', 'promise.fixWall'] as const;
      keys.forEach((k, i) => console.log(`  ${i}. ${t(lang, k)}`));
      const i = await pickNumber('# ', keys.length);
      const k = i === null ? undefined : keys[i];
      return k ? { type: 'pledge', key: k } : null;
    }
    case '9': {
      s.squads.forEach((q, i) => console.log(`  ${i}. ${squadLine(q)}`));
      const reps = unverified(s);
      reps.forEach((r, i) => console.log(`  v${i}. #${r.id} ${t(lang, r.squad >= 0 ? s.squads[r.squad]!.name : '')} · ${t(lang, `z.${r.zone}`)} · ${r.checks.map((c) => t(lang, `ui.check.${c}`)).join(', ')}`));
      const c2 = await ask('# ');
      if (c2.startsWith('v')) {
        const rep = reps[Number(c2.slice(1))];
        if (!rep) return null;
        const hows = ['count', 'interrogate', 'chat'] as const;
        hows.forEach((h, i) => console.log(`  ${i}. ${t(lang, `ui.check.${h}`)}`));
        const h = await pickNumber('# ', 3);
        return h === null ? null : { type: 'verify', report: rep.id, how: hows[h]! };
      }
      const q = s.squads[Number(c2)];
      if (!q) return null;
      s.zones.forEach((z, i) => console.log(`  ${i}. ${zoneLine(z)}`));
      const zi = await pickNumber('# ', s.zones.length);
      return zi === null ? null : { type: 'sendSquad', squad: q.id, zone: s.zones[zi]!.id };
    }
    case '10': {
      console.log(`  0. ${t(lang, 'd.waterworks')} ${Math.round(s.infra.waterworks)} %\n  1. ${t(lang, 'd.reactor')} ${Math.round(s.infra.reactor)} %`);
      const i = await pickNumber('# ', 2);
      return i === null ? null : { type: 'repairInfra', plant: i === 0 ? 'waterworks' : 'reactor' };
    }
    default: return null;
  }
}

say('log.boot', { n: alive(s).length });
console.log(C.dim + `seed ${seed}` + C.off);
while (!s.over) {
  header();
  showNight();
  while (true) {
    const a = await chooseAction();
    if (a === 'end') break;
    if (!a) continue;
    try {
      for (const r of act(s, a)) console.log(C.cyan + '› ' + t(lang, r.key, r.params) + C.off);
    } catch (e) { console.log(C.pink + String((e as Error).message) + C.off); }
    if (s.turnsLeft <= 0) break;
  }
  const seenBefore = s.log.length;
  endDay(s);
  for (const e of s.log.slice(seenBefore)) console.log(C.dim + '· ' + t(lang, e.key, e.params) + C.off);
}
const o = s.over!;
say(o.reason === 'vote' ? 'ui.over.vote' : 'ui.over.empty', { day: o.day, yes: o.yes, total: o.total });
rl.close();
