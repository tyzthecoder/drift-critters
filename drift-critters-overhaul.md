# DRIFT CRITTERS: BIG OVERHAUL PROMPT

You've already built the base game in this folder. This is a big overhaul. Read ALL of this first, look at the current code, then make a plan and work through the phases at the bottom. I'll be away a lot, so don't stop to ask me questions. Make the best call yourself, test everything, and fix bugs before moving on. Stop only at the end of each phase to give me a short summary and the link to test.

My friend's design doc images are in /design (characters, teams, tracks and track maps). Look at them, they're the source of truth for content.

---

## PART 1: FIX WHAT'S BROKEN RIGHT NOW

1. **The driver is lying down sideways in the kart.** On the driver select screen the cat is flat on its side along the length of the kart, like it's sleeping on it. Every driver must sit UPRIGHT in the seat, facing forward, hands on the steering wheel, bum on the seat, head above the kart. Fix the rotation/origin/offset for every driver model and check each one from the side, front and back.
2. **The kart looks stretched and messy.** In the select screen it looks long and flat, with bits sticking out the back. Make the kart compact and chunky (Mario Kart proportions: short wheelbase, big wheels, low body). Check the scale of the kart against the driver.
3. **The select screen camera is too low and side-on.** Put the preview on a little turntable that slowly spins, camera at a 3/4 angle slightly above, the whole kart and driver in frame and centred in the empty space (not cut off on the right).
4. **The pixel look still isn't on.** The whole game must render at low resolution (about 40-50% of the window) and upscale with nearest neighbour / image-rendering: pixelated. That crunchy pixel look is the main thing that makes it feel like Webfishing. Add a settings toggle for Pixel Look (on by default) and a pixel scale slider.
5. Check every model for clipping (bits poking through heads, bodies, karts) from every angle, especially from behind, since that's the race camera view.

---

## PART 2: THE DRIVING. MAKE IT FEEL AMAZING

Right now driving feels plain and boring, like just rolling across the ground. It needs to feel fast, punchy, juicy and skillful, like Mario Kart 8 / Crash Team Racing. Keep the arcade controller, but rework the feel:

### Speed and acceleration
- Much snappier acceleration off the line. Hit about 70% of top speed in about 1.5 seconds, then ease into top speed.
- Raise the overall top speed. It should feel FAST.
- Starting boost: during the 3-2-1 countdown, if you press accelerate right as "2" shows, you get a rocket start. Too early and you spin out briefly.
- Coasting slows you down noticeably, and braking is strong. Off-road (grass, sand) cuts speed hard and adds a bumpy camera wobble.

### Steering
- Tight, responsive steering at low and mid speed. Slightly less at top speed, but never sluggish.
- The kart body visibly rolls/leans into turns, and the driver leans too.
- The front wheels visibly turn with steering.

### Drifting (the core of the game)
- **Hop to drift:** pressing drift makes the kart do a little hop (squash and stretch), and if you're steering when you land, you start a drift in that direction.
- The drift angle is BIG and visible (about 30-45 degrees). Steering during a drift tightens or widens the arc, but can't cancel the drift direction.
- **Mini-turbo charge in 3 tiers:** blue sparks, then orange, then purple/pink. Charge builds faster when you steer INTO the drift (tighter). Sparks come from the back wheels and get bigger each tier, with a little "ting" sound at each tier.
- Release for a boost: blue is short, orange medium, purple long. Boost = speed burst, flame from the exhaust, FOV kick, speed lines, camera pulls back slightly.
- Tyre smoke and skid marks on the ground during drifts (skid marks fade after a few seconds).

### Juice and game feel (this is what's missing)
- **Speed lines** at the screen edges at high speed and during boost.
- **FOV** goes up with speed, plus an extra punch on boost.
- **Camera:** a smooth chase cam with a tiny bit of lag, swinging out a bit in drifts, small shakes on landings, wall hits and boost starts.
- **Dust/dirt particles** kicked up from the wheels, matching the surface colour (sand, grass, road).
- **Wind particles** floating past at speed.
- **Squash and stretch** on hops, landings and boost starts.
- **Driver animation:** bobs over bumps, leans into turns, little reactions (cheer on boost, flinch when hit).
- **Ramps and jump tricks:** pressing drift just as you leave a ramp does a trick (spin or flip animation) and gives a small boost when you land.
- **Boost pads** on tracks: an instant big boost with a whoosh.
- **Slipstream:** driving right behind another kart for 1.5s builds a draft, shown as wind lines, then a small boost.
- **Wall hits:** bounce off with sparks and a thud, lose some speed, but never get stuck.
- **Sound:** engine pitch follows speed, screech in drifts, tier "ting"s, boost whoosh, impact thuds, landing thump. Generate them with Web Audio if there are no files.

### Tuning
- Keep ALL feel numbers in one config object with comments. After you rework it, drive it yourself in a test and tune it until it feels great. Then give me 5 numbers I can tweak if I want it more or less slidey or fast.

---

## PART 3: NEW CONTENT FROM MY FRIEND'S DESIGN DOC

### Characters (ALL low poly, Webfishing style, same quality and style as the cat)
8 species, each with their own model made in Blender, a personality line and different stats:
- Cat, Dog, Skeleton, Elf, Toucan, Sloth, Frog, Otter

