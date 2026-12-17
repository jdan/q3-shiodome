# Small games on the Quake 3 engine

First-person games that run in the browser, built on ioquake3 compiled to WebAssembly.

**Play:** [Yurikamome: Shiodome](https://jdan.github.io/q3-shiodome/yurikamome/) · [The Quitness](https://jdan.github.io/q3-shiodome/the-quitness/) (keyboard and mouse)

- **The Quitness** (`the-quitness/`): a line-puzzle garden in the spirit of The Witness.
- **Yurikamome** (`yurikamome/`): walk around Shiodome Station (U02) in Tokyo, take the train to Shimbashi Station (U01), and walk back along the raised walkway.

```
brew install emscripten ninja cmake
make            # engine and both games -> build/web
make serve      # http://localhost:8000
make publish    # put build/web on GitHub Pages (the gh-pages branch)
```

`make yurikamome` or `make the-quitness` rebuilds one game in seconds. Reload the page to see it.

## Where things are

| Path | What |
|---|---|
| `engine/` | ioquake3 at 2d3151f6, unmodified |
| `shared/client/` | camera, prediction, footsteps, ambience, trains; `cg.h` lists the hooks a game fills in |
| `shared/server/` | player, doors, lifts, getting on and off trains |
| `shared/common/` | walking, escalators, the train timetable, reading map entities |
| `shared/tools/` | `mapkit.mjs` (write levels in code), `mapc.mjs` (compile and light them), `assetkit.mjs` (draw textures, make sounds) |
| `shared/sounds/` | recorded footsteps and escalator; credits in `shared/web/credits.html` |
| `shared/web/` | the page every game uses |
| `<game>/` | only what is particular to it: `map.mjs`, `assets.mjs`, `client.c`, `game.json` |

A new game is a folder with those four files, plus its name in the Makefile's `GAMES` and a `<name>_CLIENT` line.

## Yurikamome: how accurate is it?

| | Source |
|---|---|
| Tracks, platform size, decks, roads, building outlines and heights | OpenStreetMap |
| Train size and door spacing | published 7300-series figures; doors assumed evenly spaced |
| Platform, gates, ticket hall, roof, signs, colours | matched by eye to photos on Wikimedia Commons |
| Floor heights (concourse 6.4 m, platform 11.2 m) | estimated from photos; no published figure found |
| Distances inside the concourse, toilets, staff rooms | estimated from photos |
| Walkway to Shimbashi: route, stairs, buildings beside it | OpenStreetMap |
| Its width, railings, lamps, paving, terrace, glass canopy | matched by eye to photos |
| Track climbing 3.1 m towards Shimbashi | estimated: its platform is a floor higher, and the walkway passes underneath |
| Shimbashi's platforms, outer decks, and where its ways up start, turn and arrive | OpenStreetMap |
| Its platform doors, roof, posts and boards | matched by eye to photos |
| Its hall and gates, its floor heights, the lift, and which way up is stairs | estimated |
| Trains between the two: tracks, curves, crossover, platforms used | OpenStreetMap; Shimbashi's platform 1 is never used here |
| Timetable, speed (9 m/s), stopping places, chimes, train interior | made up |
| Nippon TV's big clock | place and size from OpenStreetMap; the sculpture is much simplified |
| Street stairs, shop unit (shown shut), building facades | simplified |

`osm.json` is extracted from OpenStreetMap by `osm.mjs`. It is © OpenStreetMap contributors under the ODbL, so keep the credit on the page.
`signs.mjs` draws the signs into `signs/*.png`; run it only after changing one (needs `brew install librsvg`).

## Trains

Where a train is depends only on the clock, so the server and the browser always agree (`shared/common/train.c`).
Quake can't simulate walking inside something that moves and turns. So the player really stands in a still, invisible copy of the train,
and the client puts their eyes where the moving one is. Stepping through the doors swaps between the two.

Three trains run from Shiodome to Shimbashi and back, then off towards Toyosu. Anyone still aboard at the end is put off at Shiodome.
The map describes it all: `train_line` (timetable), `train_point` (route), `train_part` (pieces of a car), `platform_door` and `func_gate`.

## Footsteps

Floors sound like concrete unless the map says otherwise, in its `steps` setting: `steps: 'tile=shio/hall;metal=shio/steel'`.
The kinds are concrete, tile, metal, wood, grass and gravel. The game's `assets.mjs` must load the same ones with `footsteps(...)`.

## Checking

- `make test` brute-forces every Quitness panel and fails if one cannot be solved.
- `make playtest` adds scripts that play The Quitness through, and take 38 trips through the stations and on the trains. Keep that tab in front while they run: the browser stops the game when it's hidden. It prints how to run them.
- `?spawn=x,y,angle` or `?spawn=x,y,angle,z` starts somewhere else, in game units (Yurikamome uses 32 per metre).
- `?args=%2Bset g_where 1` passes settings to the engine. It reads at most 32 from the page; permanent ones belong in `shared/default.cfg`.
- Game code is compiled by an old C compiler: declare variables at the top of a block.

The engine is GPL-2.0 (`engine/COPYING.txt`), so published builds must come with this source.
The recorded sounds are CC BY, so published builds must keep the Credits link.
