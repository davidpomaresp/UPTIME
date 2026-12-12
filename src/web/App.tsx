import { useEffect, useRef, useState } from 'preact/hooks';
import { act, alive, averageTrust, DAYS_PER_WEEK, endDay, newGame, week, type Action } from '../sim/game';
import { filming, squadMembers, unverified, FILM_TRUST } from '../sim/squads';
import { DISTRICTS } from '../sim/data';
import type { GameState, Pledge, ResourceKey, ZoneId } from '../sim/types';
import { t, type Lang } from '../i18n';
import { CityView } from './city/CityView';
import type { View } from './city/geom';
import { Avatar, Bar, Spark, Win } from './Window';
import { ireneLine } from './irene';

const RES: ResourceKey[] = ['food', 'water', 'power', 'meds'];
const RES_COLOR: Record<ResourceKey, string> = { food: '#6ee7b7', water: '#60a5fa', power: '#5ce1e6', meds: '#ff7ab6' };
const WEATHER_ICON: Record<string, string> = { fog: '🌫', rain: '🌧', storm: '⛈', clear: '☀', heat: '🔥', snow: '❄' };
const SAVE = 'uptime-save-v2';

interface Feed { text: string; tone: 'ok' | 'bad' | 'info' }
interface Save { s: GameState; history: Record<ResourceKey, number[]>; feed: Feed[] }

export function App() {
  const [lang, setLang] = useState<Lang>(() => (new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'es'));
  // ?seed=N starts a game at once (handy for sharing a run and for screenshots).
  const [game, setGame] = useState<Save | null>(() => {
    const q = new URLSearchParams(location.search);
    if (!q.has('seed')) return null;
    const s = newGame({ seed: Number(q.get('seed')) });
    if (q.has('days')) for (let i = 0; i < Number(q.get('days')); i++) { if (q.has('reveal')) s.zones.forEach((z, k) => { z.revealed = k % 2 === 0; }); endDay(s); }
    return { s, history: { food: [s.resources.food], water: [s.resources.water], power: [s.resources.power], meds: [s.resources.meds] }, feed: [] };
  });
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  if (!game) return <Start lang={lang} setLang={setLang} onStart={setGame} />;
  return <Game lang={lang} setLang={setLang} save={game} onQuit={() => { localStorage.removeItem(SAVE); setGame(null); }} />;
}

function Start(props: { lang: Lang; setLang: (l: Lang) => void; onStart: (g: Save) => void }) {
  const [pop, setPop] = useState<number | null>(null);
  const saved = localStorage.getItem(SAVE);
  const L = (k: string, p = {}) => t(props.lang, k, p);
  const start = () => {
    const s = newGame(pop ? { population: pop } : {});
    props.onStart({ s, history: { food: [s.resources.food], water: [s.resources.water], power: [s.resources.power], meds: [s.resources.meds] }, feed: [] });
  };
  return (
    <main class="start">
      <div class="glitch" data-text="UPTIME">UPTIME</div>
      <p class="tag">{L('web.tagline')}</p>
      <p class="premise">{L('web.premise')}</p>
      <label class="pop">{L('web.population')}: <b>{pop ?? L('web.random')}</b>
        <input type="range" min={39} max={80} value={pop ?? 39} onInput={(e) => { const v = Number((e.target as HTMLInputElement).value); setPop(v < 40 ? null : v); }} />
      </label>
      <div class="row">
        <button class="primary" onClick={start}>{L('web.start')}</button>
        {saved && <button onClick={() => props.onStart(JSON.parse(saved) as Save)}>{L('web.continue')}</button>}
        <button onClick={() => props.setLang(props.lang === 'es' ? 'en' : 'es')}>{props.lang === 'es' ? 'English' : 'Español'}</button>
      </div>
    </main>
  );
}

