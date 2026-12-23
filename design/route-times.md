# How long every route takes

Made by `node tools/route-lab.mjs --write`: 4 kinds of kart at 3 levels, alone on the road, 6 laps each way, the middle time.
Seconds compared with the main road, from 40 m before the fork to 40 m after the routes meet. Minus = the route is quicker.

| Map | Route | Road / route | Main, s | Easy | Normal | Hard | By style: all-round, top speed, drift, launch | Put back |
|---|---|---|---|---|---|---|---|---|
| lakeside | Boathouse Lane | 140 / 130 m | 6.1 | -0.1 | -0.4 | -0.2 | -0.3 -0.1 -0.5 -0.3 | 0 |
| lakeside | Fisherman's Loop | 266 / 208 m | 9.3 | -0.4 | -0.4 | +0.3 | +0.1 -0.0 -0.2 -0.1 | 0 |
| autumn | Sawmill Run | 216 / 199 m | 8.2 | +0.5 | +0.3 | -0.2 | +0.3 -0.0 -0.0 -0.2 | 0 |
| autumn | Lookout Ridge | 212 / 172 m | 7.9 | -0.3 | +0.4 | +0.4 | +0.5 +0.2 +0.5 +0.6 | 0 |
| autumn | Pumpkin Hollow | 178 / 157 m | 7.2 | -0.8 | -0.3 | -0.1 | -0.3 -0.3 +0.1 -0.4 | 0 |
| graveyard | Whispering Crypt | 312 / 238 m | 10.4 | -1.0 | -0.1 | +0.3 | +0.1 +0.2 +0.1 -0.1 | 0 |
| graveyard | Lantern Walk | 172 / 154 m | 6.7 | +0.4 | -0.0 | -0.0 | +0.1 -0.2 -0.0 +0.0 | 0 |
| sakura | Petal Steps | 182 / 168 m | 7.3 | +0.4 | +0.1 | +0.1 | -0.0 +0.2 -0.0 +0.2 | 0 |
| sakura | Moonview Terrace | 176 / 189 m | 7.1 | +0.4 | +0.2 | -0.0 | +0.1 +0.2 +0.1 +0.0 | 0 |
| windmill | Old Mill Loop | 268 / 278 m | 9.7 | +0.7 | -0.0 | +0.1 | -0.1 +0.6 -0.4 -0.1 | 0 |
| windmill | Barn Yard | 140 / 135 m | 6.3 | -0.7 | +0.1 | -0.5 | -0.4 -0.2 -0.2 -0.1 | 0 |
| mushroom | Moonlit Glade | 176 / 153 m | 6.1 | +0.2 | +0.0 | -0.1 | -0.1 -0.2 +0.1 -0.0 | 0 |
| mushroom | Toadstool Terrace | 176 / 151 m | 7.1 | -0.4 | -0.0 | +0.2 | +0.2 -0.2 -0.2 +0.5 | 0 |
| cove | Dune Road | 174 / 181 m | 7.0 | -0.1 | -0.2 | -0.0 | -0.0 +0.2 -0.2 -0.4 | 0 |
| cove | Smuggler's Beach | 174 / 142 m | 6.8 | -0.7 | +0.1 | +0.2 | +0.2 -0.1 +0.3 +0.2 | 0 |
| aviator | 1 | 200 / 161 m | 10.0 | -0.6 | +0.1 | +0.2 | +0.1 +0.2 +0.2 -0.0 | 0 |
| rushhour | Park Lane | 174 / 163 m | 6.9 | +0.0 | +0.1 | -0.1 | -0.1 +0.3 -0.1 -0.1 | 0 |
| rushhour | Back Streets | 138 / 119 m | 5.6 | -0.2 | +0.3 | -0.0 | +0.1 -0.1 +0.5 +0.1 | 0 |
| neon | Harbour Road | 176 / 190 m | 7.3 | +0.2 | +0.1 | -0.1 | +0.0 -0.0 -0.2 +0.2 | 0 |
| neon | Noodle Alley | 220 / 164 m | 7.9 | -0.6 | -0.0 | -0.4 | -0.3 -0.0 -0.2 -0.3 | 0 |
| skyway | Building Site | 136 / 130 m | 6.3 | -0.8 | -0.5 | -0.4 | -0.5 -0.3 -0.5 -0.4 | 0 |
| skyway | High Planks | 224 / 214 m | 8.1 | -0.5 | +0.3 | +0.2 | +0.1 +0.4 +0.3 +0.1 | 0 |
| city | Clock Square | 132 / 121 m | 5.4 | -0.3 | +0.0 | +0.2 | +0.0 +0.4 +0.0 -0.1 | 0 |
| city | Night Market | 164 / 140 m | 6.9 | +0.0 | +0.1 | -0.2 | -0.2 -0.3 +0.1 +0.1 | 0 |
| dunes | Mirage Valley | 174 / 163 m | 7.2 | +0.1 | -0.2 | -0.2 | -0.1 +0.2 -0.4 -0.3 | 0 |
| dunes | Scorpion Bend | 174 / 145 m | 7.1 | -0.4 | +0.6 | +0.5 | +0.8 +0.1 +0.8 +0.6 | 0 |
| canyon | Dry River | 218 / 157 m | 7.9 | -0.9 | +0.4 | +0.5 | +0.5 +0.1 +0.5 +0.8 | 0 |
| canyon | Miners' Ledge | 252 / 189 m | 9.1 | -1.1 | -0.7 | -0.2 | -0.8 -0.3 -0.7 -0.2 | 0 |
| tomb | Scarab Court | 172 / 157 m | 7.0 | +0.5 | +0.2 | +0.2 | +0.2 +0.4 +0.4 -0.1 | 0 |
| tomb | Caravan Road | 268 / 200 m | 9.2 | -1.2 | -0.6 | +0.1 | -0.3 -0.8 -0.2 +0.2 | 0 |
| oasis | Caravan Camp | 214 / 226 m | 8.3 | +0.1 | -0.5 | -0.5 | -0.5 -0.2 -0.7 -0.6 | 0 |
| oasis | Palm Maze | 194 / 210 m | 7.9 | +0.1 | -0.1 | +0.0 | -0.2 +0.3 -0.1 -0.2 | 0 |
| coral | Clam Garden | 170 / 157 m | 6.3 | -0.5 | +0.1 | -0.1 | -0.1 +0.1 +0.3 -0.2 | 0 |
| coral | Turtle Trail | 174 / 137 m | 6.3 | -0.5 | -0.1 | +0.2 | +0.3 -0.2 -0.0 +0.2 | 0 |
| wreck | Captain's Detour | 304 / 282 m | 10.3 | -0.3 | -0.1 | -0.1 | +0.0 +0.0 -0.2 -0.3 | 0 |
| wreck | Cannon Creek | 136 / 118 m | 5.8 | -0.3 | -0.3 | +0.0 | -0.3 -0.0 -0.2 -0.1 | 0 |
| atlantis | Processional Way | 138 / 127 m | 5.6 | +0.0 | +0.4 | +0.0 | +0.5 -0.4 +0.3 +0.6 | 0 |
| atlantis | Oracle's Garden | 172 / 136 m | 6.8 | -0.4 | -0.0 | +0.2 | +0.0 -0.0 +0.0 +0.3 | 0 |
| abyss | Leviathan's Drop | 176 / 165 m | 6.9 | +0.3 | +0.2 | +0.2 | +0.0 -0.1 +0.5 +0.3 | 0 |
| abyss | Glowworm Grotto | 218 / 172 m | 7.4 | -0.7 | -0.1 | +0.2 | +0.1 -0.4 +0.0 +0.5 | 0 |
| abyss | Lantern Shelf | 172 / 160 m | 7.4 | -0.3 | -0.3 | +0.1 | -0.1 +0.1 -0.1 -0.1 | 0 |
