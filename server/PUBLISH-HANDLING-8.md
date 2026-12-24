# Publishing the handling-8 server

Paste this into a session on a computer that is logged in to the Cloudflare account (`npx wrangler login`). The server must be live before the game.

> In the `server` folder of drift-critters, branch `phase1-wip`, publish the worldwide server for the driving update. Do the steps in order and stop at the first thing that is not as described. Never delete or change a record.
>
> 1. **Backup**: `npx wrangler d1 export drift-critters-leaderboard --remote --output ../../handling-6-backup.sql` (outside the repository: it holds fingerprints of players' secrets). Check it has an `INSERT INTO "records"` line for every row of `npx wrangler d1 execute DB --remote --command "SELECT version, track, COUNT(*) FROM records GROUP BY 1, 2"`. Keep that table for step 5.
> 2. **Test**: `node --test tests/server.test.mjs` in the main folder (needs `three`, see NOTES.md).
> 3. **Migration**: `npx wrangler d1 migrations list DB --remote` must show only `0003_ticket_version.sql`. Then `npx wrangler d1 migrations apply DB --remote`. It adds one column to `tickets` and touches no record. The server that is live now works with it.
> 4. **Deploy**: `npx wrangler deploy`. To go back: `npx wrangler rollback`; the extra column can stay.
> 5. **Check**, reading only: the counts from step 1 are the same or higher. `/api/records?track=lakeside&version=handling-8` answers `version: handling-8`, no `rows` yet, and the handling-6 and handling-2 times under `older`. `&version=handling-6` still has its `rows`. A replay from `older` loads with `/api/replay?id=`.
> 6. Say what you saw. Don't publish the game and don't send test times to the live list.

What changes for the game: `version` may be `handling-8` or `handling-6` in `/api/start`, `/api/submit` and `/api/import`. Each has its own list, and a ticket only counts for the one it was asked for. Everything else about the answers and checks stays: maps, drivers, cars, at most three upgrades, the clock, the gates and the top speed of that very car.

Once nobody has an older game open any more, `handling-6` can come out of `TAKEN` in check.js. Its times stay.
