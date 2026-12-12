# UPTIME

> You are the AI running the last city. Every week, its people vote on whether to keep you switched on.

*[Español abajo](#español)*

UPTIME is a narrative city-management game. You never walk the streets: you see the city only through your own interface (cameras with blind spots, public figures, residents' messages) and you have only **8 turns of attention per day**. At night things happen whether you watch or not. Every Sunday the residents vote. Lose the vote and you are switched off.

You can be honest, you can lie with the public figures (residents with the right jobs may catch you), or you can rule by fear. The city remembers.

## Status

**Phase 2: playable in the browser.** A living city (isometric or top-down, one click to switch), a windowed interface, and squads you have to learn to trust. The same simulation core also runs in the terminal.

**Play it:** https://davidpomaresp.github.io/UPTIME/

What is in:

- 40 to 80 residents (bell around 55, or chosen), diverse origins, ages, jobs, friendships and memory
- 16 districts, some without cameras (blind spots)
- food, water, power and medicine that run out
- a city wall in 8 segments; raids hit the weakest one, weather wears it down
- night incidents (fights, thefts, secret meetings, fires, raids) and residents who hint at what you missed
- a public panel you can falsify, and residents who catch the lie and tell their friends
- reading private chats, at the risk of being found out
- laws (curfew, rationing), weekly pledges, a public decision log
- weather by season with a 3-week forecast
- three squads with trust levels: a trusted squad (70+) films the trip and lifts the fog over that place; any other squad comes back with only its word, and may hide part of the loot
- ways to check a report: count the warehouse, question the squad separately, read their chat (they may notice)
- six places outside the wall hidden in fog until filmed
- a waterworks and a reactor that wear down and need spare parts that only squads bring; no power means every camera goes dark
- laws that build fear night after night: ruling by fear is a real (and costly) path
- open cases: every fight, theft, secret meeting, sick resident, fire, escape attempt, hungry neighbour, birth, known rebel or lying squad becomes a case with options; ignore it and it resolves on its own, usually badly
- work priority (farms, plants, wall), new cameras for blind spots, public apologies, polls, births
- design rule: every problem the game shows has a visible fix ([docs/problemas.md](docs/problemas.md))
- a city view in PixiJS with people walking, day and night, rain, snow and fog, blind spots, fires and raids you saw
- draggable windows: resources with sparklines, messages with avatars, squads, city, Irene the technician, log, ticker
- Spanish and English from day one

## Run it

```bash
npm install
npm run play             # play in the terminal (Spanish)
npm run play -- --en     # English
npm run dev              # the game in the browser at localhost:5173
npm test                 # unit tests (Vitest)
npm run bots             # balance bots: honest, liar, tyrant, idle
```

## Stack

TypeScript (strict) · Vite · Vitest · PixiJS (city) · Preact (windows) · a pure, seeded simulation core with no DOM dependency, so the same code runs in the CLI, the browser, the tests and the balance bots. The city is described once in world units and projected either isometric or top-down. Planned: SQLite in the browser with an in-game SQL terminal, Python for balance analysis and the dialogue pipeline.

```
src/sim     simulation core (rng, residents, night, wall, lies, vote)
src/i18n    Spanish and English strings
src/cli     terminal prototype and balance bots
src/web     Preact interface; src/web/city is the PixiJS city (layout, geometry, view)
tests       Vitest
docs        design notes
```

## Roadmap

0–1 · Core simulation in the console ✓
2 · City view (isometric and top-down), windowed interface, squads with trust and video ✓ ← **here**
3 · Residents with real dialogue (curated bank + memory), generations
4 · Resistance, Irene the technician, the creator mystery, other cities
5 · Endings, epilogue, tutorial, music and sound
6 · Balance, playtesting, localisation polish
7 · Release on itch.io, then Steam

## License

MIT

---

## Español

> Eres la IA que gobierna la última ciudad. Cada semana sus vecinos votan si te mantienen encendida.

UPTIME es un juego narrativo de gestión. Nunca pisas la calle: ves la ciudad solo a través de tu interfaz (cámaras con puntos ciegos, datos públicos, mensajes de los vecinos) y tienes **8 turnos de atención al día**. De noche pasan cosas las mires o no. Cada domingo se vota. Si pierdes, te apagan.

Puedes ser honesta, mentir con los datos públicos (los vecinos con el oficio adecuado pueden pillarte) o gobernar con miedo. La ciudad se acuerda.

**Estado: fase 2, jugable en el navegador** (https://davidpomaresp.github.io/UPTIME/). Ciudad viva en isométrica o cenital, ventanas arrastrables, pelotones en los que tienes que aprender a confiar, niebla exterior, plantas de agua y luz, y la muralla. En local: `npm install` y `npm run dev` (o `npm run play` para la consola).
