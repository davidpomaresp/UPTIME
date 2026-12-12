import { useEffect, useRef, useState } from 'preact/hooks';
import { act, alive, averageTrust, DAYS_PER_WEEK, endDay, week, weakestWall, type Action } from '../sim/game';
import { filming, squadMembers, unverified, FILM_TRUST } from '../sim/squads';
import type { DistrictId, GameState, Incident, Pledge, ResourceKey, ZoneId } from '../sim/types';
import { t, type Lang } from '../i18n';
import { CityView } from './city/CityView';
import type { View } from './city/geom';
import { Avatar, Bar, Spark, Win } from './Window';
import { ireneLine } from './irene';
import { blockReason, openCases, optionsFor } from '../sim/cases';
import type { Case, Focus } from '../sim/types';

const RES: ResourceKey[] = ['food', 'water', 'power', 'meds'];
const RES_COLOR: Record<ResourceKey, string> = { food: '#6ee7b7', water: '#60a5fa', power: '#5ce1e6', meds: '#ff7ab6' };
const WEATHER_ICON: Record<string, string> = { fog: '🌫', rain: '🌧', storm: '⛈', clear: '☀', heat: '🔥', snow: '❄' };
const WALL_SIDE = { es: ['norte', 'norte', 'este', 'este', 'sur', 'sur', 'oeste', 'oeste'], en: ['north', 'north', 'east', 'east', 'south', 'south', 'west', 'west'] };
export const SAVE = 'uptime-save-v3';
const GUIDE = 'uptime-guide-seen';

interface Feed { text: string; tone: 'ok' | 'bad' | 'info' }
export interface Save { s: GameState; history: Record<ResourceKey, number[]>; feed: Feed[] }
type WinId = 'resources' | 'messages' | 'squads' | 'city' | 'log' | 'cases';
interface Alert { level: 'red' | 'amber' | 'info'; text: string; action?: { label: string; run: () => void } }
interface NightSummary { day: number; seen: Incident[]; missed: number; events: string[] }

