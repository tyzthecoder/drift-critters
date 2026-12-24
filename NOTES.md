# Drift Critters: where things are at

Branch: `phase1-wip`. Never push to `main` until it's tested.

## Test it

1. `git pull`, then `npx serve .` in this folder, then open the link in Chrome.
2. Jump straight into a race: `?quick=city&driver=cat&vehicle=kart` (tracks: `lakeside`, `autumn`, `moonlight`, `rushhour`, `neon`, `skyway`, `city`,
   `dunes`, `canyon`, `tomb`, `oasis`, `windmill`, `mushroom`, `cove`, `aviator`; add `&level=hard`).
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
- Shortcut mouths: `JOIN` and `MOUTH` in track.js. Barriers: `RAIL_REACH`, `RAMP_FENCE`. Trees and rocks near the road: `SOLID_CLEAR`.
- Boost pads: `PADS` in track.js (put a track's own pads exactly where drawn with `padsAsDrawn: true`, change how many with `padCount`).
- Corner signs, tyres, shortcut flags, grandstand: `DECOR` in themes/decor.js. Canyon walls, mesas, beach, toadstools, herds, sky islands: `SCENERY` in themes/scenery.js
  (each track asks for them with `scenery: { ... }` in tracks.js).


## Phase 6: game modes (done)
- Play → pick a mode: **Grand Prix**, **Single Race** or **Time Trial**.
- Grand Prix: 3 cups (City, Sand Desert, Grasslands) of 4 races, in `CUPS` in js/tracks.js. Until Phase 7 adds their own tracks, each cup uses the classic tracks plus its new track as the last race.
  Points 15/12/10/8/6/4/2/1, same 8 racers every race, the leader starts at the front, results show + points and totals plus team standings, then a 3D podium with the top 3 and a spinning gold cup. Best trophy per cup and difficulty is saved and shown on the cup card.
- Time Trial: just you. Your run is recorded (20 snapshots a second) and saved as a see-through ghost when it beats your record. Best whole-race times are saved per track and shown on track cards.
- Tuning: `GHOST` and `PODIUM` in js/main.js.

## Phase 7: 9 new tracks (done)
Each cup now has 4 of its own tracks, its big one last (CUPS in js/tracks.js). Classic tracks stay in Single Race / Time Trial.
- City Cup: Rush Hour (4 buses in traffic, park shortcut), Neon Nights (night, 2 tunnels, alley shortcut), Skyway Works (raised flyover, 2 gap jumps), City Scramble
- Sand Desert Cup: Dune Drift (2 sand pits, tumbleweeds), Canyon Chase (rock towers, rock tunnel, rolling boulders), Tomb Rush (night, pyramid with 10 mummies), Outback Oasis
- Grasslands Cup: Windmill Meadows (turning windmills, cows and sheep crossing), Mushroom Hollow (twilight forest, bouncy mushrooms), Crab Cove (beach, bay bridge, crabs), Aviator Danger
- New gimmicks any track can use: js/themes/gimmicks.js (crossers: cow, sheep, tumbleweed, boulder, crab; windmills; mushrooms). Tuning in GIMMICKS.
- All 9 tested with 8 bots: everyone finishes, 0 to 3 put-backs per race.
- Models you could make in Blender to replace the code-drawn ones: cow, sheep, bus, tumbleweed, boulder, crab, windmill, bouncy mushroom.

## Phase 8 (quick version, done)
Settings screen from the title and pause menus: volume and music sliders, sound/music/pixel toggles, controls list. Gamepad: RT or A to go, LT or B to brake, RB/LB/X to drift.

## Phase 9: online multiplayer (first version, done)
- Title → Online: pick a driver and ride, then Host a lobby (you get a 4-letter code) or Join with a friend's code. Up to 8 racers, bots fill the rest. The host picks the track and presses Start.
- js/online.js, uses PeerJS (browsers connect straight to each other; the free PeerJS server only introduces them). The host runs the bots and sends every kart 20 times a second. Tuning in ONLINE.
- Tested here with 2 players through a local PeerJS server (?peerserver=localhost:9000). Not tested over the real internet yet.
- Single races only for now (no online Grand Prix). Some school/work wifi blocks direct connections.

## Phase 10: all 15 tracks tested and improved (done)
Every track raced with 8 bots for 3 laps on Hard, Normal and Easy, with every bot forced down the shortcut too, and looked at every few seconds.
Now 0 put-backs in almost every race (1 in about 30: a bot too slow for Aviator's gap), and all 91 checks in test.html pass.
- **Fixed for every track (track.js, bots.js, race.js, car.js):** shortcut mouths sit on the grass edge instead of under it, and merge alongside the main road at the end;
  progress on a shortcut follows the main road where they meet (bots used to get lost on Gloomy Graveyard); "Wrong way!" no longer shows on split paths;
  barriers carry on where the rail steps in or out, run beside water, fence the ramps up to raised roads, and are taller than they look so karts can't hop over;
  no columns or trees on or right beside the roads; a boost can't push you faster than its cap while drifting through the air;
  put-backs never land in a sand pit; bots back out when stuck, steer round sand pits, buses, cows, crabs and mummies, only join a shortcut at its mouth,
  and drop a boost rather than fly off a corner.
- **Shortcuts redesigned** so they fork and merge at gentle angles and are worth taking: Lakeside, Gloomy Graveyard, City Scramble (market alley), Canyon Chase (riverbed),
  Skyway Works (building site), Rush Hour, Dune Drift, Tomb Rush, Windmill Meadows, Mushroom Hollow, Crab Cove, a smoother Aviator split, and a new one on Outback Oasis.
- **Every track:** chevron signs and tyre stacks round the big drift corners, flags + painted arrows + an arrow sign at every shortcut, a grandstand of fans at the start
  (all smashable except the stand), boost pads moved to the exits of the big drift corners, the five tightest hairpins opened up.
- **Scenery:** canyon walls on Canyon Chase, mesas on the desert tracks, palms and sunshades on Crab Cove and Lakeside, giant toadstools in Mushroom Hollow,
  cows and sheep grazing on Windmill Meadows and Maple Ridge, floating islands and little balloons round Aviator Danger.
- Tunnels, the pyramid, towers and canyon walls are solid for the camera.

## Phase 11: online lobby upgrade (done)
- The lobby shows the chosen track's layout, name, cup and blurb to everybody; the host steps through tracks with arrows or the list.
- You pick your driver and ride with cards (the same choice as the menus), see the stat bars and the 3D turntable of your driver in your ride beside the lobby.
- The player list shows each player's name, driver, ride, team colour and a mini stat summary. The Grip stat is called Handling now.
- Tested with two browsers through a local PeerJS server (`?peerserver=127.0.0.1:9000`): join, change picks, change track, start, race.

## Testing without a screen
A Node harness (outside the repo) builds tracks and runs whole bot races in a second or two per track, logging every put-back with where and why,
draws top-down maps of roads, walls and props, and drives Chrome with puppeteer (SwiftShader) using `?test` and `game.advance()` for screenshots.
test.html also runs in Node with a tiny fake `document`.


## Playtest update: safety rails, impacts and Drift Challenge

- Outback Oasis / Tomb Rush: pyramid masonry is carved around the actual road corridor; the lower tiers no longer cover the route, and doorway lintels run across rather than along the road.
- Cow and mummy impacts cause a brief spin-out, with a contact cooldown. Moving hazards follow the fixed physics clock, including in headless tests.
- City Scramble: continuous climbing rails and explicit recovery when a kart falls to a lower level. Progress cannot advance while falling.
- Aviator Danger: removed the pad right on the open sharp bend, lowered the jump ramp slightly, and stopped boosts adding forward acceleration in midair. Existing momentum is retained with modest airborne steering.
- **Drift Challenge:** Play → Drift Challenge. Three solo laps, forward clean drifts earn chain points, multiplier builds while drifting, bank automatically after a short break. Hard impacts and rescues lose pending points. Each track has bronze/silver/gold targets and its own saved best score.
- Hold **C** (gamepad left stick click) for a rear view. Reduced motion is available in Settings. Drift meter now labels the current boost tier and the lap timer shows the last lap delta against your previous best.
- Solo time-trial records are independent of normal races; existing ghosts retain their recorded times. Waiting for online players no longer advances the race countdown.
- Regression checks in test.html exercise mummy/cow collisions, pyramid corridor clearance, car park rescue, jump landing at four approach speeds and drift score behavior.

## Career & practice update

- **Critter Career** on the title screen: lifetime completed event stats, podiums/wins, clean finishes, drift boosts and tricks, distance, per-track mastery and 13 milestones. Completing milestones unlocks cosmetic-only palettes for all three rides.
- Pick unlocked paint on the ride screen before Single Race, Grand Prix, Sprint, Time Trial, Drift Challenge or Practice. Online races keep their existing coordinated colours and do not award offline career milestones. Career starts tracking from this update; prior time-trial and race records are preserved.
- **Sprint:** one lap against the pack, with its own saved records. **Free Practice:** endless solo laps with no countdown or result submission, a driving coach and live technique stats.
- HUD displays the next rival's distance and a race progress bar. Results show drift boosts, tricks landed, rescues, maximum speed and new paint unlocks.
- WebGL startup now displays a useful error rather than hanging on Loading when the browser cannot create a context.

## Driving Feel & Time Trial Rankings

- Steering has weight-dependent angular response, acceleration responds to the pedal progressively, and braking/coasting preserve momentum. Surface-specific tyre grip and a short recovery on drift exit improve the transition from slide to grip.
- Four-speed automatic transmission with shift hysteresis and a small torque dip, engine revs/gear HUD, layered engine harmonics, road/gravel sound, tyre slip noise and mechanical shift feedback.
- Per-wheel suspension travel, actual lateral/longitudinal acceleration driving body roll and pitch, stable display springs, collision recoil, stronger boost bursts and connected tyre marks. Original vehicle models are unchanged.
- V / holding the right stick in (`CAMERA_HOLD` in js/input.js) cycles chase, close chase and bumper views. C / left stick click still looks back. Reduced motion suppresses dynamic camera shake/FOV.
- Time Trial Records: personal top 10 per track, previous handling's best times and ghosts archived, worldwide top 50 from a separate persistent D1 API. Racing nickname is opt-in; don't enter real names or contact details. Stop publishing or delete the browser's worldwide entries from the records menu. Best time per browser/track; a lost browser secret cannot recover or delete the old worldwide entry.
- Worldwide times: see server/README.md.

## Automatic controls and console readiness

- Automatically detect console browsers (Xbox, PlayStation, Nintendo), then switch hints based on actual keyboard or gamepad input. PC controllers work without a device-selection dialog.
- Console players must send one real controller or driving-key input before entering Play, joining a lobby or starting a race. The game resumes automatically: no race countdown or worldwide trial ticket starts during the wait. Browser-managed game controls still need to be enabled in the browser if prompted.
- Gamepad polling handles unavailable/denied APIs without breaking keyboard input; disconnection resets the controller state and reconnection restores it. No change to race physics or online countdown synchronization.
- Run `node --test tests/input.test.mjs` for automated controller/input regression checks.

## Model pass: skeleton and obstacles
- New `js/shapes.js`: small helpers (loft, lathe, ball, tube, chamfered block, wheel) for code-made models.
- Smashables in `props.js` remade: framed crate with braces, bulging barrel with hoops, wheelie bin, clay pot,
  round hay bale (was inside-out), stacked tyres. Same sizes, so collisions are unchanged.
- Crossers in `themes/gimmicks.js` remade: cow (patches, horns, bell), woolly sheep, bus with windows/door/lights,
  curly tumbleweed, lumpy boulder, crab with eye stalks and claws. Mummy in `themes/desert.js` remade (ridged bandages, legs, glowing eyes), and every third
  walker in the pyramid is now a skeleton (`skeletonGeometry`) - same hit size as a mummy.
- Skeleton driver (blender/models.py): open ribcage over a dark core, knobbly spine, thin bones with knees and
  elbows, bony hands, boots and a grape scarf. It has its own triangle budget (`DRIVER_BUDGET`).

## Screen sizes
- Camera (`CAMERA.minWide`, `maxTall`, `narrowBack` in camera.js): narrow windows (4:3, phones upright) get a taller
  view and the camera sits further back on phones held upright, so they aren't zoomed in. 16:9 is unchanged.
- HUD scales with the window (`HUD_SIZE` in main.js sets `--hud`, used as CSS zoom on #hud and #message).
- The "switch to game controls" waiting screen and console hint are gone: races start straight away; controller
  and keyboard hints still switch by themselves.

## Roadside Club polish and portable progress
- New cinematic title treatment, locally hosted OFL Fraunces, Nunito and DM Sans typography, revised HUD, settings, cards, results and focus styling. Title camera uses a slower wider collision-aware orbit and reduced-motion preferences.
- Driver stays planted at the seat; rigid chassis follows wheel travel, braking/turning load and bounded landing/impact springs instead of continuous bob or rubbery scaling. Steering wheel and front tyres ease together. Physics timing, boost levels, track layout and the handling-2 worldwide version remain unchanged to preserve fair comparison with existing times.
- Blender palette retouches: all three rides have alternating tyre tread tones; cat, dog and otter sleeve accents; pine and round tree foliage undersides. Retouch script exports to retouched/; all eight files retain original named nodes, local transforms, texture sampling and triangle counts. Original generator and approved models remain available in history.
- All tracks gain subtle pavement tone variation, shoulder tint and baked tyre wear on corners, plus a sky-coloured hemisphere fill. Additional speed/exposure-sensitive wind audio; idle particle matrices stop being rewritten when dead.
- Time Trial Records has a direct track dropdown, personal-best summary and collapsible worldwide profile. The first ranked row is highlighted without implying it belongs to the local player. Publishing is still optional and aliases are recommended.
- Settings > Export Save / Import Save transfers local career, unlocked paint progress, personal rankings/times, trophies, drift scores and preferences. Validated versioned JSON, best-record/highest-progress merge, confirmation and rollback on storage failure. No worldwide private identifier or nickname, online player name or ghost replay data is exported. Existing local ghosts are untouched. Fine is the default for new players; explicit saved pixel settings are preserved.
- Tests: node --test tests/*.mjs covers input, portable saves and new view/effects checks; test.html covers 128 driving, track, career and records checks. Real hardware performance, live multiplayer and final visual playtesting still require a browser with WebGL.

## Character and animation overhaul (December 2026)
- Drivers are now skinned to a small skeleton (`JOINTS` in blender/models.py, still one mesh and one draw call each). `js/driver-pose.js` poses it: the torso is steered by angles, then arms and legs are solved so paws stay on the wheel and feet on the pedals. Tails, ears, scarves and hair trail on a spring.
- Drifts and corners: three poses (normal steering, tight corner, drift) blended by speed, steering and slide angle. Drivers hang off the inside, throw a knee out and swing back when steering out; the kart lifts its inside wheels in a tight drift.
- Tricks (`TRICKS` in car.js): barrel roll, backflip, spin, corkscrew, tailwhip and showoff each have their own pose, wind-up and settle. A trick is chosen and timed to fit the air that is left, turns around the middle of the kart and is held above the wheels, so nothing goes through the road any more (it went up to 1.6 m under). Long jumps fit several tricks; the landing boost is unchanged.
- Models: hands with thumbs, cuffs, real shoes and proper hair for all, plus neckerchief (Biscuit), goggles (Waffles), dungarees and trucker cap (Rivet), hood and sneakers (Skate), sleep mask (Drowsy), chain and swept hair (Chad), diving mask and a now blue jersey (Pebble), longer scarf and fingers (Rattles). Portraits re-rendered with `blender/render_garage.py`.
- Trick button counts from 0.08 s after takeoff. Online opponents and ghosts still do not show tricks: none are sent or recorded.
- `node --test tests/*.mjs` checks grips, planted feet and ground clearance for every driver and trick. The tests that draw need `three` to be installed.

## Graphics, ragdolls, Zwip and Starsky (22 December 2026)
- **Graphics:** smooth edges instead of chunky pixels by default (pixels are still in Settings or on their key), glow, richer colours, a sun, ground texture, round see-through smoke, light on the edges of karts and drivers, a soft shadow patch under each kart, and shadows that reach further. Numbers: `POST` in js/post.js, `SHADING` in js/shading.js. Slow computer: Settings > Fancy graphics off.
- **Ragdolls** (js/ragdoll.js, numbers in `RAGDOLL`): bodies and heads are thrown about by what the kart really does. A crash or spin makes the driver go limp and let go of the wheel, then he recovers. `floppy` in roster.js is how loose each driver is. Only looks: driving physics are unchanged.
- **Drivers for coins:** `price` in roster.js makes a driver cost Garage coins, bought on the driver screen and saved in `drivers` in garage-economy.js. Bots can use a driver you haven't bought.
- **Drift Challenge coins:** 1 coin for every 100 banked drift points (`DRIFT_POINTS_PER_COIN` in garage-economy.js), solo and in online drift battles.
- **Zwip** replaced Pebble: 5,000 coins, best drift and handling. He keeps the id `otter`, so Pebble's old records now show his name.
- **Starsky:** Biscuit variant modelled on the real cat, 7,500 coins, strong at everything. The worldwide leaderboard server may not know his id yet; then his times are only saved on your own computer.
- There are now 9 drivers and 8 places on the grid, so one driver sits out each race.

## Detail pass on every model (22 December 2026)
- **Drivers** (blender/models.py): each has a painted 512 x 512 texture (`Fine`: fur, knitting, denim, checks, faces) and 4,000 to 9,000 triangles. `fine_body`, `cat_head` and `fine_human_head` are shared.
- **Vehicles:** `trim_kart`, `trim_car` and so on add the numbers, mirrors, lights, exhausts, springs and vents. Wheels have tread, spokes and brake discs. Paint jobs still work: they recolour the same swatches.
- **Props:** all eleven remade. Corners and gaps are shaded with baked vertex colours (`shade_corners`).
- **Speed:** trees and props are split over map squares (`SQUARE` in js/models.js), so squares that are out of view or out of the shadow are not drawn.
- Rebuild with `blender -b --python blender/models.py`, or only some with the environment variable `DRIFT_MODEL_EXPORT=cat,kart`.

## Map pass: looks, second routes and the drift map (22 December 2026)

- **Routes:** a plan can have `routes: [...]` as well as `shortcut`, same format. `track.cuts` holds them all, `track.shortcut` is still the first. `paved: true` = full speed, otherwise dirt speed. `deck: true` = planks in the air without rails (Skyway Works). Every map but Aviator Danger (already a split road) and Sakura Slide has one. Bots pick one way per lap. Tests drive every route and check nothing stands in it.
- **Sakura Slide** (`sakura`): the drift map, 18 m wide, no ramps, no shortcut. Not in a cup, listed with the classics.
- **Heat shimmer** on desert maps: `POST.haze.strength` in js/post.js, about a quarter of what it was. Keep it tiny.
- **js/backdrop.js**: far mountains, dunes, mesas, skylines (`look.backdrop`). **js/air.js**: leaves, petals, fireflies, dust (`look.air`).
- **js/themes/landscape.js**: swaying grass, flowers, grid boxes, flags, sponsor boards, fans, foam, reeds, and each map's landmarks (`plan.scenery`). It has its own dice, so adding things there never moves the rest of a map.
- City buildings (js/themes/city.js) have window frames, balconies, roof tanks, and neon signs at night. Canyon walls and mesas use `rockStack`.
- Not checked: the worldwide time trial server may not know the track id `sakura` yet, and old world times were set without the new routes.

## Consoles: white screens and lag (22 December 2026)

- **js/graphics.js**: levels lowest, low, medium, high and auto (Settings > Graphics). Consoles and phones start on low. Auto steps down when frames are slow, after the browser drops the graphics, or when a race never got going last time. Pixel rows are capped, so a 4K TV no longer means 8 million pixels.
- **White screen**: when the browser drops the graphics (`webglcontextlost`) the game says so and reloads by itself with lighter graphics; the second time it comes back without WebGL. The glow is skipped where it isn't supported.
- **No WebGL needed**: js/soft-renderer.js draws everything with the processor on a plain 2D canvas (numbers in `SOFT`). Used by itself when WebGL is missing, pretend (SwiftShader) or keeps crashing, or by hand in Settings > No WebGL mode, or with `?nowebgl`. Simpler look: 300 pixel rows, no shadows or glow; it lowers the rows itself when slow. No rain in Aviator Danger's storm. WebGL stays the first choice, as it uses the graphics chip.
- Computers without a known gaming card start on medium the first time.
- **js/ray-grid.js**: the camera's wall check looks at nearby triangles only. With script speed-ups switched off, City Scramble went from 84 ms a frame (live version) to 5 ms.
- **js/old-browsers.js**: the whole game in one file, for browsers without import maps or when the three.js download is blocked. index.html picks it when needed (`?onefile` forces it). **Rebuild it after changing anything in js/**: `npm install --no-save esbuild three@0.187.0 && node tools/build-old-browsers.mjs`. A test fails if you forget.
- B on a console controller no longer leaves the page.
- Only tried with a pretend Xbox in desktop Chrome, never on a real console.

## Speed pass for phones, consoles, Chromebooks and old laptops (22 December 2026)

- **js/lean.js** (medium, low, lowest and no WebGL): everything that stands still is melted into about a hundred coloured pieces with the light painted on, each kart is one skin instead of seven parts, small details only show close by, the haze comes closer. `LEAN` has the numbers per level. Collisions don't change. Things that move by themselves are found by running the animations a moment; something that only moves when touched needs `mesh.userData.moves = true`.
- About three times fewer things to draw per frame and four times fewer triangles on low than the old low.
- The aim is 120 frames a second on 120 Hz screens and 60 on 60 Hz ones (`GOVERNOR`). Too slow: one level lighter, then fewer pixels, then without WebGL from the next title screen.
- First visit: gaming cards start on high, other computers on medium, consoles, phones, Chromebooks and machines with 4 cores or 4 GB on low.
- The HUD only touches what changed, the little map is drawn 20 times a second, tyre marks and smoke only cost something while there are any, karts far away move their arms less often.
- Measured on 2 processor cores without a graphics chip, 1366x768: live version 3 fps, no WebGL mode 64 to 74 fps.

## Driving Assist (22 December 2026)

- **js/assist.js**: off, light, full. It changes the player's input before the car gets it (`race.assist.help`), plus two limits in car.js through `car.ease` (how a drift starts, how long a spin lasts). Off returns the very same input: compared with the version before it, 8 minutes of driving on 4 maps came out identical to the last digit.
- It nudges steering towards where the road goes, catches slides, makes the stick finer at speed, and on full brakes a little before sharp corners. It lets go near shortcuts, sand pits and things crossing the road, and does next to nothing when you don't steer.
- New players: full with a controller or touch, light with a keyboard. Anybody who raced before keeps off and is told about it once. Changing it in Settings or on the pause screen is saved.
- Pretend drivers on 8 maps, average of 3 races of 3 laps: good hands 87.9 s off, 90.2 s light, 92.4 s full. A beginner with a stick 193 s off, 161 s light, 143 s full. Only holding the gas: nobody finishes on any level. Not tried by real people yet.

## White screens (22 December 2026)

- Most likely cause: on a 4K screen the old version asked for about 832 MB of graphics memory (edge smoothing on 8 million pixels, twice). Now 294 MB at most on a PC, a few MB on consoles. Also a small leak: every race left shapes behind on the graphics chip. `js/cleanup.js` gives everything back; after 25 races on 6 maps the count is the same as after the first.
- **js/crash-log.js**: errors, lost graphics, failed shaders and races that didn't load are kept on the device (last 25). Settings > Copy crash report. Nothing is sent anywhere.
- Lost graphics: recovery screen, race paused. If the browser gives them back the race goes on lighter; if not, or the second time, without WebGL. Broken code or a race that won't load: same screen with Try again.
- A race by yourself is saved every 2 seconds. After a crash of the whole browser the title screen offers "Carry on". Not for Grand Prix, time trials or online.
- Bots that get wedged somewhere are put back after 9 seconds.
- **Not tested on a real Xbox or PlayStation.**

## 22 December 2026 (evening): smoother, more room, school buses
- Choppy picture: the camera shake jumped to a random spot every frame. Now a smooth wobble (`shakeSpeed` in CAMERA). Never use Math.random per frame on the camera.
- Everything that moves by itself (buses, animals, windmills) is drawn at the exact moment between two physics steps (`shown` in frame(), main.js), so it is smooth above 60 Hz too.
- Room: roads 3 m wider (Lakeside 1, Sakura Slide 2; Lakeside 15 at most, or its hairpin barrier blocks the grass corridor), karts drawn at KART_SIZE 0.88 in races, `bumpRadius` 0.7, wider grid, bots use more of the road and move over for a kart beside them (`beside`, `makeRoom` in BOTS). 8 bots bumped about 44% less on four maps.
- Buses: `buses: { count, speed, from }` in a plan. They drive with the traffic in the left lane and never cross. The hit box is as big as the bus looks. Tuning: busSpeed, busKnock, busLane in GIMMICKS.
- Menus: moving over a card only highlights it, a click / A / Enter picks it, and the same again goes on (`PICK_PAUSE` in ui.js). `ONE_PRESS` in main.js drops the second click when a console sends its own click as well as the A button.
- Mushrooms (Mushroom Hollow) shoot you forward and keep you on the road: `mushroomBoost`, `mushroomTime` in GIMMICKS.
- Left/right in menus never jumps to a button far above or below.

## 22 December 2026 (night): faster driving, ramps, tricks, map vote ("handling-3")
- **Driving** (TUNING in car.js): top speed 34, `cornerKeep` gives back speed that used to be scrubbed off in corners, wheel and kart answer at once (`steerIn/steerOut/yawResponse/yawRelease`), sticks have their own `steerStick`, dead zone and curve (`stick()` in input.js), `recover` = harder push after a crash, `overspeedEase` = boosts fade smoothly. Five gears (`GEARS`). Camera: `fov0`, `intoTurn`, `airRise`, `landDip`.
- **Ramps** (track.js): curved (`RAMP_CURVE`), walls under them end `RAMP_LOW` below the surface. They used to reach the surface, so fast karts hit the ramp's own lip. `launchKeep`, `maxRise` in TUNING. New place for a ramp? Test it at 43 to 191 km/h: land on the road, no hit.
- **Tricks**: `TRICKS` in car.js. `by` = that driver's own. The list order is their number in recordings and online: only add at the end. A trick never starts unless it ends before the landing. In recordings the slide-angle byte holds the trick while in the air (replay.js), so the 20-byte format and the leaderboard's checks stay the same.
- **Map vote**: map-vote.js (rules), online.js (host decides, `PROTOCOL` 4 then, 5 now), vote-screen.js (what you see), pictures in models/maps. A Grand Prix is `GP_ROUNDS` races with a vote before each, never the same map twice.
- **Records**: local time trials, board and ghosts are `v3`; older ones are kept and shown apart. The worldwide list (separate server) still says `handling-2`, so nothing is sent until its /api/records answers with version `handling-3`.
- **Speed without changing the picture**: `sortMaterials` (builder.js), `locate()` and bots without throw-away objects, waves without a sine per corner, drivers out of sight aren't drawn or posed. Checked pixel by pixel. Never use `spots` as a name on Track, landscape.js has one.

## 23 December 2026: balancing, opponents, animals, map polish ("handling-4")
- **Off the road** you sink in after 0.3 s (`sunk`, `sinkFrom`, `sinkFor`, `roughBoost` in TUNING): before, driving straight over the grass skipped up to 156 m and saved 2 to 3 s nearly anywhere, several times a lap on Maple Ridge. Shortcuts on dirt or tarmac are the only way to gain, with little boost pads on them (`pads` on a shortcut or route, as fractions of its length).
- **Shortcuts on/off**: `new Track(plan, { shortcuts: false })`, saved as `shortcuts` in the settings, `online.shortcuts` in lobbies (host decides). `PROTOCOL` is 5. Time trials always have them open. A closed one is `ribbon.shut`; `ribbon.closed` means a loop.
- **Opponents** (bots.js, racing-line.js): `racingLine(ribbon)` works out a line and a speed for every metre once per track. `level` in roster.js says how much of it they use: `line`, `nerve` (corner speed), `wits` (looking ahead, passing, holding drifts, picking shortcuts), `mistakes` (seconds between them), `behind`/`ahead` (at most this much faster or slower to stay near you). They get no other help: same car, same physics.
- **Animals** (themes/animals.js): bodies in parts, one instanced mesh per part and kind (`herdOn`). Feet depend on metres walked, never on the clock, so they don't slide. `bumpInto` is a box as big as the animal. What crosses the road only depends on the race clock, so everybody online sees the same.
- **Ground**: `lowerGround()` pushes land down wherever it stuck up through a road or a bridge. Hairpins no longer have a hole on the inside (each half of a road piece is turned the right way up).
- **Looks**: heaped clouds, cast barriers with tyre stacks at their ends, new windmills, cacti, toadstools, neon tunnels (`tunnelLights`), sand pits that lie on the ground, sunny haze under Aviator Danger until you dive into the storm.
- **Records**: local trials, board and ghosts are `v4` because grass is slower now; older ones are kept and shown apart. The worldwide list has to answer with `handling-4` before anything is sent to it.

## Mobile overhaul (23 December 2026)
- **Files**: `mobile.css` (everything for phones, only under `html.mobile`), js/mobile.js (layout, options, fullscreen, turn-your-phone, back gesture, vibration), js/touch-input.js (which finger holds what), js/touch-drive.js (fingers and tilt to driving, `WHEEL`), js/tilt.js (`TILT`), js/pacer.js (how often a phone draws), js/graphics.js (`PHONE`: scaling during a race).
- **Classes on html**: `mobile` touch controls, `phone` small screen, `upright` portrait, `tilting`, `auto-gas`. `--u` is the size of one button: `buttonUnit` keeps it from overlapping anything at any size.
- **Touch**: a button is on or off, so steering ramps up from about 65% to 100% in 0.18 s (at sensitivity 100 it is all there at once). A thumb always holds the closest button of its group. No fingers on the glass = everything let go.
- **Tilt**: measures which side of the screen is higher, so it doesn't matter how far back the phone is held. Chrome and Safari can both ask for permission. No sensor or no permission: touch buttons. Needs https.
- **Automatic gas** starts at green. Before that Drift is the pedal, for a rocket start.
- **In the air** the top edge of Drift is a front flip, the bottom a backflip, the middle the driver's own trick or a roll.
- **Graphics on phones**: first up to 30% less sharp in small steps, then a lighter level; back up after 10 calm seconds; a better level at the next race after 45. Battery saver (30 fps) is recognised and left alone. Menus draw at 30, paused screens at 10.
- **Assist on phones** (`ASSIST.thumbs`): holds the lane a bit more when you let go, helps more in slides.
- Pretend thumbs (0.13 s reactions, full assist, 4 time trials each, old controls against new): Lakeside 102 s to 88 s, Canyon 130 s to 108 s, Neon Nights 169 s to 203 s with touch but 143 s with tilt.
- **Not tested on a real phone yet**: only in Chrome pretending to be one, without a graphics chip, so frame rate, heat, real iPhone Safari and the feel of tilting still have to be tried.

## Grand Prix, sea maps and routes (23 December 2026, evening)
- **Cups**: `CUPS` in js/tracks.js, four maps each; a new racing map must go in one (tests/grand-prix.test.mjs checks). Points, trophies, tie-breaks, history and carrying on: js/championship.js. Pictures: js/cup-art.js. Screens: js/cup-screen.js. Coins: `cupReward` in js/garage-economy.js.
- **Saved under** `drift-critters-cups-v1` (best and log) and `drift-critters-cup-going` (a cup you left).
- **Routes**: `routes: [{ name, style, hard, width, points, ramps, pads }]` in a plan. The scenery for each style is in js/themes/routes.js. Draw one with tools/route-designer.mjs, then time it with `node tools/route-lab.mjs mapname` and aim for less than 0.75 s on normal and hard. All the numbers: design/route-times.md. `node tools/race-lab.mjs` races 8 bots on every map at every level.
- **Boost pads** in a plan are moved to the best corners by `padSpots()`. `fixed: true` keeps one exactly where it is, on top of the usual number.
- **Opponents**: `choose()` in js/bots.js weighs time (`routeGain`), how crowded a route is, place and taste. `mergeLane()` finds a gap where routes meet.
- **Sea maps**: plans in js/ocean-tracks.js, scenery in js/themes/ocean.js, `currents` and `vents` in js/themes/currents.js. Currents only depend on the race clock, so online they are the same for everybody.
- **Records**: `layout: 2` on a map means its lap, race and sprint records start again (v2 keys) and the old ones are shown as old. Trials, ghosts and the local board are `v5`. The worldwide list has to answer with `handling-5`, and know the four new maps, before anything is sent to it.
- **Online**: `PROTOCOL` was 6 then, see the end for now.
- **Not tested on a real phone, Xbox or PlayStation.**

## Online, rebuilt (23 December 2026, night)
- **Files**: js/online.js (`Lobby`: who is in, votes, starting, laps, losing and finding each other), js/net-link.js (`Link`: one connection, `Ticker`), js/net-packets.js (bytes, `NetClock`), js/net-kart.js (`NetKart`: a kart that is driven elsewhere), js/net-sign.js (ping sign). `PROTOCOL` is 7. PeerJS 1.5.5 comes from js/vendor, the CDN is only for when that fails.
- **Two lanes per friend**: messages that must arrive (PeerJS, in order) and karts (`LINK.lane`, never sent again, left out when more than `LINK.full` bytes are waiting). New things that happen often go in the packet, things that happen once in a message.
- **A kart is 42 bytes**, 30 times a second, stamped with the race clock when it was measured. The host passes packets on exactly as they came; it used to send its own smoothed picture, which made everything late twice.
- **One clock**: `lobby.netNow()` is the same number for everybody. The race time follows from `startAt`, so `lobby.owed(race)` says how many steps of 1/60 to run. Never add picture times to a race online.
- **While you race** a friend is predicted to now (`NetKart.predict`: the corner, the ground, barriers, jumps); **while you watch** they are shown `lag` behind, as little as the line allows. Tuning: `SMOOTH`.
- **No news for 0.45 s**: `NetKart.act`, a computer drives that kart on this screen only. After `ONLINE.helper` the host's computer drives it for real, until its owner is back (`takeOver`, `handBack`).
- **Host gone**: `recover()` calls the host again, then `findHost()` makes the first player in the list who can be reached the host (`promote`). `epoch` counts the changes. An old host that comes back hears `claim`, and the one with fewer players steps down.
- **Background tabs**: a browser stops drawing there. `Ticker` is a worker that keeps calling `pulse`, and `quietly()` in main.js runs the race without a picture.
- **Laps and finishes** only come from who drives that kart, as messages.
- **Tests**: tests/net.test.mjs plays whole lobbies over a pretend internet and clock (tests/tools/net-table.mjs): delay, loss, interruptions, host changes. Add a test there for every online bug.
- **Measured** with real browsers and a slowed down local line, old against new. 100 ms ping, 2 players: friends usually 1.95 m off, now 0.08 m; shown 60 ms late, now 0. 200 ms ping: 3.9 m, now 0.16 m. 8 players at 100 ms: 3.3 m, now 0.15 m; the host uploads 951 kbit/s, now 517.
- **Not tested**: real phones and consoles, real internet between homes, networks that block direct connections (there is no relay server, so those still can't join).

## Bug cleanse (23 December 2026, late night)
- **js/storage.js**: everything that is remembered goes through `keep` / `readJson`. Storage full: the ghosts are packed (`packFrames`, exactly the same numbers) and it tries again. `keepBig` is for ghosts: never the last 60,000 letters. Damaged text is copied to `<key>-damaged` before anything overwrites it. `salvageGarage` keeps all that makes sense of a garage that doesn't validate.
- **Two tabs**: a `storage` listener in js/ui.js takes over what the other tab saved.
- **Loading**: `startRace` while something is loading waits in `queued` (the newest wins), `free()` ends a load and starts it. Never set `busy = false` elsewhere without calling it. `nextPicture()` instead of a bare requestAnimationFrame: a hidden tab never gets one. An online race that nobody wants any more (`unwanted`) is thrown away after loading.
- **Grand Prix**: `countRace()` counts a finished race once and, after the last one, gives trophy and coins. Called for standings, quit, restart and pagehide.
- **Online**: `standsStill` in js/spectate.js: 45 s without 15 m = away, nobody waits for that. `doneRound` in js/online.js: the race you've left behind doesn't start again.
- **Tests**: `node --test tests/*.mjs` (new: storage, away, ramps). In a real browser, after `npm install --no-save three@0.187.0 peerjs@1.5.5 peer esbuild` and with Playwright: `node tests/browser/modes.mjs`, `menus.mjs`, `online.mjs`, `driving.mjs`; a word after it picks the checks with that word. menus.mjs also hammers on random buttons.
- **Bots on High Planks** (Skyway Works): they fell off nearly every race, because a kart that drifts can't steer in the air. `planksDrop` in js/bots.js: no drifting where you fly onto a route. `race.launch` uses the race's own dice now, so the same seed is the same race.
- **Same order for everybody**: over the line in the same 1/60 s online, the place on the grid decides.
- **Frozen karts, both first**: news older than `SMOOTH.ahead` made js/net-kart.js switch to the computer driver, and every packet (30 a second) switched back and started that driver all over, so it never got away from a barrier. Now the kart is shown as late as its news is (`lag`, at most `lagRace`), and its place still counts from where it must be by now. Not one packet yet: the computer drives. tests/net.test.mjs has the slow line.
- **Two hosts**: a host that ended up alone keeps calling (`claim`, `ONLINE.search`) and follows `moved` to whoever is host now. `seats`: who lost their place without a `bye` gets the same kart back.
- **Camera**: `ChaseCamera.sane` checks every smoothed number after each picture and starts afresh otherwise; `reset()` clears all of them. `frame()` never goes back in time. `race.heal` does the same for a kart. js/input.js turns nonsense from a controller into 0.
- **js/page-zoom.js**: a console browser zooms the page with the triggers. Asked not to; when it does all the same, the page is made that much smaller. tests/browser/controller.mjs.
- **Known**: networks that block direct connections still can't join a lobby.

## Dark Fantasy update (Moonlight Tavern, Merlor)
- **Map**: `js/moonlight-track.js` (road, routes, ramps), `js/themes/moonlight.js` (buildings, trees, land), `js/themes/moonlight-life.js` (people, fire, water), `js/themes/night-sky.js` (moon, clouds, stars; pictures in `models/sky`), `js/themes/retro.js` (small painted textures and `Mason`, which collects faces, bakes lantern light into the corners and cuts them into map squares).
- **Gloomy Graveyard is retired**: `RETIRED` and `nowCalled()` in tracks.js. Choices, own cups and half-finished cups move on to `moonlight`; records keep their own id and are never turned into times on the new road.
- **Sound**: `js/moonlight-music.js` is chosen with `look.music.tune`; `js/ambience.js` plays `track.place.sounds`, and `track.place.under(p)` says what's under the wheels.
- **Merlor**: `build_merlor()` in blender/models.py; the extra bones are moved by `wizard()` in driver-pose.js. Anything called `_glow` in a model isn't lit. The trick `arcane` is last in `TRICKS` because recordings and friends online know tricks by number.
- **Shadows** are only thrown by walls, wood, roofs, rocks and trees within 14 m of the road, because each caster is drawn twice.
- `PROTOCOL` is 9: a friend with the old version doesn't have the map or the driver.

## Moonlight Tavern: solid shapes and map checks
- **What you see is what you hit**: the Mason (js/themes/retro.js) remembers every box, column and wall it draws in `parts`; `harden()` in js/themes/solid.js cuts them at the height of each road that comes past and gives the shapes to `track.addBlock` (convex, with a top and a bottom). `road: true`: something to drive on, no wall. `big: true`: the camera stays out of it. Don't add collisions by hand for things the Mason draws.
- **Nothing on a road**: `M.blocks(p, heading, [x0, x1], [z0, z1], low, high, room)` tells whether a footprint touches any road. Piers (`road()`), gates (`gateSpot`, `gatehouse`) and trees ask it first and move, or stay away.
- **Level mouths** (`plan.levelMouths`): the ends of a route lie on the leaning plane of the main road. Where they overlap you drive on, and see, the main road.
- **drops()** builds a field wall wherever the track left a road open to a drop or water. A ramp with `wide` reaches from wall to wall.
- **Camera**: feelers to both sides (`CAMERA.feeler`, `pullIn`, `letOut`); it looks for ground only up to the first roof.
- **Checks**: `node tests/tools/map-scan.mjs moonlight [--full]` lists places, `node tests/tools/map-shots.mjs <folder> lap` takes pictures all the way round, tests/moonlight-map.test.mjs keeps it that way.
- `PROTOCOL` is 10: the walls and the ramparts are somewhere else for a friend with the old version.

## 24 December 2026 (evening): audit fixes ("handling-6")
- **Graphics memory**: js/cleanup.js frees every material and picture that isn't marked `shared()`. A material that lives longer than a race has to be marked. `node tests/browser/memory.mjs` counts what stays behind.
- **Hazards**: `hitBox` in js/themes/animals.js for anything with a long side; `Car.hitHazard` takes away the speed into it (relative to its own speed) and throws `TUNING.glance` of that round it.
- **Boost**: `boostLeft` stands still in a real jump, not in a drift hop (`hopped`). `boostBrake` seconds of brake above 0.5 without gas end it; bots use exactly 0.5 when they want to keep it.
- **Hops**: the wheel rays also look during a hop, but only a ramp that comes up faster than the hop counts. Ramps on the maps are at most 0.17 steep, where this never went wrong; from about 0.3 you went through.
- **Stats**: Handling above 1 turns quicker (square root), Drift above 1 widens the tight end of a slide (`driftStat`). Below 1 nothing changed.
- **Records**: trials, board and ghosts are `v6`, v5 is kept and shown; `loadGhost` falls back on v5. The worldwide list has to answer with `handling-6`, and keep its older rows, before anything is sent to it. On 24 December it still answered `handling-4`.
- `PROTOCOL` is 11.

## 24 December 2026 (night): the Motor Club look
- **The idea**: The Drift Critters Motor Club, about 1978. Pink sports paper, ink, die-cut stickers, rubber stamps, chequers. Flat colours, square or torn edges, no blur, no pills. Tokens are in `:root` in style.css.
- **Files**: style.css is fonts, tokens and the numbers during a race; club.css is every menu; mobile.css is phones and the driving buttons. A menu is `.screen` > `.sheet` (paper) with a `.mast` and a sticky `.foot`; `.stage` is the part of the window left for the kart.
- **Letters**: Shrikhand for names, Jersey 25 for every number, Barlow Condensed for labels, Barlow for sentences. A rem follows the height of the window, `--side` keeps things together on very wide ones.
- **js/clubhouse.js** is the room (one mesh with painted corners, about 20 draws in all). `SHOTS` says how many metres of kart have to fit in `.stage`. Nothing is drawn while no menu shows it.
- **js/acting.js**: how everybody sits, their habits and their greeting, as angles for DriverPose. **js/club-files.js**: number, colours and the club file. **js/faces.js**: blinking, painted on the skin. **js/icons.js**: 12 by 12 pixel icons, `<i data-icon="cup">`.
- **A new driver** needs an entry in acting.js and club-files.js and a sticker `models/portraits/face-<id>.webp` (256 px, see-through round it); tests/clubhouse.test.mjs says what is missing.
- **Without WebGL** the wall number and the numbers on the podium are left out (it can't draw pictures with holes), and a mesh with BackSide counts as the sky.
- LilitaOne, DM Sans, Nunito, Fraunces and the bold italic Barlow in fonts/ are not used any more.

## 24 December 2026 (late): upgrades in every mode
- **mods** is the list of upgrades on a car, at most three keys of `UPGRADE_BOOST`. It goes along with the car: `ui.chosen().mods`, the lobby's players and entries, the local board, ghosts and the worldwide list. Everything from outside goes through `cleanMods`; `fitUpgrades(ride, mods)` gives the ride with its real stats. Nothing at all means stock.
- **Bars**: `statBars(driver, vehicle, stock)` gives `base` (ink, red past the end), `value` (blue up to there) and `points` (the number, not squeezed).
- **Physics are still `handling-6`**: a car without upgrades drives as before, so local records and ghosts stay. New ghosts also keep `laps` and `rescues`, which is what a worldwide submission needs.
- `PROTOCOL` is 13.

## 24 December 2026 (late): a worldwide server of our own
- **server/** is the worldwide list: a Cloudflare Worker with a D1 database on the free plan, at https://drift-critters-leaderboard.drift-critters.workers.dev. How to change, publish and back it up is in server/README.md. **Publish the server before the game** when a map, driver, car, route, the top speed or `VERSION` changes; tests/server.test.mjs says when they don't agree.
- It replaces the first server (https://drift-critters-leaderboard.framedbluebird32.chatgpt.site), whose code nobody could reach. That one still runs and wasn't touched. To go back: its address in js/world-trials.js, but it only takes `handling-4`. The three `handling-2` records it gave out, with replays, are in server/migrations/0002_first_server.sql.
- The list answers `rows` for one driving only. Since 24 December 2026 (late night) the game shows nothing from before the current one; those records and replays stay in the database.

## 24 December 2026 (late): the driving update ("handling-7")
On `phase1-wip` only, and never released: handling-8 (at the end) replaces it.
- **Measure before and after**: `node tools/drive-lab.mjs <folder of another version>` puts both side by side on a flat road. Laps of the computer drivers: `drive()` in tests/tools/drives.mjs, always over several seeds, one alone says little.
- **Drift in** (`driftSwing`): the slide angle is a critically damped spring that starts from the turn the kart was already in. It used to jump 4.3 rad/s in one step, now 1.8, and 20 degrees comes one step later. `hopGrip`: the slide already bites during the hop.
- **Drift out**: `slideGrip` is the most the tyres can pull a slide straight, `selfAlign` lets the nose come back a little. The path hooks 39 degrees instead of 47 and steering chooses how much. `gripRecovery` is gone.
- **Stride** (`stride`, `strideFrom`, `strideTime`, `strideLoss`): clean driving adds up to 6% of top speed. A boost does not go on top of it, so the fastest anybody can go is what it was and the server's limits still fit. It also ended weaving down a straight as the quickest way for a stock kart.
- **Keys** turn the wheel in even steps (`steerIn`, `steerOut`): a tap turns 2.9 degrees instead of 4.6, the whole wheel comes sooner. input.js remembers a tap that is over before the next slow picture.
- **Weight** counts: heavy karts carry a boost further, need longer for their stride, sway more and slower, and swing into a drift slower.
- **View**: on 16:9 the picture was as wide as `maxWide` lets it at 54% of top speed, so a boost added nothing that lasted, and ultrawide windows never got anything. `fovBoost` now goes past `maxWide`, `leastFov` is for ultrawide.
- **Opponents**: `driftLook` -2. The hop turns them in sooner, so they throw it in later.
- **Records**: trials, board and ghosts are `v7`; v6 and v5 ghosts still drive along until there is a new one. `PROTOCOL` is 14. A server that doesn't know handling-7 yet: its times are shown as older ones, never ranked (`fetchWorldTimes`).
- **Tried and dropped**: grip only on landing (laps are the same, but a drift answers 0.2 s late), a higher `slideGrip` (the hook comes back).

## 24 December 2026 (night): roads that fit together, and a developer mode
- **Where roads meet** (track.js): routes were whole strips a few centimetres under or over the main road, and the picture decided which one showed. Now every map has what only Moonlight had (`levelMouths`: a route lies on the plane of the road there), `openKerbs` lays the kerb flat across the way in, and `cutOff` in `buildRoads` draws every spot once: main road first, then the routes in order, grass only where nobody paved.
- **Paint on the road** lies in short pieces, so it doesn't float or sink. Roofs under a leaning road (City) stay below its lowest edge.
- **Check a map**: `node tests/tools/road-scan.mjs [track] --where`; tests/road-surface.test.mjs does it for all 20.
- **Drift charge** (`driftChargeIn`, `driftChargeOut`) is 12% quicker: corners are over sooner with handling-7, so they gave 3 to 9% less charge than before. Top speeds are the same, so the server's limits are too.
- **View**: `fovPast` replaces `leastFov`. The first try at handling-7 was narrower than before below top speed, and felt slower for it.
- **Developer mode** (js/dev.js): `http://localhost:<port>/?dev`. All drivers and cars, a billion coins, a save of its own (names start with `dev:`), no Export Save, and nothing is ever sent to the worldwide list. It does nothing on any other address.

## 24 December 2026 (night): gentler mistakes, lessons and the rest of the menus ("handling-8")
- **Never released: handling-7.** Players and the live server are on handling-6, so `TAKEN` is handling-8 and handling-6. Local times and ghosts are `v8`; v7 and older are kept and shown as older ones. `PROTOCOL` is 15. How to publish: server/PUBLISH-HANDLING-8.md, the server before the game.
- **Grass** (`sinkFor`, `sunk.grass`, `grassDrag`, `boostDrag`, `roughBoost`): from 127 km/h a car is at 72 after 0.75 s instead of 43. A boost carries less far through it, so cutting pays about as much as before: `tools/grass-lab.mjs` measures it on every map (`--set '{"grassDrag":25}'` to try numbers).
- **Walls**: harder than `wallKnock` takes one drift colour, at most once per `wallAgain` seconds; harder than `wallCrash` ends the drift.
- **Lessons** (js/lessons.js): the air trick, shown until it has worked or been shown often enough; `settings.told` counts. The words follow the device that was used last.
- **Coins**: `raceReward` is 200 for a win, 20 less per place, 60 for the last one.
- **Menus**: words about each ride are in js/club-files.js (`RIDES`). The ride stickers (models/vehicles/side-*.webp) are pictures of the real models from `tools/ride-pictures.mjs`; make them again when a model changes. The track and cup screens cover everything, so the title scene isn't drawn behind them (`FULL` in js/main.js).

## 24 December 2026 (late night): last polish before the release (still "handling-8", no physics changed)
- **Rocket start is a secret**: no lesson, no tip. The mechanic is the same. A test keeps the hint out.
- **Pictures** are made by `node tools/map-pictures.mjs [ids]` (camera spots on top, 800/1600/2880 wide) and `node tools/driver-pictures.mjs [ids]` (`face-` for menus, `full-` for the loading screen; it stops if a sticker touches the edge). `bigPicture()` in cup-screen.js lets the browser choose the size.
- **Map vote**: `revealRun()` in map-vote.js gives the maps the light runs over. Rules, timing and protocol 15 are the same.
- **Sound** is worked out in js/sound-worker.js; that was the hitch after the first click. Without module workers it is done on the page as before.
- **Title**: 60 pictures a second (30 on low graphics), the set is one mesh. Quit goes straight to the title with no race behind it (`game` is null there); the moving race is only for the first time, or when Starsky's scene can't be shown. The clubhouse gets ready while you pick a race.
- **Rides you don't own** can be looked at on the ride screen; `show()` puts your own last one back when you leave, `takeRide()` unlocks.
- **Menu frames**, 1366 x 768, before -> after: title 28 -> 60 a second; Race! worst frame 300 -> 113 ms; choose a driver 150 -> 67 ms; quit 235 -> 27 ms. With the processor 4 times slower: quit 1102 -> 73 ms, choose a driver 317 -> 134 ms.
- The chequered tyre in the title is tread blocks in the model, not a fault.
- **Published**: the server first, see server/PUBLISH-HANDLING-8.md. Done on 24 December 2026: the live server takes handling-8 and handling-6.
