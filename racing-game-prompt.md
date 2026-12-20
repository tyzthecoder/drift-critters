# PROMPT FOR CLAUDE CODE: Drift Critters (3D low-poly racing game)

You are rebuilding my 3D racing game from scratch. The last version was bad: everything was plain cubes, the driving felt awful, and the tracks were boring. Do not reuse any of it. Read this whole prompt before writing code, then work in the phases at the bottom and STOP after each phase so I can test it.

## The game
- Name: Drift Critters
- Browser game for my website (GitHub Pages, tyzthecoder.github.io). Must run from static files, no server.
- Arcade kart racer focused on DRIFTING. Think Mario Kart feel + Webfishing look.
- You race against 5 bots over 3 laps.
- Drivers are low-poly animals and a skeleton (cat, dog, frog, skeleton, etc.). Each driver has different stats.
- Vehicles are swappable (kart, normal car, monster truck, etc.). Each vehicle has different stats (top speed, acceleration, grip, drift strength, weight).

## Tech
- Three.js (latest, import from a CDN via import map). Vanilla JS modules, no build step.
- Folder layout: index.html, /js (one file per system: car.js, track.js, bots.js, camera.js, ui.js, audio.js, main.js), /models, /sounds.
- Do NOT use a full physics engine for the car. Write a custom arcade vehicle controller (explained below). Physics engines make karts feel floaty and buggy.
- Must hold 60fps on a normal laptop. Keep draw calls low, reuse materials, no real-time shadows on everything (one directional light shadow max, small shadow map).

## THE LOOK (most important visual rule)
Style target: Webfishing / PS1-ish low poly. Chunky, cute, soft, cozy.
- Flat-shaded low-poly models (flatShading: true), simple solid colours, NO textures needed, or small pixelly textures with NearestFilter.
- Soft pastel-but-saturated palette. Warm sky gradient, fog that matches the sky colour so the horizon fades nicely.
- Render at lower resolution and upscale with pixelated scaling (render at ~50-60% then CSS image-rendering: pixelated) for that crunchy retro feel. Make this a toggle.
- Outlines or a subtle toon/cel shading look is a bonus.
- DO NOT build characters or cars out of plain boxes in Three.js. Make every model in BLENDER using the Blender MCP tools you have (it's connected on localhost:9876):
  - Drivers: low-poly cat, dog, frog, skeleton. Chunky cute proportions (big head, small body, stubby limbs, ears, tails, simple dot eyes). Around 300-1500 triangles each, flat shaded, solid colour materials. Seated pose so they fit in a vehicle.
  - Vehicles: racing kart, normal car, monster truck. Separate wheel objects (named wheel_FL, wheel_FR, wheel_RL, wheel_RR) so they can spin and steer in game. Rounded chunky shapes using bevels, not plain boxes.
  - Track props: pine tree, round tree, rock, fence, cone, lamp post, small house, gravestone, pumpkin, bush, boost pad.
  - Use the Poly Pizza asset library in Blender too if a good free low-poly model already exists, then tweak its colours to match the palette.
  - Take a screenshot of the Blender viewport after each model to check it looks good. If it looks like blocks, redo it.
  - Export each one as .glb (apply transforms, Y-up, origin at the bottom centre, sensible real-world scale: a car is about 2 m long) into /models/drivers, /models/vehicles, /models/props.
  - Load them in the game with GLTFLoader. If a model file is missing, show a clearly labelled placeholder and log which file is missing, don't silently use a cube.
- Driver sits visibly in the vehicle, bobs slightly, leans into turns.

## THE DRIVING (second most important, this must feel AMAZING)
Build an arcade controller like this:
- Car is a single body with position, velocity, heading. Raycast down (4 rays, one per wheel corner) to find the ground, keep the car hovering at a fixed ride height with a spring, and align the car's up direction to the ground normal smoothly. This makes hills and bumps feel good.
- Acceleration curve: fast at low speed, eases off near top speed. Braking is strong. Reverse is slow.
- Steering: strong at low speed, gentler at high speed. Smooth the steering input (no instant snapping).
- Grip: separate the velocity into forward and sideways parts. Normally kill most sideways velocity each frame (high grip). This is what stops it feeling like ice.
- DRIFT: hold Shift (or Space) while turning to drift.
  - During a drift, sideways grip drops a lot, the car body rotates further into the turn than the actual travel direction (visible slide angle ~25-40 degrees), and steering adjusts the drift angle tighter/wider instead of steering normally.
  - Drift builds a boost charge in 3 tiers (blue sparks, then orange, then purple) shown with spark particles from the back wheels.
  - Releasing the drift gives a speed boost based on tier, with a flame/trail effect and FOV kick.
- Air: if all wheel rays miss, car is airborne, gravity pulls it down, slight air control. Landing squashes the car a little (squash and stretch).
- Collisions with walls: slide along walls, lose some speed, small bounce, camera shake. Never get stuck in walls. Never fly into the sky.
- Bumping into bots pushes both cars apart based on weight stat.
- All tuning numbers (speed, grip, drift grip, steer rate, boost power, etc.) must be in ONE config object at the top of car.js with comments, so I can tweak them. Vehicle and driver stats just multiply these.
- Controls: WASD / arrows, Shift or Space to drift, R to reset onto the track, Esc to pause. Also support a gamepad (left stick, triggers, A to drift).

## CAMERA
- Chase camera behind and above the car, smoothly follows (lerp position, slerp rotation), looks slightly ahead of the car.
- Swings out a bit during drifts so you can see the drift angle.
- FOV widens with speed and during boost. Small shake on impacts and landings.
- Never clips through walls (raycast from car to camera and pull in if blocked).

## TRACKS
- Make 3 tracks, each with a theme: 1) cozy lakeside village (Webfishing vibes), 2) autumn forest with hills, 3) spooky graveyard at night (for the skeleton).
- Build tracks from a spline: define control points, generate a smooth road mesh along it with width, banking on turns, curbs (red/white) on the edges, and walls or barriers on the outside of sharp turns.
- Tracks must have: long sweeping corners made for drifting, a hairpin, a hill/jump, at least one shortcut, and a boost pad or two.
- Fill the world around the road with props (trees, rocks, houses, fences, lamps, water) so it doesn't look empty. Use instancing for repeated props.
- Ground outside the road is grass/dirt that slows you down (off-road penalty).
- Checkpoints along the spline for lap counting and to stop cheating. Respawn uses the last checkpoint.

