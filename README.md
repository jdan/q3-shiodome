# Small games on the Quake 3 engine

First-person games that run in the browser, built on ioquake3 compiled to WebAssembly.

**Play:** [Yurikamome: Shiodome](https://jdan.github.io/q3-shiodome/yurikamome/) · [The Quitness](https://jdan.github.io/q3-shiodome/the-quitness/) (keyboard and mouse)

- **The Quitness** (`the-quitness/`): a line-puzzle garden in the spirit of The Witness.
- **Yurikamome** (`yurikamome/`): walk around Shiodome Station (U02) in Tokyo, and along the raised walkway to Shimbashi Station (U01) as far as its ticket gates. No moving trains yet.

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
| `shared/client/` | camera, prediction, footsteps, ambience; `cg.h` lists the hooks a game fills in |
| `shared/server/` | player, doors, lifts |
| `shared/common/` | walking, escalators, reading map entities |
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
| Shimbashi's platforms and outer decks | OpenStreetMap; the hall, gates and roof are estimated from photos |
| Nippon TV's big clock | place and size from OpenStreetMap; the sculpture is much simplified |
| Street stairs, shop unit (shown shut), building facades | simplified |

`osm.json` is extracted from OpenStreetMap by `osm.mjs`. It is © OpenStreetMap contributors under the ODbL, so keep the credit on the page.
`signs.mjs` draws the signs into `signs/*.png`; run it only after changing one (needs `brew install librsvg`).

## Footsteps

Floors sound like concrete unless the map says otherwise, in its `steps` setting: `steps: 'tile=shio/hall;metal=shio/steel'`.
The kinds are concrete, tile, metal, wood, grass and gravel. The game's `assets.mjs` must load the same ones with `footsteps(...)`.

## Checking

- `make test` brute-forces every Quitness panel and fails if one cannot be solved.
- `make playtest` adds scripts that play The Quitness through, and walk 29 routes through the station and to Shimbashi. It prints how to run them.
- `?spawn=x,y,angle` or `?spawn=x,y,angle,z` starts somewhere else, in game units (Yurikamome uses 32 per metre).
- `?args=%2Bset g_where 1` passes settings to the engine. It reads at most 32 from the page; permanent ones belong in `shared/default.cfg`.
- Game code is compiled by an old C compiler: declare variables at the top of a block.

The engine is GPL-2.0 (`engine/COPYING.txt`), so published builds must come with this source.
The recorded sounds are CC BY, so published builds must keep the Credits link.
