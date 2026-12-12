import { useEffect, useRef, useState } from 'preact/hooks';
import { endDay, newGame } from '../sim/game';
import type { GameState, ResourceKey } from '../sim/types';
import { t, type Lang } from '../i18n';

import { Game, SAVE, type Save } from './Game';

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