## BOTS
- Bots follow the track spline with a look-ahead target, with slight random offsets so they don't drive in a single file line.
- They brake for sharp corners, drift on long corners, and use the same car controller as the player (not fake movement).
- Rubber banding: slightly faster when far behind, slightly slower when far ahead, so races stay close.
- 3 difficulty levels.

## GAME FLOW + UI
- Title screen -> pick driver -> pick vehicle (show stat bars, spinning 3D preview) -> pick track -> 3,2,1,GO countdown -> race -> results screen (positions, times) -> back to menu.
- In-race HUD: position (1st/6), lap (1/3), timer, speedometer, minimap of the track with dots for every racer, drift boost meter.
- Chunky cute font (Google Fonts, e.g. "Fredoka" or "Bungee").
- Best lap times saved in localStorage per track.

## SOUND
- Engine sound whose pitch follows speed, tyre screech during drifts, boost whoosh, impact thud, countdown beeps, simple chill background music loop. Use Web Audio. Put files in /sounds and tell me what sound files you need and where to get free ones.

## WORK IN PHASES. STOP AFTER EACH ONE SO I CAN TEST.
0. Models: build the kart and the cat in Blender first, export them, show me screenshots. Then do the rest of the models after I say they look good.
1. Driving feel only: flat test map with a few ramps and walls, the kart + cat, the controller, drift + boost, camera. This must feel great before moving on.
2. Track system: spline road, curbs, checkpoints, laps, off-road slowdown, the lakeside track with props.
3. Bots + race flow + HUD + minimap.
4. Menus, driver and vehicle select with stats, the other 2 tracks.
5. Polish: particles, sound, low-res pixel look, squash and stretch, screen shake, results screen.

At the end of each phase, tell me exactly what to test and which numbers to tweak if something feels off.
