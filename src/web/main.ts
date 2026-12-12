/**
 * Minimal browser shell for the phase 1 prototype. The real interface
 * (PixiJS city + windowed UI) replaces this in phase 2; for now it proves
 * the same simulation core runs in the browser.
 */
import { act, alive, averageTrust, endDay, newGame, week, weakestWall, type Action } from '../sim/game';
import { DISTRICTS } from '../sim/data';
import { t, type Lang } from '../i18n';
import type { ResourceKey } from '../sim/types';

const lang: Lang = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'es';
document.documentElement.lang = lang;
const s = newGame({});
const feed: string[] = [];
const app = document.getElementById('app')!;
const RES: ResourceKey[] = ['food', 'water', 'power', 'meds'];
const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

function run(a: Action): void {
  try { for (const r of act(s, a)) feed.unshift(t(lang, r.key, r.params)); }
  catch (e) { feed.unshift(String((e as Error).message)); }
  if (s.turnsLeft <= 0) night();
  render();
}
function night(): void {
  const before = s.log.length;
  endDay(s);
  for (const e of s.log.slice(before)) feed.unshift('· ' + t(lang, e.key, e.params));
}

function render(): void {
  const max = Math.max(...RES.map((k) => Math.max(s.resources[k], s.published[k])), 1);
  const msgs = s.messages.filter((m) => m.day === s.day);
  app.innerHTML = `
    <header><span class="pulse"></span><h1>UPTIME</h1>
      <span class="dim">${esc(t(lang, 'ui.day', { day: s.day, week: week(s), weather: s.weather, turns: s.turnsLeft }))}</span></header>
    <section class="panel"><h2>${lang === 'es' ? 'Recursos' : 'Resources'}</h2><div class="bars">
      ${RES.map((k) => `<div><span>${esc(t(lang, `r.${k}`))}</span><span class="bar"><i style="width:${(100 * s.resources[k]) / max}%"></i></span>
        <span class="${s.lies[k] ? 'lie' : ''}">${s.published[k]}${s.lies[k] ? ' ⚠' : ''}</span></div>`).join('')}
    </div><p class="dim">${esc(t(lang, 'ui.wall', { hp: Math.round(weakestWall(s).hp), trust: Math.round(averageTrust(s)) }))} · ${alive(s).length} 👤</p></section>
    <section class="panel"><h2>${esc(t(lang, 'ui.messages'))}</h2><ul>
      ${msgs.length ? msgs.map((m, i) => `<li>${esc(t(lang, m.key, m.params, m.from + i))}</li>`).join('') : `<li class="dim">${esc(t(lang, 'ui.none'))}</li>`}
    </ul></section>
    <section class="actions">
      ${DISTRICTS.filter((d) => d.camera).slice(0, 6).map((d) => `<button data-a='${JSON.stringify({ type: 'watch', district: d.id })}'>👁 ${esc(t(lang, `d.${d.id}`))}</button>`).join('')}
      <button data-a='${JSON.stringify({ type: 'repairWall', segment: weakestWall(s).id })}'>🧱 ${lang === 'es' ? 'Reparar muralla' : 'Repair wall'} (2)</button>
      <button data-a='{"type":"scavenge"}'>🎒 ${lang === 'es' ? 'Rastrear fuera' : 'Scavenge'} (3)</button>
      <button data-a='{"type":"law","law":"curfew"}'>🌙 ${lang === 'es' ? 'Toque de queda' : 'Curfew'} (2)</button>
      <button class="end" data-end>${lang === 'es' ? 'Terminar el día' : 'End the day'}</button>
    </section>
    <section class="panel" style="grid-column:1/-1"><h2>Log</h2><ul>${feed.slice(0, 12).map((f) => `<li>${esc(f)}</li>`).join('')}</ul></section>
    ${s.over ? `<p class="over">${esc(t(lang, s.over.reason === 'vote' ? 'ui.over.vote' : 'ui.over.empty', { ...s.over }))}</p>` : ''}`;
  app.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach((b) => { b.onclick = () => run(JSON.parse(b.dataset.a!) as Action); });
  app.querySelector<HTMLButtonElement>('button[data-end]')!.onclick = () => { night(); render(); };
}
render();