function Game(props: { lang: Lang; setLang: (l: Lang) => void; save: Save; onQuit: () => void }) {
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
  const s = ref.current.s;

  const persist = () => localStorage.setItem(SAVE, JSON.stringify(ref.current));
  const push = (text: string, tone: Feed['tone'] = 'info') => { ref.current.feed.unshift({ text, tone }); ref.current.feed.length = Math.min(ref.current.feed.length, 60); };
  const run = (a: Action) => {
    try {
      for (const r of act(s, a)) push(L(r.key, r.params), r.key.includes('caught') || r.key.includes('exposed') || r.key.includes('noticed') || r.key.includes('lost') ? 'bad' : 'ok');
    } catch (e) { push(String((e as Error).message), 'bad'); flash(); }
    city.current?.update(s, lang);
    persist();
    rerender();
  };
  const flash = () => { setGlitch(true); setTimeout(() => setGlitch(false), 280); };
  const nextDay = () => {
    const before = s.log.length;
    city.current?.playNight();
    endDay(s);
    for (const e of s.log.slice(before)) push('· ' + L(e.key, e.params), e.key.includes('death') || e.key.includes('breach') || e.key.includes('Broken') || e.key.includes('Caught') ? 'bad' : 'info');
    for (const k of RES) ref.current.history[k].push(s.resources[k]);
    flash();
    city.current?.update(s, lang);
    persist();
    rerender();
  };

  useEffect(() => {
    let alive = true;
    CityView.create(cityEl.current!).then((c) => {
      if (!alive) { c.destroy(); return; }
      city.current = c;
      c.onDistrict = (id) => run({ type: 'watch', district: id });
      c.setView(view);
      c.update(s, lang);
    });
    return () => { alive = false; city.current?.destroy(); city.current = null; };
  }, []);
  useEffect(() => { city.current?.setView(view); }, [view]);
  useEffect(() => { city.current?.update(s, lang); }, [lang]);

  const people = alive(s);
  const msgs = s.messages.filter((m) => m.day === s.day);
  const daysToVote = DAYS_PER_WEEK - (((s.day - 1) % DAYS_PER_WEEK) + 1);
  const voteWeek = week(s) >= 2;
  const trust = Math.round(averageTrust(s));
  const pledgedThisWeek = s.promises.some((p) => p.week === week(s));
  const W = typeof window !== 'undefined' ? window.innerWidth : 1440;
  const right = Math.max(820, W - 360);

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
        <span class="vote">{voteWeek ? (daysToVote === 0 ? L('web.voteToday') : L('web.vote', { n: daysToVote })) : L('web.vote', { n: daysToVote + DAYS_PER_WEEK })}</span>
        <span class="spacer" />
        <span class="toggle">
          <button class={view === 'iso' ? 'on' : ''} onClick={() => setView('iso')}>{L('web.iso')}</button>
          <button class={view === 'top' ? 'on' : ''} onClick={() => setView('top')}>{L('web.top')}</button>
        </span>
        <button onClick={() => props.setLang(lang === 'es' ? 'en' : 'es')}>{lang === 'es' ? 'EN' : 'ES'}</button>
        <button class="end" onClick={nextDay} disabled={!!s.over}>{L('web.endDay')} ⏵</button>
      </nav>

      <Win title={L('web.w.resources')} x={16} y={64} w={330} accent="var(--mint)">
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

      <Win title={L('web.w.irene')} x={16} y={270} w={330} accent="var(--violet)">
        <div class="irene">
          <svg viewBox="0 0 40 40" class="face"><circle cx="20" cy="20" r="19" fill="#2a2150" /><circle cx="20" cy="16" r="7" fill="#c98a6a" /><path d="M8 36c2-8 22-8 24 0" fill="#5ce1e6" /><path d="M12 14c0-7 16-7 16 0l-2-3h-12z" fill="#3a2a2a" /></svg>
          <div>
            <p>{L(ireneLine(s))}</p>
            <div class="wave">{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ animationDelay: `${(i * 37) % 600}ms` }} />)}</div>
          </div>
        </div>
      </Win>

      <Win title={L('web.w.feed')} x={16} y={420} w={330} accent="var(--sky)">
        <ul class="feed">{ref.current.feed.slice(0, 14).map((f, i) => <li key={i} class={f.tone}>{f.text}</li>)}</ul>
        <p class="dim small">{L('web.clickDistrict')}</p>
      </Win>

      <Win title={L('web.w.messages')} x={right} y={64} w={340} accent="var(--pink)" badge={msgs.length}>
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

      <Win title={L('web.w.outside')} x={right} y={400} w={340} accent="var(--cyan)" badge={unverified(s).length}>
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
              <button key={h} class="tiny" disabled={r.checks.includes(h)} onClick={() => run({ type: 'verify', report: r.id, how: h })}>{L(`ui.check.${h}`)}</button>
            ))}</span>
          </div>
        ))}
      </Win>

      <Win title={L('web.w.city')} x={16} y={680} w={330} accent="var(--violet)" closed>
        <h4>{L('web.wall')}</h4>
        <div class="wall">{s.wall.map((w) => (
          <button key={w.id} class="seg" title={`${Math.round(w.hp)}%`} onClick={() => run({ type: 'repairWall', segment: w.id })}>
            <Bar value={w.hp} /><span>{w.id + 1}</span>
          </button>
        ))}</div>
        <h4>{L('web.plants')} · {L('web.scrap')} {s.scrap}</h4>
        {(['waterworks', 'reactor'] as const).map((p) => (
          <div class="plant" key={p}>
            <span>{L(`d.${p}`)}</span><Bar value={s.infra[p]} /><span class="num">{Math.round(s.infra[p])}%</span>
            <button class="tiny" disabled={s.scrap < 10} onClick={() => run({ type: 'repairInfra', plant: p })}>{L('web.repair')} · 2</button>
          </div>
        ))}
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
        <h4>{L('web.w.cameras')}</h4>
        <div class="cams">{DISTRICTS.map((d) => (
          <button key={d.id} class={`tiny ${d.camera && s.resources.power > 0 ? '' : 'blind'}`} disabled={!d.camera || s.resources.power === 0} onClick={() => run({ type: 'watch', district: d.id })}>{L(`d.${d.id}`)}</button>
        ))}</div>
      </Win>

      <footer class="ticker"><div>{s.log.slice(-8).reverse().map((e, i) => <span key={i}>◆ {L(e.key, e.params)}</span>)}</div></footer>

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
