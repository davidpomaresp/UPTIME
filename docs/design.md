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

## Balance snapshot (bots, 100 seeds)

| strategy | avg weeks | max |
|---|---|---|
| honest | 7.0 | 17 |
| liar | 6.4 | 14 |
| tyrant | 1.0 | 2 |
| idle | 3.0 | 6 |

Known gaps: water and power have no income yet (needs repairs to the waterworks and reactor), and the tyrant path is not viable yet (fear grows too slowly). Both are phase 2.