export function Game(props: { lang: Lang; setLang: (l: Lang) => void; save: Save; onQuit: () => void }) {
  const { lang } = props;
  const L = (k: string, p: Record<string, string | number> = {}, v = 0) => t(lang, k, p, v);
  const ref = useRef<Save>(props.save);
  const [, force] = useState(0);
  const rerender = () => force((n) => n + 1);
  const cityEl = useRef<HTMLDivElement>(null);
  const city = useRef<CityView | null>(null);
  const [view, setView] = useState<View>(() => (new URLSearchParams(location.search).get('view') === 'top' ? 'top' : 'iso'));
  const [glitch, setGlitch] = useState(false);
  const [target, setTarget] = useState<Record<number, ZoneId>>({});
  const [wins, setWins] = useState<Record<WinId, boolean>>({ resources: true, messages: true, squads: false, city: false, log: false, cases: true });
  const [pop, setPop] = useState<{ id: DistrictId; x: number; y: number } | null>(null);
  const [night, setNight] = useState<NightSummary | null>(null);
  const [guide, setGuide] = useState(() => !localStorage.getItem(GUIDE) && !new URLSearchParams(location.search).has('noguide'));
  const [toast, setToast] = useState<Feed | null>(null);
  const s = ref.current.s;

  const toggle = (w: WinId, force?: boolean) => setWins((o) => ({ ...o, [w]: force ?? !o[w] }));
  const persist = () => localStorage.setItem(SAVE, JSON.stringify(ref.current));
  const push = (text: string, tone: Feed['tone'] = 'info') => { ref.current.feed.unshift({ text, tone }); ref.current.feed.length = Math.min(ref.current.feed.length, 60); };
  const flash = () => { setGlitch(true); setTimeout(() => setGlitch(false), 280); };
  const showToast = (f: Feed) => { setToast(f); setTimeout(() => setToast((cur) => (cur === f ? null : cur)), 4200); };

  const run = (a: Action) => {
    setPop(null);
    try {
      const results = act(s, a);
      const lines = results.map((r) => ({ text: L(r.key, r.params), tone: (/caught|exposed|noticed|lost/.test(r.key) ? 'bad' : 'ok') as Feed['tone'] }));
      lines.forEach((l) => push(l.text, l.tone));
      if (lines.length) showToast({ text: lines.map((l) => l.text).join(' '), tone: lines.some((l) => l.tone === 'bad') ? 'bad' : 'ok' });
    } catch (e) {
      const raw = String((e as Error).message);
      const msg = raw.startsWith('need.') ? L(raw) : raw;
      push(msg, 'bad'); showToast({ text: msg, tone: 'bad' }); flash();
    }
    city.current?.update(s, lang);
    persist();
    rerender();
  };

  const nextDay = () => {
    setPop(null);
    const before = s.log.length;
    const day = s.day;
    city.current?.playNight();
    const incidents = endDay(s);
    const events = s.log.slice(before).map((e) => L(e.key, e.params));
    events.forEach((e) => push('· ' + e, 'info'));
    for (const k of RES) ref.current.history[k].push(s.resources[k]);
    setNight({ day, seen: incidents.filter((i) => i.seen), missed: incidents.filter((i) => !i.seen).length, events });
    flash();
    city.current?.update(s, lang);
    persist();
    rerender();
  };

  useEffect(() => {
    let live = true;
    CityView.create(cityEl.current!).then((c) => {
      if (!live) { c.destroy(); return; }
      city.current = c;
      c.onDistrict = (id, x, y) => setPop({ id, x, y });
      c.setView(view);
      c.update(s, lang);
    });
    return () => { live = false; city.current?.destroy(); city.current = null; };
  }, []);
  useEffect(() => { city.current?.setView(view); }, [view]);
  useEffect(() => { city.current?.update(s, lang); }, [lang]);

  const people = alive(s);
  const msgs = s.messages.filter((m) => m.day === s.day);
  const daysToVote = DAYS_PER_WEEK - (((s.day - 1) % DAYS_PER_WEEK) + 1);
  const voteWeek = week(s) >= 2;
  const trust = Math.round(averageTrust(s));
  const pledgedThisWeek = s.promises.some((p) => p.week === week(s));
  const segName = (i: number) => `${i + 1} (${WALL_SIDE[lang][i]})`;
  const cases = openCases(s);
  const caseParams = (c: Case) => ({ name: s.residents[c.who[0] ?? -1]?.name ?? '—', district: c.district, squad: s.squads[c.squad ?? -1]?.name ?? '' });
  const CaseOpts = (p: { c: Case }) => (
    <span class="acts">{optionsFor(p.c).map((o) => {
      const block = blockReason(s, p.c, o.id);
      return <button key={o.id} class={`tiny ${o.id === 'arrest' || o.id === 'disperse' || o.id === 'guards' || o.id === 'punish' ? 'warn' : ''}`} disabled={!!block || o.cost > s.turnsLeft} title={block ? L(block) : ''}
        onClick={() => run({ type: 'case', case: p.c.id, option: o.id })}>{L(`opt.${p.c.kind}.${o.id}`)} · {o.cost || L('web.free')}</button>;
    })}</span>
  );

  // ---------------------------------------------------------------- alerts: what is urgent, with the button to fix it
  const alerts: Alert[] = [];
  const weak = weakestWall(s);
  if (weak.hp <= 0) alerts.push({ level: 'red', text: L('web.alert.breach', { n: segName(weak.id) }), action: { label: L('web.do.repair'), run: () => run({ type: 'repairWall', segment: weak.id }) } });
  else if (weak.hp < 35) alerts.push({ level: 'amber', text: L('web.alert.wall', { n: segName(weak.id), hp: Math.round(weak.hp) }), action: { label: L('web.do.repair'), run: () => run({ type: 'repairWall', segment: weak.id }) } });
  for (const plant of ['waterworks', 'reactor'] as const) {
    if (s.infra[plant] >= 45) continue;
    const text = L('web.alert.plant', { plant: L(`d.${plant}`), hp: Math.round(s.infra[plant]) }) + (s.scrap < 10 ? ' ' + L('web.alert.noParts') : '');
    alerts.push({ level: s.infra[plant] < 25 ? 'red' : 'amber', text, action: s.scrap >= 10 ? { label: L('web.do.repair'), run: () => run({ type: 'repairInfra', plant }) } : { label: L('web.do.squads'), run: () => toggle('squads', true) } });
  }
  const foodDays = Math.floor(s.resources.food / Math.max(1, people.length * 0.8));
  if (foodDays < 6) alerts.push({ level: foodDays < 3 ? 'red' : 'amber', text: L('web.alert.food', { days: foodDays }), action: { label: L('web.do.squads'), run: () => toggle('squads', true) } });
  if (s.resources.meds < 15) alerts.push({ level: 'amber', text: L('web.alert.meds', { n: s.resources.meds }), action: { label: L('web.do.squads'), run: () => toggle('squads', true) } });
  for (const k of RES) if (s.lies[k]) alerts.push({ level: 'info', text: L('web.alert.lie', { resource: k }), action: { label: L('web.do.correct'), run: () => run({ type: 'correct', resource: k }) } });
  const pending = unverified(s)[0];
  if (pending) alerts.push({ level: 'info', text: L('web.alert.report', { squad: L(s.squads[pending.squad]!.name) }), action: pending.checks.includes('count') ? { label: L('web.do.squads'), run: () => toggle('squads', true) } : { label: L('web.do.count'), run: () => run({ type: 'verify', report: pending.id, how: 'count' }) } });
  if (cases.length) alerts.push({ level: 'info', text: L('web.alert.cases', { n: cases.length }), action: { label: L('web.do.cases'), run: () => toggle('cases', true) } });
  if (voteWeek && daysToVote === 0) alerts.push({ level: 'info', text: L('web.alert.vote', { trust }) });

  const popDistrict = pop ? s.districts.find((d) => d.id === pop.id) : undefined;
  const popPeople = pop ? people.filter((r) => r.district === pop.id).length : 0;

  return (
    <div class={`game ${glitch ? 'glitching' : ''}`}>
      <div class="city" ref={cityEl} />
      <nav class="top">
        <span class="logo"><span class="pulse" />UPTIME</span>
        <span>{L('web.day', { day: s.day, week: week(s) })}</span>
        <span class="clock">{String(8 + Math.floor((8 - s.turnsLeft) * 1.5)).padStart(2, '0')}:{(8 - s.turnsLeft) % 2 ? '30' : '00'}</span>
        <span class="weather">{WEATHER_ICON[s.weather]} {L(`w.${s.weather}`)}
          <span class="fc">{L('web.forecast')}: {s.forecast.map((f, i) => <span key={i} title={`${[90, 70, 50][i]}%`} style={{ opacity: [1, 0.75, 0.5][i] }}>{WEATHER_ICON[f]}</span>)}</span>
        </span>
        <span class="turns">{L('web.turns')} {Array.from({ length: 8 }, (_, i) => <i key={i} class={i < s.turnsLeft ? 'on' : ''} />)}</span>
        <span>{L('web.trust')} <b style={{ color: trust >= 55 ? 'var(--mint)' : trust >= 40 ? 'var(--violet)' : 'var(--pink)' }}>{trust}</b></span>
        {s.lastPoll && <span class="dim small">📊 {s.lastPoll.pct}%</span>}
        <span class="vote">{voteWeek ? (daysToVote === 0 ? L('web.voteToday') : L('web.vote', { n: daysToVote })) : L('web.vote', { n: daysToVote + DAYS_PER_WEEK })}</span>
        <span class="spacer" />
        <span class="toggle">
          <button class={view === 'iso' ? 'on' : ''} onClick={() => setView('iso')}>{L('web.iso')}</button>
          <button class={view === 'top' ? 'on' : ''} onClick={() => setView('top')}>{L('web.top')}</button>
        </span>
        <button onClick={() => props.setLang(lang === 'es' ? 'en' : 'es')}>{lang === 'es' ? 'EN' : 'ES'}</button>
        <button class="end" onClick={nextDay} disabled={!!s.over}>{L('web.endDay')} ⏵</button>
      </nav>

      {/* Irene and the alerts: what matters right now, each with its button. */}
      <div class="briefing">
        <div class="irene-line">
          <svg viewBox="0 0 40 40" class="face"><circle cx="20" cy="20" r="19" fill="#2a2150" /><circle cx="20" cy="16" r="7" fill="#c98a6a" /><path d="M8 36c2-8 22-8 24 0" fill="#5ce1e6" /><path d="M12 14c0-7 16-7 16 0l-2-3h-12z" fill="#3a2a2a" /></svg>
          <p><b>Irene</b> {L(ireneLine(s))}</p>
        </div>
        {alerts.slice(0, 4).map((a, i) => (
          <div key={i} class={`alert ${a.level}`}>
            <span>{a.text}</span>
            {a.action && <button class="tiny" onClick={a.action.run}>{a.action.label}</button>}
          </div>
        ))}
      </div>

      <Win title={L('web.w.resources')} x={16} y={64} w={330} accent="var(--mint)" open={wins.resources} onToggle={() => toggle('resources')}>
        {RES.map((k) => (
          <div class="res" key={k}>
            <span class="rname" style={{ color: RES_COLOR[k] }}>{L(`r.${k}`)}</span>
            <Spark values={ref.current.history[k]} color={RES_COLOR[k]} />
            <span class="num" title={L('web.real')}>{s.resources[k]}</span>
            <span class={`num pub ${s.lies[k] ? 'lie' : ''}`} title={L('web.public')}>{s.published[k]}</span>
            {s.lies[k]
              ? <button class="tiny" onClick={() => run({ type: 'correct', resource: k })}>{L('web.correct')}</button>
              : <button class="tiny warn" title="×1.5" onClick={() => run({ type: 'falsify', resource: k, value: Math.round(s.resources[k] * 1.5 + 20) })}>{L('web.fake')}</button>}
          </div>
        ))}
        <div class="legend"><span>{L('web.real')}</span><span>{L('web.public')}</span></div>
      </Win>

      <Win title={L('web.dock.city')} x={360} y={180} w={340} accent="var(--violet)" open={wins.city} onToggle={() => toggle('city')}>
        <h4>{L('web.wall')}</h4>
        <div class="wall">{s.wall.map((w) => (
          <div key={w.id} class={`seg ${w.hp <= 0 ? 'breach' : ''}`}>
            <span class="segname" title={segName(w.id)}>{w.id + 1}{WALL_SIDE[lang][w.id]![0]!.toUpperCase()}</span>
            <Bar value={w.hp} />
            <span class="num">{Math.round(w.hp)}%</span>
            <button class="tiny" disabled={w.hp >= 100} onClick={() => run({ type: 'repairWall', segment: w.id })}>{L('web.repair')}</button>
          </div>
        ))}</div>
        <p class="dim small">{L('web.do.repair')} (+25 %, −8 {L('r.food')})</p>
        <h4>{L('web.plants')} · {L('web.scrap')} {s.scrap}</h4>
        {(['waterworks', 'reactor'] as const).map((p) => (
          <div class="plant" key={p}>
            <span>{L(`d.${p}`)}</span><Bar value={s.infra[p]} /><span class="num">{Math.round(s.infra[p])}%</span>
            <button class="tiny" disabled={s.scrap < 10} onClick={() => run({ type: 'repairInfra', plant: p })}>{L('web.repair')} · 2</button>
          </div>
        ))}
        <h4>{L('web.focus')}</h4>
        <div class="row">{(['balanced', 'farms', 'plants', 'wall'] as Focus[]).map((f) => (
          <button key={f} class={`tiny ${s.focus === f ? 'on' : ''}`} disabled={s.focus === f} onClick={() => run({ type: 'focus', focus: f })}>{L(`web.focus.${f}`)}</button>
        ))}</div>
        <h4>{L('web.cityActs')}</h4>
        <div class="row">
          <button class="tiny" onClick={() => run({ type: 'apologize' })}>{L('web.apologize')}</button>
          <button class="tiny" onClick={() => run({ type: 'poll' })}>{L('web.poll')}</button>
          {s.lastPoll && <span class="dim small">{L('web.pollResult', { day: s.lastPoll.day, pct: s.lastPoll.pct })}</span>}
        </div>
        <h4>{L('web.laws')}</h4>
        <div class="row">
          <button class={`tiny ${s.laws.curfew ? 'on' : ''}`} onClick={() => run({ type: 'law', law: 'curfew' })}>{L('web.curfew')} · 2</button>
          <button class={`tiny ${s.laws.rationing ? 'on' : ''}`} onClick={() => run({ type: 'law', law: 'rationing' })}>{L('web.rationing')} · 2</button>
        </div>
        <h4>{L('web.pledge')}</h4>
        {pledgedThisWeek ? <p class="dim small">{L('web.pledgeDone')}</p> : (
          <div class="row">{(['promise.doubleRations', 'promise.noOneOutside', 'promise.fixWall'] as Pledge['key'][]).map((k) => (
            <button key={k} class="tiny" onClick={() => run({ type: 'pledge', key: k })}>{L(k)}</button>
          ))}</div>
        )}
      </Win>

      <Win title={L('web.w.cases')} x={16} y={262} w={330} accent="var(--coral)" badge={cases.length} open={wins.cases} onToggle={() => toggle('cases')}>
        {cases.length === 0 && <p class="dim">{L('web.noCases')}</p>}
        <ul class="cases">{cases.map((c) => (
          <li key={c.id} class={`case ${c.kind}`}>
            <div class="case-head"><b>{L(`case.title.${c.kind}`, caseParams(c))}</b><span class="dim small">{c.expires === s.day ? L('web.expiresToday') : L('web.expires', { n: c.expires - s.day })}</span></div>
            <CaseOpts c={c} />
          </li>
        ))}</ul>
      </Win>

      <Win title={L('web.w.feed')} x={16} y={560} w={330} accent="var(--sky)" open={wins.log} onToggle={() => toggle('log')}>
        <ul class="feed">{ref.current.feed.slice(0, 20).map((f, i) => <li key={i} class={f.tone}>{f.text}</li>)}</ul>
      </Win>

      <Win title={L('web.w.messages')} x={-356} y={64} w={340} accent="var(--pink)" badge={msgs.length} open={wins.messages} onToggle={() => toggle('messages')}>
        {msgs.length === 0 && <p class="dim">{L('web.noMessages')}</p>}
        <ul class="msgs">
          {msgs.map((m, i) => {
            const r = s.residents[m.from];
            const tag = m.key.startsWith('hint') ? 'hint' : m.key.startsWith('report') ? 'report' : m.key.includes('caughtLie') || m.key.includes('angry') ? 'angry' : m.key.includes('thanks') ? 'thanks' : 'msg';
            return (
              <li key={i} class={tag}>
                {r && <Avatar name={r.name} origin={r.origin} trust={r.trust} />}
                <div>
                  <p>{L(m.key, m.params, m.from + i)}</p>
                  {m.caseId !== undefined && cases.some((c) => c.id === m.caseId) && <CaseOpts c={s.cases[m.caseId]!} />}
                  {r?.alive && !m.key.startsWith('report') && (
                    <span class="acts">
                      <button class="tiny" onClick={() => run({ type: 'reply', resident: r.id })}>{L('web.reply')} · 1</button>
                      <button class="tiny warn" onClick={() => run({ type: 'readPrivate', resident: r.id })}>{L('web.readChat')} · 1</button>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Win>

      <Win title={L('web.w.outside')} x={-356} y={330} w={340} accent="var(--cyan)" badge={unverified(s).length} open={wins.squads} onToggle={() => toggle('squads')}>
        {s.squads.map((q) => {
          const members = squadMembers(s, q);
          return (
            <div class="squad" key={q.id}>
              <div class="sq-head">
                <b>{L(q.name)}</b>
                <span class={`chip ${filming(q) ? 'video' : 'word'}`}>{L(filming(q) ? 'ui.squad.video' : 'ui.squad.word')}</span>
                <span class="dim">{q.outUntil !== null ? L('ui.squad.out') : members.map((m) => m.name.split(' ')[0]).join(', ')}</span>
              </div>
              <div class="sq-trust"><Bar value={q.trust} color={filming(q) ? 'var(--mint)' : 'var(--pink)'} /><span class="mark" style={{ left: `${FILM_TRUST}%` }} /><span class="num">{Math.round(q.trust)}</span></div>
              {q.outUntil === null && members.length >= 2 && (
                <div class="send">
                  <select value={target[q.id] ?? s.zones[0]!.id} onChange={(e) => setTarget({ ...target, [q.id]: (e.target as HTMLSelectElement).value as ZoneId })}>
                    {s.zones.map((z) => <option key={z.id} value={z.id}>{z.revealed ? `◉ ${L(`z.${z.id}`)} · ${z.food}/${z.meds}/${z.scrap} · ⚠${Math.round(z.danger * 100)}%` : `? ${L(`z.${z.id}`)}`}</option>)}
                  </select>
                  <button class="tiny" onClick={() => run({ type: 'sendSquad', squad: q.id, zone: target[q.id] ?? s.zones[0]!.id })}>{L('web.send')} · 2</button>
                </div>
              )}
            </div>
          );
        })}
        <h4>{L('web.pending')}</h4>
        {unverified(s).length === 0 && <p class="dim small">{L('web.noPending')}</p>}
        {unverified(s).map((r) => (
          <div class="report" key={r.id}>
            <span>#{r.id} {L(s.squads[r.squad]!.name)} · {L(`z.${r.zone}`)} · {r.claimed.food}/{r.claimed.meds}/{r.claimed.scrap}</span>
            <span class="acts">{(['count', 'interrogate', 'chat'] as const).map((h) => (
              <button key={h} class="tiny" disabled={r.checks.includes(h)} onClick={() => run({ type: 'verify', report: r.id, how: h })}>{L(`ui.check.${h}`)} · 1</button>
            ))}</span>
          </div>
        ))}
      </Win>

      {/* Dock: every kind of action is one click away. */}
      <div class="dock">
        <button class={wins.resources ? 'on' : ''} onClick={() => toggle('resources')}>📊 {L('web.dock.resources')}</button>
        <button class={wins.cases ? 'on' : ''} onClick={() => toggle('cases')}>⚑ {L('web.dock.cases')}{cases.length ? <span class="count">{cases.length}</span> : null}</button>
        <button class={wins.messages ? 'on' : ''} onClick={() => toggle('messages')}>✉ {L('web.dock.messages')}{msgs.length ? <span class="count">{msgs.length}</span> : null}</button>
        <button class={wins.squads ? 'on' : ''} onClick={() => toggle('squads')}>🎒 {L('web.dock.squads')}{unverified(s).length ? <span class="count">{unverified(s).length}</span> : null}</button>
        <button class={wins.city ? 'on' : ''} onClick={() => toggle('city')}>🧱 {L('web.dock.city')}{weak.hp < 35 ? <span class="count red">!</span> : null}</button>
        <button class={wins.log ? 'on' : ''} onClick={() => toggle('log')}>📜 {L('web.dock.log')}</button>
        <span class="dock-hint">👁 {L('web.clickDistrict')}</span>
        <button onClick={() => setGuide(true)}>? {L('web.dock.help')}</button>
      </div>

      <footer class="ticker"><div>{s.log.slice(-8).reverse().map((e, i) => <span key={i}>◆ {L(e.key, e.params)}</span>)}</div></footer>

      {toast && <div class={`toast ${toast.tone}`} onClick={() => setToast(null)}>{toast.text}</div>}

      {/* Menu when you click a district on the map. */}
      {pop && popDistrict && (
        <div class="pop" style={{ left: `${Math.min(pop.x + 8, window.innerWidth - 270)}px`, top: `${Math.min(pop.y + 8, window.innerHeight - 220)}px` }}>
          <header><b>{L(`d.${pop.id}`)}</b><button class="min" onClick={() => setPop(null)}>×</button></header>
          <p class="dim small">{L('web.pop.people', { n: popPeople })}</p>
          {popDistrict.camera && s.resources.power > 0
            ? <button onClick={() => run({ type: 'watch', district: pop.id })}>👁 {L('web.pop.watch')}</button>
            : <p class="blindnote">{L('web.pop.blind')}</p>}
          {!popDistrict.camera && <button disabled={s.scrap < 15} onClick={() => run({ type: 'installCamera', district: pop.id })}>📷 {L('web.pop.camera')}</button>}
          {pop.id === 'farms' && <button disabled={s.focus === 'farms'} onClick={() => run({ type: 'focus', focus: 'farms' })}>🌾 {L('web.pop.focusFarms')}</button>}
          {cases.filter((c) => c.district === pop.id).map((c) => (
            <div class="popcase" key={c.id}><b>{L(`case.title.${c.kind}`, caseParams(c))}</b><CaseOpts c={c} /></div>
          ))}
          {pop.id === 'gate' && <button onClick={() => { setPop(null); toggle('squads', true); }}>🎒 {L('web.pop.squads')}</button>}
          {pop.id === 'gate' && <button onClick={() => { setPop(null); toggle('city', true); }}>🧱 {L('web.pop.wall')}</button>}
          {(pop.id === 'waterworks' || pop.id === 'reactor') && (
            <button disabled={s.scrap < 10} onClick={() => run({ type: 'repairInfra', plant: pop.id as 'waterworks' | 'reactor' })}>🔧 {L('web.pop.repair')} ({Math.round(s.infra[pop.id as 'waterworks' | 'reactor'])}%)</button>
          )}
        </div>
      )}

      {/* The night, summed up in one card instead of a flood of lines. */}
      {night && !s.over && (
        <div class="modal" onClick={() => setNight(null)}>
          <div class="card" onClick={(e) => e.stopPropagation()}>
            <h3>🌙 {L('web.night.title', { day: night.day })}</h3>
            {night.seen.length === 0 && night.missed === 0 && night.events.length === 0 && <p>{L('web.night.none')}</p>}
            {night.seen.length > 0 && <><h4>{L('web.night.seen')}</h4><ul>{night.seen.map((i) => <li key={i.id}>{L(`incident.${i.kind}`, { district: i.district })}</li>)}</ul></>}
            {night.missed > 0 && <p class="missed">{L('web.night.missed', { n: night.missed })}</p>}
            {night.events.length > 0 && <ul class="events">{night.events.map((e, i) => <li key={i}>{e}</li>)}</ul>}
            <button class="primary" onClick={() => setNight(null)}>{L('web.night.ok')}</button>
          </div>
        </div>
      )}

      {guide && (
        <div class="modal">
          <div class="card guide">
            <h3>{L('web.guide.title')}</h3>
            <ol>{[1, 2, 3, 4, 7, 5, 6].map((n) => <li key={n}>{L(`web.guide.${n}`)}</li>)}</ol>
            <button class="primary" onClick={() => { localStorage.setItem(GUIDE, '1'); setGuide(false); }}>{L('web.guide.ok')}</button>
          </div>
        </div>
      )}

      {s.over && (
        <div class="over">
          <div class="card">
            <div class="glitch" data-text={L('web.over')}>{L('web.over')}</div>
            <p>{L(s.over.reason === 'vote' ? 'epi.vote' : 'epi.empty', { week: Math.ceil(s.over.day / 7), yes: s.over.yes, total: s.over.total })}</p>
            <p>{s.liesCaught ? L('epi.lies', { n: s.liesCaught }) : L('epi.noLies')}</p>
            {s.log.some((e) => e.key.startsWith('log.law')) && <p>{L('epi.laws')}</p>}
            <p class="dim">{L('epi.after')}</p>
            <p class="dim small">{people.length} · seed {s.seed}</p>
            <button class="primary" onClick={props.onQuit}>{L('web.newGame')}</button>
          </div>
        </div>
      )}
    </div>
  );
}
