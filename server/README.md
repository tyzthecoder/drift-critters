# The worldwide Time Trial server

A Cloudflare Worker (`worker.js`) with a D1 database, on the free plan. When the free plan is used up for the day the list answers with an error until midnight UTC: it never costs anything unless somebody switches the account to a paid plan.

| File | What it is |
| --- | --- |
| `worker.js` | the addresses below, tickets and the database |
| `check.js` | whether a run can be real; `VERSION`, the driving that new times are for |
| `roads.json` | made by `node tools/make-roads.mjs`: start lines, gates and top speed |
| `migrations/` | the database. `0002` holds everything that could be read from the first server |
| `import-run.mjs` | for the owner: puts one earlier run on the list |

Drivers, cars and upgrades come straight from `js/roster.js` and `js/garage-economy.js`.

## Changing something
1. Change it, and run `node --test tests/server.test.mjs` (needs `three`, see NOTES.md). It drives every map and tries to cheat.
2. In this folder: `npx wrangler deploy`. A new database file in `migrations/` first: `npx wrangler d1 migrations apply DB --remote`. Never edit a migration that has been used.
3. **Publish the server before the game**, always after a new map, driver, car, route or top speed. A changed map also needs `node tools/make-roads.mjs`; the test says so.

**New driving** (`VERSION` in js/world-trials.js): change `VERSION` in `check.js`, put it in front of `ALL` in `worker.js`, and leave the one before in `TAKEN` for a while: people have older games open, and their times go on the older list. Old times stay, under "Before the current driving". Nothing has to be deleted, ever. If the top speed or the strongest boost changed too, `flatOut` needs the older numbers for the older driving.

Try it here: `npx wrangler d1 migrations apply DB --local`, then `npx wrangler dev`. Copy of the live database: `npx wrangler d1 export drift-critters-leaderboard --remote --output backup.sql`. D1 can also go back up to 7 days: `npx wrangler d1 time-travel`.

## What it answers
- `GET /api/records?track=&version=`: `rows` (the best of every player, by the fingerprint of their browser and never by name, top 50) and `older`, the times from before.
- `GET /api/replay?id=`
- `version` is `handling-8`, or `handling-6` from a game that is still open.
- `POST /api/start` `{version, device, nickname, track, driver, vehicle, mods}`: a ticket. `mods` is at most three of topSpeed, acceleration, grip, drift, weight.
- `POST /api/submit` `{version, device, ticket, time, laps, rescues, replay}`
- `POST /api/delete` `{device}`: everything that browser sent.
- `POST /api/import`: the owner only.

## What keeps cheats out
A ticket works once, for two hours, for one browser and for the driver, car and upgrades it was asked for. The run can't have taken longer than the time since the ticket. The recording has to pass every gate of all three laps in order, cross the line when the lap times say so, and never be faster than that very car can go. This refuses made-up and edited runs. It can't prove that a person was driving: somebody who writes a program that drives the real game would get through.

## Importing an earlier run
`node server/import-run.mjs <backup.json> <track> <nickname> <server address>` asks for the secret; with `--check` it only looks. The secret is `IMPORT_KEY`, set with `npx wrangler secret put IMPORT_KEY`. It is not in this repository and shouldn't be. Without it, importing is off.
