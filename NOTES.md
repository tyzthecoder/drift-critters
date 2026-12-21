# Drift Critters: where things are at

Branch: `phase1-wip`. Never push to `main` until it's tested.

## Test it

1. `git pull`, then `npx serve .` in this folder, then open the link in Chrome.
2. Jump straight into a race: `?quick=city&driver=cat&vehicle=kart` (tracks: `lakeside`, `autumn`, `graveyard`, `city`, `oasis`, `aviator`; add `&level=hard`).
3. `check-models.html` shows every driver in every vehicle from four sides.
4. `test.html` runs the driving checks (it takes a few minutes, it races bots on every track).
5. `?test` stops the game clock so automated tests can step it with `game.advance(seconds)`.

## Done

- **Phase 1:** stretched select preview fixed (drawn into its own viewport right of the menu, 3/4 angle), drivers sit upright in every vehicle,
  tricks, rocket start, slipstream, skid marks, speed lines, FOV punch on boost, boost stretch, twin boost flames, dust that matches the ground,
  synthesized sounds for anything without a file (ting per tier, whoosh, landing, wall, trick, thunder, smash). Soft shadows.
- **Track system (track.js):** road point tags `deck`, `roof`, `gap`, `stairs`, `tunnel`, `open`; raised roads on pillars, road over road,
  walls with a top and bottom (cars drive over and under them), fall-off detection with a rescue balloon, track forces (`track.forces`),
  per-frame animations (`track.animations`), themes in `js/themes/` (city, desert, sky), paved split paths (`shortcut.paved`, `split: true`).
- **Phase 2: City Scramble** to the drawing: start between buildings, roundabout, tunnel into the car park, spiral up, rooftops with a gap jump,
  down a huge staircase, back through the city. Shops and flats, billboards, pigeons that fly off, market alley shortcut.
- **Phase 3: Outback Oasis** to the drawing: towers, step pyramid with torches, treasure and wobbling mummies, oasis with palms,
  whirlpool sand pit, cacti, heat haze.
- **Phase 4: Aviator Danger** to the drawing: floating road over pink clouds, giant balloon with ropes at turn 1, split path
  (sharp with a speed pad and no barriers, or wide with push panels), descent into a storm with rain and lightning, climb back out.
- **Phase 5:** 8 drivers in 4 teams with stats and Blender models, team chips on the select screen, 8 racers in team pairs,
  team colours on the minimap, team score on the results.
- **Smashables:** cones, fences, bushes, pumpkins, gravestones, crates, barrels, bins, clay pots and hay bales fly off when hit and come back later
  (`BREAKABLE` in track.js; procedural ones in props.js).
- **Music:** a different tune per track made in code (`look.music`, music.js), Music on/off button.

## Half done / not started

- **Phase 6:** Grand Prix cups, standings, podium, Time Trial with ghost. `cup` is already set on each new track
  (`city`, `desert`, `grass`) and `POINTS` is in race.js.
- **Phase 7:** the other 9 tracks. Lakeside, Maple Ridge and Gloomy Graveyard are still "Classic" and can be reworked into the cups.
- **Phase 8:** settings screen with volume sliders and controls, gamepad check, a full bug hunt on real hardware.

## Numbers to play with

- Driving: `TUNING` in car.js (try `driftGrip`, `topSpeed`, `acceleration`, `boostSpeed`, `grip`).
- Camera: `CAMERA` in camera.js. Shadows: `SHADOWS` in sky.js. Bots: `BOTS` in bots.js.
- City: `CITY` in themes/city.js. Desert pit and mummies: `DESERT` in themes/desert.js. Sky clouds, storm, push panels: `SKY` in themes/sky.js.
- Smashables: `BREAKABLE` and `SMASH` in track.js.


## Phase 6: game modes (done)
- Play → pick a mode: **Grand Prix**, **Single Race** or **Time Trial**.
- Grand Prix: 3 cups (City, Sand Desert, Grasslands) of 4 races, in `CUPS` in js/tracks.js. Until Phase 7 adds their own tracks, each cup uses the classic tracks plus its new track as the last race.
  Points 15/12/10/8/6/4/2/1, same 8 racers every race, the leader starts at the front, results show + points and totals plus team standings, then a 3D podium with the top 3 and a spinning gold cup. Best trophy per cup and difficulty is saved and shown on the cup card.
- Time Trial: just you. Your run is recorded (20 snapshots a second) and saved as a see-through ghost when it beats your record. Best whole-race times are saved per track and shown on track cards.
- Tuning: `GHOST` and `PODIUM` in js/main.js.

## Phase 7: 9 new tracks (done)
Each cup now has 4 of its own tracks, its big one last (CUPS in js/tracks.js). Classic tracks stay in Single Race / Time Trial.
- City Cup: Rush Hour (buses crossing, park shortcut), Neon Nights (night, 2 tunnels, alley shortcut), Skyway Works (raised flyover, 2 gap jumps), City Scramble
- Sand Desert Cup: Dune Drift (2 sand pits, tumbleweeds), Canyon Chase (rock towers, rock tunnel, rolling boulders), Tomb Rush (night, pyramid with 10 mummies), Outback Oasis
- Grasslands Cup: Windmill Meadows (turning windmills, cows and sheep crossing), Mushroom Hollow (twilight forest, bouncy mushrooms), Crab Cove (beach, bay bridge, crabs), Aviator Danger
- New gimmicks any track can use: js/themes/gimmicks.js (crossers: cow, sheep, bus, tumbleweed, boulder, crab; windmills; mushrooms). Tuning in GIMMICKS.
- All 9 tested with 8 bots: everyone finishes, 0 to 3 put-backs per race.
- Models you could make in Blender to replace the code-drawn ones: cow, sheep, bus, tumbleweed, boulder, crab, windmill, bouncy mushroom.

## Phase 8 (quick version, done)
Settings screen from the title and pause menus: volume and music sliders, sound/music/pixel toggles, controls list. Gamepad: RT or A to go, LT or B to brake, RB/LB/X to drift.

## Phase 9: online multiplayer (first version, done)
- Title → Online: pick a driver and ride, then Host a lobby (you get a 4-letter code) or Join with a friend's code. Up to 8 racers, bots fill the rest. The host picks the track and presses Start.
- js/online.js, uses PeerJS (browsers connect straight to each other; the free PeerJS server only introduces them). The host runs the bots and sends every kart 20 times a second. Tuning in ONLINE.
- Tested here with 2 players through a local PeerJS server (?peerserver=localhost:9000). Not tested over the real internet yet.
- Single races only for now (no online Grand Prix). Some school/work wifi blocks direct connections.