Make stats fit the animal (e.g. sloth: heavy and slow to accelerate but high top speed; toucan: light with good acceleration; skeleton: best drift, low weight; otter: great grip; and so on). Each one gets a fun name and a one-line description like the current ones ("Half asleep, hard to push around").

### Teams
The drivers come in pairs, shown as teams on the select screen with a team colour/badge:
- **Pets:** Dog + Cat
- **Holiday:** Skeleton + Elf
- **Rainforest:** Toucan + Sloth
- **Riverside:** Frog + Otter

Bots should race in teams too, and the results screen shows a team score as well as individual positions.

### Techniques
Drifting is the main technique (see Part 2).

### Tracks and Grand Prix structure
- 3 Grand Prix cups, 4 races each = 12 races total.
- Themes: **City**, **Sand Desert**, **Grasslands**.
- GP mode: race all 4 in a cup, get points per position (15, 12, 10, 8, 6, 4...), standings between races, trophy podium at the end (gold, silver, bronze) with the drivers on the podium.
- Single Race and Time Trial modes too, with the best time saved per track.

My friend designed 3 tracks in detail (maps in /design). Build these EXACTLY to the layouts in the drawings:

**1. City Scramble (City Cup)**
- START: a start line banner on a road between buildings.
- BEND 1: round part of a roundabout.
- TUNNEL 1: into a car park.
- HILL TURN: spiral up through the car park to the top floor.
- Then OVER BUILDINGS, staying high up (driving across rooftops with gaps/jumps).
- HILL TURN 2: going down a huge staircase.
- Back into the city and round to the start.
- Vibe: cosy low-poly city, shops, traffic cones, lamp posts, billboards, pigeons.

**2. Outback Oasis (Sand Desert Cup)**
- START: in the open desert on a yellow/orangey road.
- TURN 1: past some ancient towers.
- SECTION 2: through a PYRAMID full of jewels and treasure, with mummies inside (as cute low-poly obstacles that wobble around, not scary).
- TURN 2: past an oasis with palm trees and a lake.
- SECTION 3: through a SAND PIT that pulls you towards the centre (a whirlpool force, you have to steer outwards to escape; the centre slows you right down).
- Back to the start.
- Vibe: warm sunset desert, cacti, rocks, heat haze.

**3. Aviator Danger (put this as the finale of the Grasslands Cup, it's a sky track)**
- START: on a beige road floating in the sky above the clouds, with a pink sunset background.
- TURN 1: through a giant hot air balloon's load tapes (drive between the ropes under the balloon).
- SPLIT PATH: the road splits left or right.
  - PATH 1: sharp turn with a speed panel on the inside, NO barriers (risky, faster, you can fall off).
  - PATH 2: safer, slightly slower, wider road, but with long speed panels on the OUTSIDE trying to push people off.
- TURN 2: descend through the clouds into a DARK THUNDERSTORM area (dark sky, lightning flashes, rain particles).
- TURN 3: final turn back up through the clouds to the start.
- Falling off: a little bird (or balloon) picks you up and drops you back on the last checkpoint with a short delay.

**The other 9 tracks:** design them yourself to fit each cup's theme, with the same quality and the same mix of features: drift corners, a jump or two, boost pads, a shortcut, one special gimmick per track. Give them fun names. Cup line-ups:
- **City Cup:** City Scramble + 3 more city tracks (e.g. a harbour/docks, a neon night street, a park or market).
- **Sand Desert Cup:** Outback Oasis + 3 more (e.g. canyon, desert town, sandstorm dunes).
- **Grasslands Cup:** 3 grassland tracks (e.g. a farm with sheep, a riverside meadow that fits the Riverside team, a windmill hill), then Aviator Danger as the finale.

Build them in the phase order below. Do the 3 designed tracks before the other 9.

### Every track needs
- A spline road with curbs, banking on turns, barriers where it makes sense.
- Checkpoints, lap counting, a respawn on falling off or getting stuck.
- Props everywhere (instanced) so it never looks empty.
- A minimap in the HUD that matches the actual shape.
- Its own sky colour, fog colour and lighting to set the mood.
- Its own music vibe (simple generated loops are fine).

---

## PART 4: PHASES. WORK THROUGH THESE IN ORDER

1. **Fixes + driving overhaul:** all of Part 1 and Part 2, on the existing test map. The driving must feel great before moving on.
2. **City Scramble** fully built, with bots racing on it and the full HUD.
3. **Outback Oasis** with the pyramid, mummies and sand pit pull.
4. **Aviator Danger** with the split path, the fall-off rescue and the storm.
5. **All 8 characters in Blender** with teams on the select screen, stats, and bots using all of them.
6. **GP mode**, points, standings, podium, plus Single Race and Time Trial modes.
7. **The other 9 tracks.**
8. **Polish pass:** sounds, music, menus, settings (pixel look, volume, controls), a loading screen, performance check (60fps on a normal laptop), bug hunt.

At the end of each phase, give me a SHORT list of what's new, what to test, and the link to play. Then just carry on to the next phase unless something's seriously broken. Run /compact yourself if your memory gets full.
