# Design notes

The full design document lives outside the repo (Claude Doc "UPTIME — Documento de diseño").
This file keeps the rules the code implements, so the code can be checked against them.

- Attention is the scarce resource: 8 turns a day. Watch 1, reply 1, read a private chat 1, falsify/correct a figure 1, repair wall 2, law 2, scavenge 3, pledge 0 (one a week).
- Night is for incidents, day is for decisions. Bad weather, low trust and no curfew mean more incidents.
- Secret meetings happen where there are no cameras. Raids hit the gate and the weakest wall segment.
- Witnesses with some trust in you report part of what you missed.
- Lying: each night, residents whose job lets them check a figure may catch the lie. Chance grows with the size of the lie and their sharpness. A caught lie costs them 20 trust and their friends 8.
- Vote every 7 days: trust + fear above 60 (fear also wins votes) − rebel penalty + noise ≥ 45. Under 50 % yes, you are switched off.
- Wall: 8 segments, decay with weather, repair costs food (workers leave the farms).
- Grace period: the first vote is at the end of week 2.
- Squads (3): trust 0..100 visible, honesty hidden. Trust 70+ films: fog lifts, report is exact. Otherwise a dishonest squad under-reports or skims 30-60 %. Checks cost 1 turn: count (catches skimming 90 %), interrogate (45 %), chat (80 %, 15 % chance they notice). Caught: trust -25, half the loot recovered. Two clean checks: trust +8. Each unquestioned trip: +2.
- Plants: waterworks and reactor wear 0.6/0.5 a day (more in storms); repair +25 for 10 parts. Power at 0 blinds every camera.
- Laws build fear every night they are in force (curfew +2.5, rationing +1); fear above 50 wins votes.

## Balance snapshot (bots, 200 seeds, capped at 30 weeks)

| strategy | avg weeks | max |
|---|---|---|
| honest (checks squads, repairs) | 9.9 | 30+ |
| liar | 8.5 | 30+ |
| tyrant | 7.5 | 13 |
| idle | 3.0 | 7 |

Next balance work: the tyrant path should be able to last but end badly; honest play should reach 25-30 weeks more often with good decisions.
