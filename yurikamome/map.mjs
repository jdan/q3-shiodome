// Shiodome Station (U02) and its surroundings, in metres.
// +y runs along the platform towards Shimbashi (north-east), +x is to the right of that, z = 0 is the street.
//
// The walkway north to Shimbashi Station (U01) is here too, and that station, and the trains between the two.
//
// From OpenStreetMap (osm.json): tracks, platform size, decks, stairs to the street, roads, building outlines and heights.
// From photos: what is where inside, and what it looks like. From published figures: the train's size and door spacing.
// Estimated from photos, because nobody publishes them: every floor height, and distances inside the concourse.
import { readFileSync } from 'fs';
import { createMap } from '../shared/tools/mapkit.mjs';
const osm = JSON.parse(readFileSync(new URL('osm.json', import.meta.url)));
const T = (n) => `shio/${n}`;
const { blob, prism, box, column, beam, outline, edges, ribbon, sign, decal, tree, entity, vec, part, conveyor, lift, light, start, sky, text, rand } = createMap({
  unit: 32, repeat: Object.fromEntries(Object.entries({
    floor: 2.4, floor_dark: 2.4, hall: 2.4, hall_dark: 2.4, paving: 2.4, deck: 2.4, wall: 1.2, shell: 2.4, shell_yellow: 2.4, slats: 1.6, slats_hall: 1.6, louvre: 1.2,
    dots: 0.6, bars: 0.6, bars_x: 0.6, hall_white: 2.4, timber: 1.2, copper: 2, copper_roof: 2, fir: 3, column: 2, concrete: 4, white: 4, black: 2, steel: 2, dark: 2, bronze: 2, pink: 2, teal: 2, navy: 2, ring: 0.6, counter: 1, door: 2, girder: 4, roof: 3,
    track: 4, path: 4, asphalt: 5, line: 3, grass: 3, trunk: 2, leafgreen: 3, leafgold: 3, train: 2, train_blue: 2, train_floor: 1, seat: 0.5, car: 2, taxi: 2, glass: 2, glass_tint: 2, glass_reed: 0.5, steps: 0.4,
    far_grid: 19, far_fins: 12, far_curtain: 16, far_dark: 16, far_bands: 16, far_stone: 14, far_brick: 14, far_tan: 14, far_check: 22, far_teal: 16, far_slate: 16, far_panel: 16,
  }).map(([k, v]) => [T(k), v])),
});

const HALL = 6.4, PLAT = 11.2, CEIL = 9.3, RUN = PLAT - 1.11;      // floors, concourse ceiling, and where the tyres run
const TRACK = 4.1;                                                // each track's distance from the middle of the platform
const DOORS = Array.from({ length: 12 }, (_, i) => -24.75 + i * 4.5);
const COLUMNS = Array.from({ length: 11 }, (_, i) => -22.5 + i * 4.5);

// a floor or ceiling with rectangular holes: [x0, y0, x1, y1]
function slab(x0, y0, x1, y1, z0, z1, holes, tex, capTex) {
  const cuts = (k, a, b) => [...new Set([a, b, ...holes.flatMap((h) => [h[k], h[k + 2]]).filter((v) => v > a && v < b)])].sort((p, q) => p - q);
  const ys = cuts(1, y0, y1);
  for (let j = 0; j + 1 < ys.length; j++) {
    const row = holes.filter((h) => h[1] < ys[j + 1] && h[3] > ys[j]).sort((a, b) => a[0] - b[0]);
    let x = x0;
    for (const h of row) { if (h[0] > x) box(x, ys[j], z0, h[0], ys[j + 1], z1, tex, capTex); x = Math.max(x, h[2]); }
    if (x < x1) box(x, ys[j], z0, x1, ys[j + 1], z1, tex, capTex);
  }
}
// a wall along y (or x) with openings: [from, to, bottom, top]
function wallY(x0, x1, y0, y1, z0, z1, openings, tex) {
  let y = y0;
  for (const [a, b, lo, hi] of openings) {
    if (a > y) box(x0, y, z0, x1, a, z1, tex);
    if (lo > z0) box(x0, a, z0, x1, b, lo, tex);
    if (hi < z1) box(x0, a, hi, x1, b, z1, tex);
    y = b;
  }
  if (y < y1) box(x0, y, z0, x1, y1, z1, tex);
}
// anything upright that follows a slope: bottom edge from (ya, za) to (yb, zb), h tall
function sloped(x0, x1, ya, za, yb, zb, h, tex) {
  if (ya > yb) [ya, za, yb, zb] = [yb, zb, ya, za];
  if (x0 > x1) [x0, x1] = [x1, x0];
  const ring = (d) => [[x0, ya, za + d], [x1, ya, za + d], [x1, yb, zb + d], [x0, yb, zb + d]];
  prism(ring(0), ring(h), tex);
}
// steps from (y, z), going down towards dir, with a level stretch between flights. Returns where they end.
function stairs(x0, x1, y, z, dir, flights, per, tread, landing, tex) {
  const rise = 0.16, rails = [];
  for (let f = 0; f < flights; f++) {
    const y0 = y, z0 = z;
    for (let i = 0; i < per; i++) {
      z -= rise;
      if (f === flights - 1 && i === per - 1) break;            // the last riser lands on the floor
      box(x0, y, z - 0.3, x1, y + dir * tread, z, tex);
      y += dir * tread;
    }
    for (const x of [x0 + 0.06, x1 - 0.06]) rails.push([[x, y0, z0 + 0.85], [x, y, z + 0.85 + (f === flights - 1 ? rise : 0)]]);
    if (f < flights - 1) { box(x0, y, z - 0.3, x1, y + dir * landing, z, tex); y += dir * landing; }
  }
  for (const [a, b] of rails) beam(a, b, 0.03, T('steel'), 6);
  return [y, z];
}
const glassRail = (x0, y0, x1, y1, z, h = 1.1) => {            // axis-aligned
  const along = Math.abs(x1 - x0) > Math.abs(y1 - y0), t = 0.025, L = along ? Math.abs(x1 - x0) : Math.abs(y1 - y0), n = Math.max(1, Math.round(L / 1.5));
  if (along) box(x0, y0 - t, z, x1, y0 + t, z + h, T('glass_tint')); else box(x0 - t, y0, z, x0 + t, y1, z + h, T('glass_tint'));
  beam([x0, y0, z + h], [x1, y1, z + h], 0.045, T('steel'), 6);
  for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; box(x - 0.03, y - 0.03, z, x + 0.03, y + 0.03, z + h, T('steel')); }
};

// ============ where things are ============
const STAIR = { x0: -1.2, x1: 0.55, top: 10, hole: 19.3 };       // stairs, car 4, going down towards the gates
const ESC = { x0: -0.5, x1: 0.5, top: -13, foot: -13 + (PLAT - HALL) / Math.tan(Math.PI / 6), hole: -5.6 };
const CAB = { x0: 0.3, x1: 1.9, y0: 21.4, y1: 23.6 };              // lift, car 6
const GATE_Y = 31, SHOP_Y = 40.5, END = 46.9;                     // ticket gates, shop front, Shimbashi end of the concourse
const WELLS = [[-2, 28, 2, 32.6], [-2, 35, 2, 38.6]];              // skylights, between the tracks beyond the platform's end

const stairHole = [STAIR.x0 - 0.1, STAIR.top, STAIR.x1 + 0.1, STAIR.hole];
const escHole = [ESC.x0 - 0.3, ESC.top, ESC.x1 + 0.3, ESC.hole];
const cabHole = [CAB.x0, CAB.y0, CAB.x1, CAB.y1];

// ============ platform ============
slab(-2.8, -27, 2.8, 27, CEIL + 0.06, PLAT, [stairHole, escHole, cabHole], T('wall'), T('floor'));
for (const s of [-1, 1]) {
  for (const y of DOORS) {
    box(s * 1.75, y - 1, PLAT, s * 2.68, y + 1, PLAT + 0.01, T('floor_dark'));
    box(s * 2.2, y - 0.8, PLAT + 0.01, s * 2.68, y + 0.8, PLAT + 0.02, T('dots'));
  }
  // the guiding line runs along both sides
  for (let i = 0; i + 1 < DOORS.length; i++) box(s * 1.75, DOORS[i] + 1, PLAT, s * 2.05, DOORS[i + 1] - 1, PLAT + 0.012, T('bars'));
  for (const i of [0, 11]) decal(T('lit_wheel'), s * 1.72, DOORS[i], PLAT + 0.011, 0.9, 0.9);

  // columns, each with four pink branches holding up the roof
  for (const y of COLUMNS) {
    column(s * 2.4, y, PLAT, PLAT + 2.75, 0.21, 0.21, 12, T('column'));
    column(s * 2.4, y, PLAT, PLAT + 0.1, 0.23, 0.23, 12, T('steel'));
    column(s * 2.4, y, PLAT + 2.5, PLAT + 2.76, 0.25, 0.25, 12, T('ring'));
    for (const [dx, dy] of [[-1.25, -1.25], [-1.25, 1.25], [0.9, -1.25], [0.9, 1.25]]) {
      const x = 2.4 + dx;
      beam([s * 2.4, y, PLAT + 2.72], [s * x, y + dy, PLAT + roofAt(x) + 0.05], 0.06, T('pink'), 6);
    }
  }
  for (const y of [-18, 0, 18]) sign(T('s_stop'), s * 2.17, y, PLAT + 2.2, s > 0 ? 180 : 0, 0.36, 0.36, { side: T('gate_pink') });
}

// ============ platform doors ============
// Along a track: `o` is the middle of where the train stops, `fwd` points towards Shimbashi, the platform is on side `s` (1 right),
// and `a`..`b` is how far along it the glass runs. With a `stop` (see shared/common/train.h) the doors work; without, they stay shut.
// Distances from the middle of the track match the train: its side at 1.25 m, the platform's edge at 1.3, the doors at 1.35.
const CAR = 9, TRAIN_DOORS = [-2.25, 2.25];
function platformDoors({ o, fwd, s, z, a, b, stop, header, frame, band, reeds }) {
  const right = [fwd[1], -fwd[0]], at = (x, y) => [o[0] + right[0] * x + fwd[0] * y, o[1] + right[1] * x + fwd[1] * y];
  const bar = (x0, y0, z0, x1, y1, z1, tex) => {
    const [l, r] = [Math.min(x0, x1), Math.max(x0, x1)], [n, f] = [Math.min(y0, y1), Math.max(y0, y1)], ring = (Z) => [at(l, n), at(r, n), at(r, f), at(l, f)].map((c) => [...c, Z]);
    prism(ring(z0), ring(z1), tex);
  };
  const x = s * 1.35, leaf = s * 1.28, t = 0.02, angle = Math.atan2(right[1] * s, right[0] * s) * 180 / Math.PI;
  const leaves = (k) => { for (const y of DOORS) {                // two to a doorway, 0.8 m each
    const [lo, hi] = k < 0 ? [y - 0.8, y] : [y, y + 0.8];
    bar(leaf - t / 2, lo + 0.07, z + 0.15, leaf + t / 2, hi - 0.07, z + 2.1, T('glass'));
    for (const e of [[lo, lo + 0.07], [hi - 0.07, hi]]) bar(leaf - t, e[0], z, leaf + t, e[1], z + 2.2, T(frame));
    bar(leaf - t, lo + 0.07, z, leaf + t, hi - 0.07, z + 0.15, T(frame));
    bar(leaf - t, lo + 0.07, z + 2.1, leaf + t, hi - 0.07, z + 2.2, T(frame));
  } };
  for (const k of [-1, 1]) if (stop === undefined) leaves(k); else part({ classname: 'platform_door', stop, move: vec([fwd[0] * k * 0.8, fwd[1] * k * 0.8, 0]) }, () => leaves(k));
  if (stop !== undefined) {
    part({ classname: 'func_gate', name: `stop${stop}` }, () => { for (const y of DOORS) bar(x - 0.06, y - 0.8, z, x + 0.06, y + 0.8, z + 2.3, 'common/clip'); });
    for (const y of DOORS) {                                      // the train's doorway is narrower, and there has to be a floor to it
      bar(s * 0.7, y - 0.8, z - 0.2, s * 1.3, y + 0.8, z, 'common/clip');
      for (const k of [-1, 1]) bar(s * 0.9, y + k * 0.55, z, s * 1.28, y + k * 0.95, z + 2.3, 'common/clip');
    }
  } else for (const y of DOORS) bar(x - 0.06, y - 0.8, z, x + 0.06, y + 0.8, z + 2.3, 'common/clip');
  for (const y of DOORS) sign(T(header), ...at(x, y), z + 2.52, angle, 4.5, 0.6, { depth: 0.26, side: T(band) });
  for (const [p, q] of [[a, DOORS[0] - 2.25], [DOORS[11] + 2.25, b]]) if (q - p > 0.1) bar(x - 0.13, p, z + 2.22, x + 0.13, q, z + 2.82, T(band));
  for (let i = 0; i <= DOORS.length; i++) {                        // fixed glass between them
    const from = i ? DOORS[i - 1] + 0.8 : a, to = i < DOORS.length ? DOORS[i] - 0.8 : b, n = Math.max(1, Math.round((to - from) / 1.45));
    bar(x - 0.05, from, z, x + 0.05, to, z + 0.14, T('dark'));
    for (let k = 0; k <= n; k++) { const y = from + 0.05 + (to - from - 0.1) * k / n; bar(x - 0.05, y - 0.05, z + 0.14, x + 0.05, y + 0.05, z + 2.22, T('steel')); }
    for (const [lo, hi, tex] of [[0.14, 0.8, T('glass_tint')], [0.8, 1.3, T('glass')], [1.3, 2.22, T('glass')]]) bar(x - 0.01, from + 0.1, z + lo, x + 0.01, to - 0.1, z + hi, tex);
    if (reeds && from > a && to < b) sign(T('glass_reed'), ...at(x - s * 0.02, (from + to) / 2), z + 1.05, angle, to - from - 0.2, 0.5, { depth: 0.01 });
  }
  return { at, bar, angle };
}
for (const s of [-1, 1]) platformDoors({ o: [s * TRACK, 0], fwd: [0, 1], s: -s, z: PLAT, a: -27, b: 27, stop: s < 0 ? 0 : 2, header: s > 0 ? 'lit_header1' : 'lit_header2', frame: 'teal', band: 'shell_yellow', reeds: true });
for (const s of [-1, 1]) {                                        // glazed ends
  const y = s * 27;
  box(-2.75, y - 0.05, PLAT, 2.75, y + 0.05, PLAT + 0.15, T('dark'));
  box(-2.7, y - 0.01, PLAT + 0.15, 2.7, y + 0.01, PLAT + 2.2, T('glass'));
  for (const x of [-2.7, -0.9, 0.9, 2.7]) box(x - 0.04, y - 0.05, PLAT, x + 0.04, y + 0.05, PLAT + 2.22, T('steel'));
  box(-2.75, y - 0.12, PLAT + 2.22, 2.75, y + 0.12, PLAT + 2.82, T('shell_yellow'));
  // the big name board at the track end
  sign(T('s_board'), -0.9, s * 28.3, PLAT + 1.5, s * 90, 1.5, 1.65, { side: T('steel'), both: true });
  for (const x of [-1.5, -0.3]) box(x - 0.04, s * 28.3 - 0.04, PLAT - 0.9, x + 0.04, s * 28.3 + 0.04, PLAT + 0.7, T('steel'));
}

// ============ things on the platform ============
function well([x0, y0, x1, y1], openAt) {                        // glass round an opening, with a hose box at its closed end
  const closed = openAt === y0 ? y1 : y0;
  glassRail(x0, y0, x0, y1, PLAT);
  glassRail(x1, y0, x1, y1, PLAT);
  glassRail(x0, closed, x1, closed, PLAT);
  const c = (x0 + x1) / 2, d = closed > openAt ? 1 : -1;
  box(c - 0.45, closed + d * 0.06, PLAT, c + 0.45, closed + d * 0.5, PLAT + 1.12, T('white'));
  sign(T('lit_hose'), c, closed + d * 0.52, PLAT + 0.55, d * 90, 0.88, 1.08, { depth: 0.04, side: T('white') });
}
well(stairHole, STAIR.top);
well(escHole, ESC.top);
for (const x of [escHole[0], escHole[2]]) { column(x, ESC.top - 1.1, PLAT, PLAT + 1.15, 0.11, 0.11, 10, T('steel')); glassRail(x, ESC.top - 1.05, x, ESC.top, PLAT); }
sign(T('s_auto'), escHole[2], ESC.top - 1.23, PLAT + 0.8, 270, 0.17, 0.36, { side: T('black') });
// hanging signs
function hang(y, w, z, items) {
  box(-w, y - 0.05, z + 0.42, w, y + 0.05, z + 0.52, T('black'));
  for (const x of [-w * 0.7, w * 0.7]) beam([x, y, z + 0.5], [x, y, PLAT + roofAt(Math.abs(x)) + 0.1], 0.025, T('black'));
  for (const [pic, x, W, H, angle] of items) sign(T(pic), x, y, z + 0.12, angle, W, H, { depth: 0.1, side: T('black') });
}
for (const y of [-15.75, 6.75]) hang(y, 1.75, PLAT + 2.35, [['s_led2', -1.15, 1.15, 0.36, 270], ['s_clock', 0, 0.36, 0.34, 270], ['s_led1', 1.15, 1.15, 0.36, 270]]);
for (const y of [-2.25, 20.5]) hang(y, 1.9, PLAT + 2.35, [['s_way1', 1.2, 1.15, 0.36, 90], ['s_exit', 0, 1.1, 0.36, 90], ['s_way2', -1.2, 1.15, 0.36, 90]]);
hang(8.6, 1.9, PLAT + 2.35, [['s_way2', -1.2, 1.15, 0.36, 270], ['s_exit', 0, 1.1, 0.36, 270], ['s_way1', 1.2, 1.15, 0.36, 270]]);
box(-0.55, -20.6, PLAT, 0.55, -19.2, PLAT + 2.3, T('dark'));         // equipment room towards the Toyosu end
for (const y of [-17.2, 3, 25]) { box(-0.75, y - 0.22, PLAT + 0.4, 0.75, y + 0.22, PLAT + 0.46, T('steel')); for (const x of [-0.6, 0.6]) box(x - 0.04, y - 0.18, PLAT, x + 0.04, y + 0.18, PLAT + 0.4, T('dark')); }

// ============ roof ============
// A long shallow vault over platform and tracks, with a glazed ridge, and ends that bow outwards in the middle.
function roofAt(x) { return 4.35 - 1.45 * (x / 7.1) ** 2; }        // underside, above the platform
{
  const xs = [0.75, 1.8, 2.9, 4, 5.1, 6.1, 7.1], end = (x) => 27 + 4 * (1 - (x / 7.1) ** 2), RIDGE = 25;
  for (const s of [-1, 1]) for (let i = 0; i + 1 < xs.length; i++) {
    const [a, b] = [xs[i], xs[i + 1]], za = PLAT + roofAt(a), zb = PLAT + roofAt(b);
    for (const [y0a, y1a, y0b, y1b] of [[-end(a), -9, -end(b), -9], [-9, 9, -9, 9], [9, end(a), 9, end(b)]]) {
      const sheet = (d0, d1, tex) => {
        const r = (d) => { const q = [[s * a, y0a, za + d], [s * b, y0b, zb + d], [s * b, y1b, zb + d], [s * a, y1a, za + d]]; return s > 0 ? q : q.reverse(); };
        prism(r(d0), r(d1), tex);
      };
      sheet(0, 0.06, T('slats'));
      sheet(0.06, 0.3, T('roof'));
    }
  }
  const zr = PLAT + roofAt(0.75);
  for (const s of [-1, 1]) { const y0 = s * RIDGE, y1 = s * end(0.4); box(-0.75, y0, zr, 0.75, y1, zr + 0.3, T('roof')); }
  for (let y = -RIDGE; y < RIDGE; y += 2.5) {                      // the ridge: beams across, glass above
    box(-0.75, y - 0.06, zr, 0.75, y + 0.06, zr + 0.34, T('white'));
    for (const s of [-1, 1]) { beam([s * 0.78, y, zr + 0.3], [0, y, zr + 1.05], 0.04, T('white')); beam([s * 0.78, y + 1.25, zr + 0.3], [0, y + 1.25, zr + 1.05], 0.03, T('white')); }
  }
  for (const s of [-1, 1]) {
    box(s * 0.75, -RIDGE, zr, s * 0.82, RIDGE, zr + 0.34, T('white'));
    const q = [[s * 0.8, -RIDGE, zr + 0.34], [s * 0.8, RIDGE, zr + 0.34], [0, RIDGE, zr + 1.05], [0, -RIDGE, zr + 1.05]], lift3 = (r) => r.map(([x, y, z]) => [x, y, z + 0.03]);
    prism(s > 0 ? q : [...q].reverse(), lift3(s > 0 ? q : [...q].reverse()), T('glass'));
  }
  beam([0, -RIDGE, zr + 1.07], [0, RIDGE, zr + 1.07], 0.05, T('white'));
  for (const s of [-1, 1]) for (let i = 0; i < 11; i++) {           // slanting struts outside the tracks
    const y = -24.75 + i * 4.5;
    beam([s * 6.2, y, PLAT + 0.2], [s * 6.6, y + 2.1, PLAT + roofAt(6.6) + 0.05], 0.07, T('dark'), 6);
    beam([s * 6.2, y, PLAT + 0.2], [s * 6.6, y - 2.1, PLAT + roofAt(6.6) + 0.05], 0.07, T('dark'), 6);
  }
  for (const y of COLUMNS) for (const s of [-1, 1]) {              // downlights
    const x = 1.35, z = PLAT + roofAt(x);
    column(s * x, y + 2.25, z - 0.06, z, 0.11, 0.11, 8, T('glow_lamp'));
    if (Math.round(y * 2) % 2) light(s * x, y + 2.25, z - 0.25, 7, [0.34, 0.33, 0.3]);
  }
}

// ============ tracks beside the platform and over the concourse ============
const along = (line, y) => { for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i], line[i + 1]]; if ((a[1] - y) * (b[1] - y) <= 0 && a[1] !== b[1]) return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); } };
for (const s of [-1, 1]) {
  for (const [y0, y1] of [[-27, 10], [10, END]]) {
    box(s * 2.8, y0, CEIL + 0.06, s * 5.75, y1, RUN - 0.08, T('concrete'), T('track'));
    for (const d of [-0.75, 0.75]) box(s * TRACK + d - 0.28, y0, RUN - 0.08, s * TRACK + d + 0.28, y1, RUN, T('path'));
    box(s * TRACK - 0.12, y0, RUN - 0.08, s * TRACK + 0.12, y1, RUN + 0.04, T('white'));
    for (const d of [-1.42, 1.42]) box(s * TRACK + d - 0.04, y0, RUN + 0.25, s * TRACK + d + 0.04, y1, RUN + 0.4, T('steel'));
    box(s * 5.75, y0, CEIL, s * 6.1, y1, PLAT + 0.3, T('louvre'));
  }
  // beyond the platform the inner edge needs a wall too
  box(s * 2.5, 27, CEIL + 0.06, s * 2.8, END, RUN + 0.5, T('concrete'));
}
// the roof of the concourse between the tracks, with its two glass pyramids
slab(-2.5, 27.1, 2.5, END, CEIL + 0.06, CEIL + 0.5, WELLS, T('wall'), T('concrete'));
for (const [x0, y0, x1, y1] of WELLS) {
  const z = CEIL + 0.5, top = RUN + 0.9, cx = (x0 + x1) / 2, t = 0.12;
  for (const s of [0, 1]) { box(s ? x1 : x0 - t, y0 - t, z, s ? x1 + t : x0, y1 + t, top, T('wall')); box(x0, s ? y1 : y0 - t, z, x1, s ? y1 + t : y0, top, T('wall')); }
  for (const s of [-1, 1]) {
    const X = s > 0 ? x1 : x0, q = [[X, y0, top], [X, y1, top], [cx, y1 - 1.6, top + 1.1], [cx, y0 + 1.6, top + 1.1]], r = s > 0 ? q : q.reverse();
    prism(r, r.map(([a, b, c]) => [a, b, c + 0.03]), T('glass'));
  }
  for (const X of [x0, x1]) for (const [Y, e] of [[y0, 1.6], [y1, -1.6]]) beam([X, Y, top], [cx, Y + e, top + 1.1], 0.05, T('white'));
  beam([cx, y0 + 1.6, top + 1.1], [cx, y1 - 1.6, top + 1.1], 0.05, T('white'));
}
for (const [x, y] of [[-1.2, 40.6], [0.2, 40.6], [1.5, 42.4], [-1.2, 43]]) box(x - 0.5, y - 0.45, CEIL + 0.5, x + 0.5, y + 0.45, CEIL + 2, T('white'));   // air conditioning

// ============ concourse shell ============
const X = 5.5, IN = 5.3;
slab(-X, -27, X, END, HALL - 0.8, HALL, [], T('shell'), T('hall'));
slab(-IN, -26.8, IN, END - 0.2, CEIL, CEIL + 0.06, [stairHole, escHole, cabHole, ...WELLS], T('slats_hall'));
for (const s of [-1, 1]) {
  const windows = s > 0
    ? [[12, 13, 7.2, 8.9], [15.5, 20.5, 7.2, 8.9], [21.5, 24.5, 7.2, 8.9], [32.5, 35.5, 7.3, 8.9], [41.6, 45.4, HALL, 8.9]]
    : [[6, 6.6, 7.2, 8.8], [9, 9.6, 7.2, 8.8], [12, 12.6, 7.2, 8.8], [22, 27, 7.4, 8.9], [32, 37, 7.4, 8.9], [41.6, 45.4, HALL, 8.9]];
  wallY(s * IN, s * X, -27, END, HALL, CEIL - 0.32, windows, T('shell'));
  box(s * IN, -27, CEIL - 0.32, s * X, END, CEIL + 0.06, T('shell_yellow'));
  box(s * X, -27, CEIL - 0.1, s * 5.75, END, CEIL + 0.06, T('concrete'));
  for (const [a, b, lo, hi] of windows) if (lo > HALL) {
    box(s * 5.39, a, lo, s * 5.41, b, hi, T('glass'));
    for (let y = a; y <= b + 0.01; y += (b - a) / Math.max(1, Math.round((b - a) / 1.25))) box(s * 5.36, y - 0.03, lo, s * 5.44, y + 0.03, hi, T('steel'));
  }
  // white lining
  wallY(s * 5.27, s * IN, -5, SHOP_Y + 6, HALL, CEIL, windows.filter((w) => w[0] > -5), T('wall'));
}
for (const [y0, y1] of [[-27, -26.8], [END - 0.2, END]]) {
  box(-X, y0, HALL, X, y1, CEIL - 0.32, T('shell'));
  box(-X, y0, CEIL - 0.32, X, y1, CEIL + 0.06, T('shell_yellow'));
}
box(-2.6, -27.04, 7.3, 2.6, -27, 8.6, T('glass_tint'));
box(-1.6, END, 7.2, 3.6, END + 0.04, 8.7, T('glass_tint'));          // the shop's window over the street
sign(T('lit_outside'), -3.6, END + 0.06, 6.7, 90, 3, 1.1, { side: T('steel') });
sign(T('lit_outside'), 3.6, -27.06, 6.7, 270, 3, 1.1, { side: T('steel') });
sign(T('lit_outside'), -5.56, -24.5, 6.7, 180, 3, 1.1, { side: T('steel') });
sign(T('lit_outside'), 5.56, -24.5, 6.7, 0, 3, 1.1, { side: T('steel') });
for (const y of [-21, -7, 7, 21, 35, 44]) for (const s of [-1, 1]) {   // piers
  box(s * 2.2, y - 0.8, 0, s * 3.8, y + 0.8, HALL - 1.2, T('white'));
  box(s * 1.6, y - 1, HALL - 1.2, s * 4.6, y + 1, HALL - 0.8, T('white'));
}

// ============ inside the ticket gates ============
{
  const W = T('wall'), z0 = HALL, z1 = CEIL;
  // stairs from the platform
  box(-5.27, 0, z0, STAIR.x0 - 0.02, 20.2, z1, W);                  // staff rooms beside them
  box(STAIR.x1 + 0.02, STAIR.top, z0, STAIR.x1 + 0.2, 20.2, z1, W);
  box(STAIR.x0 - 0.02, STAIR.top - 0.2, z0, STAIR.x1 + 0.2, STAIR.top, z1, W);
  stairs(STAIR.x0, STAIR.x1, STAIR.top, PLAT, 1, 2, 15, 0.3, 1.2, T('hall_dark'));
  box(STAIR.x0, STAIR.top - 0.6, PLAT, STAIR.x1, STAIR.top - 0.02, PLAT + 0.012, T('dots'));
  box(STAIR.x0, 20.1, z0, STAIR.x1, 20.7, z0 + 0.012, T('dots'));
  // the passage past them, to the escalator
  box(3.4, 1, z0, 5.27, 11, z1, W);
  sign(T('lit_women'), 3.37, 8.5, z0 + 1.05, 180, 0.9, 2.1);
  sign(T('lit_men'), 3.37, 5.5, z0 + 1.05, 180, 0.9, 2.1);
  sign(T('lit_access'), 3.37, 2.6, z0 + 1.05, 180, 0.9, 2.1);
  box(-5.27, -5, z0, ESC.x0 - 0.3, ESC.foot - 0.1, z1, W);           // wall on each side of the escalator's foot
  box(ESC.x1 + 0.3, -5, z0, 5.27, ESC.foot - 0.1, z1, W);
  for (const s of [-1, 1]) box(s * 0.8, ESC.top, z0, s * 0.82, -5, z1, W);
  sign(T('lit_poster2'), -3, ESC.foot - 0.07, z0 + 1.6, 90, 0.73, 1.03);
  sign(T('lit_poster3'), -2, ESC.foot - 0.07, z0 + 1.6, 90, 0.73, 1.03);
  // escalator: up only
  sloped(ESC.x0, ESC.x1, ESC.top, PLAT - 0.4, ESC.foot, z0 - 0.4, 0.4, T('steps'));
  for (const x of [ESC.x0 - 0.15, ESC.x1 + 0.15]) {
    sloped(x - 0.15, x + 0.15, ESC.top, PLAT - 0.4, ESC.foot, z0 - 0.4, 0.62, T('steel'));
    sloped(x - 0.015, x + 0.015, ESC.top, PLAT + 0.2, ESC.foot, z0 + 0.2, 0.7, T('glass'));
    const rail = [[x, ESC.top - 0.9, PLAT + 0.95], [x, ESC.top, PLAT + 0.95], [x, ESC.foot, z0 + 0.95], [x, ESC.foot + 0.9, z0 + 0.95]];
    for (let i = 0; i < 3; i++) beam(rail[i], rail[i + 1], 0.05, T('black'), 6);
    box(x - 0.015, ESC.foot, z0, x + 0.015, ESC.foot + 0.9, z0 + 0.9, T('glass'));
    box(x - 0.015, ESC.top - 0.9, PLAT, x + 0.015, ESC.top, PLAT + 0.9, T('glass'));
  }
  box(ESC.x0, ESC.top - 1.1, PLAT, ESC.x1, ESC.top, PLAT + 0.012, T('steel'));
  box(ESC.x0, ESC.foot, z0, ESC.x1, ESC.foot + 1.1, z0 + 0.012, T('steel'));
  conveyor([ESC.x0, ESC.top - 0.3, z0], [ESC.x1, ESC.foot + 0.2, PLAT + 3], [0, -0.52, 0.3]);
  sign(T('s_escalator'), 2.1, 20.6, z0 + 2.5, 90, 2.6, 0.4, { side: T('black') });
  beam([2.1, 20.6, z0 + 2.7], [2.1, 20.6, z1], 0.03, T('black'));
  // lift
  const { x0, x1, y0, y1 } = CAB, t = 0.1;
  for (const [f, doorY, other] of [[HALL, y1, y0], [PLAT, y0, y1]]) {
    const top = f === HALL ? CEIL + 0.06 : PLAT + 2.75, c = (x0 + x1) / 2, d = doorY === y1 ? 1 : -1;
    box(x0 - t, y0 - t, f, x0, y1 + t, top, T('door'));
    box(x1, y0 - t, f, x1 + t, y1 + t, top, T('door'));
    box(x0, other, f, x1, other - d * t, top, T('steel'));
    box(x0, doorY, f, c - 0.45, doorY + d * t, top, T('door'));
    box(c + 0.45, doorY, f, x1, doorY + d * t, top, T('door'));
    box(c - 0.45, doorY, f + 2.1, c + 0.45, doorY + d * t, top, T('door'));
    sign(T('s_lift'), c, doorY + d * 0.14, f + 2.35, d * 90, 1.1, 0.34);
    box(x0, y0, f + 2.4, x1, y1, f + 2.45, T('steel'));
    box(c - 0.4, (y0 + y1) / 2 - 0.4, f + 2.37, c + 0.4, (y0 + y1) / 2 + 0.4, f + 2.4, T('glow_lamp'));
    light(c, (y0 + y1) / 2, f + 2.1, 4, [0.6, 0.58, 0.52]);
    lift([x0, y0 + (d < 0 ? 0.7 : 0), f], [x1, y1 - (d > 0 ? 0.7 : 0), f + 2],      // all but the doorway
      [0, 0, f === HALL ? PLAT - HALL : HALL - PLAT]);
  }
  box(x0, y0, PLAT - 0.2, x1, y1, PLAT, T('steel'));
  box(x0 - t, y0 - t, PLAT + 2.75, x1 + t, y1 + t, PLAT + 2.85, T('door'));
  // staff door and lockers along the north-west side
  box(-3.9, 20.2, z0, -3, 20.23, z0 + 2.1, T('door'));
  for (let i = 0; i < 5; i++) box(-5.27, 22.3 + i * 0.92, z0, -4.75, 23.2 + i * 0.92, z0 + 0.95, T(i & 1 ? 'steel' : 'white'));
}

// ============ ticket gates and the hall outside them ============
{
  const z0 = HALL, z1 = CEIL;
  const posts = [1.85, 0.74, -0.3, -1.32, -2.27];
  box(-2.5, GATE_Y - 0.85, z0, 2.05, GATE_Y + 0.85, z0 + 0.015, T('dark'));
  posts.forEach((x, i) => {
    const ic = i === 2 || i === 3;
    box(x - 0.11, GATE_Y - 0.75, z0, x + 0.11, GATE_Y + 0.75, z0 + 0.82, T('steel'));
    box(x - 0.13, GATE_Y - 0.6, z0 + 0.82, x + 0.13, GATE_Y + 0.6, z0 + 0.98, T('black'));
    for (const s of [-1, 1]) {
      box(x - 0.14, GATE_Y + s * 0.75, z0, x + 0.14, GATE_Y + s * 0.9, z0 + 0.8, T(ic ? 'gate_pink' : 'gate_blue'));
      sign(T(i === 4 ? 's_no' : ic ? 's_ic' : 's_go'), x, GATE_Y + s * 0.91, z0 + 0.62, s * 90, 0.18, 0.18, { depth: 0.02 });
    }
  });
  for (let x = -5.2; x < -2.45; x += 0.9) {                        // railings beside the gates
    const b = Math.min(x + 0.85, -2.42);
    for (const X0 of [x, b]) beam([X0, GATE_Y, z0], [X0, GATE_Y, z0 + 0.95], 0.025, T('steel'), 6);
    for (const z of [0.12, 0.95]) beam([x, GATE_Y, z0 + z], [b, GATE_Y, z0 + z], 0.025, T('steel'), 6);
    for (let u = x + 0.14; u < b - 0.05; u += 0.14) beam([u, GATE_Y, z0 + 0.12], [u, GATE_Y, z0 + 0.95], 0.01, T('steel'));
  }
  // office, with the ticket machines set into the wall that faces the hall
  box(2.05, 25, z0, 5.27, 33, z1, T('wall'));
  box(2.05, 33, z0, 2.2, 33.9, z1, T('wall'));
  box(2.2, 33, z0, 5.27, 33.75, z0 + 0.75, T('counter'));
  box(2.2, 33, z0 + 0.75, 5.27, 33.45, z0 + 2.1, T('dark'));
  ['s_machine1', 's_machine2', 's_machine3'].forEach((m, i) => sign(T(m), 4.75 - i * 0.95, 33.48, z0 + 1.4, 90, 0.72, 1.3));
  box(2.2, 33, z0 + 2.1, 5.27, 33.9, z1, T('dark'));
  sign(T('s_tickets'), 3.73, 33.93, z0 + 2.5, 90, 3.05, 0.72);
  sign(T('s_line'), 2.02, 29.2, z0 + 1.6, 180, 2.2, 0.72);
  sign(T('s_map'), 2.02, 27, z0 + 1.5, 180, 1.5, 1.2);
  sign(T('lit_poster1'), 2.02, 32.3, z0 + 1.55, 180, 0.73, 1.03);
  sign(T('lit_poster3'), 2.02, 25.6, z0 + 1.55, 180, 0.73, 1.03);
  // signs over the gates, both ways
  const beamAt = (y, z) => { box(-2.4, y - 0.06, z, 2.05, y + 0.06, z + 0.12, T('black')); };
  beamAt(32.4, z0 + 3.05);
  sign(T('s_gate'), -0.2, 32.4, z0 + 2.62, 90, 3.3, 0.73, { depth: 0.12, side: T('steel'), both: true });
  for (const x of [-1.6, 1.2]) beam([x, 32.4, z0 + 3], [x, 32.4, z0 + 4.2], 0.03, T('black'));
  sign(T('s_platform'), -1.9, 27.8, z0 + 2.55, 90, 2.1, 0.33, { depth: 0.1, side: T('black') });
  for (const x of [-2.7, -1.1]) beam([x, 27.8, z0 + 2.7], [x, 27.8, z1], 0.025, T('black'));
  sign(T('s_exit'), -0.6, 24.6, z0 + 2.55, 270, 1.3, 0.33, { depth: 0.1, side: T('black') });
  beam([-0.6, 24.6, z0 + 2.7], [-0.6, 24.6, z1], 0.025, T('black'));
  // the shop unit at the Shimbashi end (shown shut), with a way out on each side of it
  box(-2.9, SHOP_Y, z0, 2.9, END - 0.2, z1, T('wall'));
  for (const x of [-1.4, 1.4]) sign(T('lit_shutter'), x, SHOP_Y - 0.03, z0 + 1.15, 270, 2.5, 2.3, { side: T('dark') });
  box(-2.9, SHOP_Y - 0.12, z0 + 2.32, 2.9, SHOP_Y, z1, T('black'));
  sign(T('s_ways'), 0, SHOP_Y - 0.3, z0 + 2.6, 270, 2.9, 0.38, { depth: 0.08, side: T('black') });
  sign(T('s_map'), -4.2, SHOP_Y + 5.9, z0 + 1.5, 270, 1.6, 1.3);
  box(-5.27, SHOP_Y + 5.94, z0, -2.9, END - 0.2, z1, T('wall'));
  box(2.9, SHOP_Y + 5.94, z0, 5.27, END - 0.2, z1, T('wall'));
  for (const [x, y, a, n] of [[-5.24, 30, 0, 1], [-5.24, 28.8, 0, 2], [-5.24, 39, 0, 3], [5.24, 38, 180, 2], [5.24, 39.2, 180, 1]]) sign(T(`lit_poster${n}`), x, y, z0 + 1.6, a, 0.73, 1.03);
  // guiding blocks: deck to gates to lift and stairs
  const bars = (x0, y0, x1, y1) => box(x0, y0, z0, x1, y1, z0 + 0.016, T('bars'));
  const dots = (x, y) => box(x - 0.3, y - 0.3, z0, x + 0.3, y + 0.3, z0 + 0.02, T('dots'));
  for (const s of [-1, 1]) { bars(s * 3.7, 39.8, s * 4, 43.2); bars(s * 4, 43.2, s * 5.5, 43.5); dots(s * 3.85, 43.35); dots(s * 3.85, 39.5); }
  bars(-3.55, 39.35, 1, 39.65); bars(1.6, 39.35, 3.55, 39.65); dots(1.3, 39.5);
  bars(1.15, 34.8, 1.45, 39.2); dots(1.3, 34.5); bars(1.6, 34.35, 3.3, 34.65);
  bars(1.15, 24.4, 1.45, 34.2); dots(1.3, 24.1);
  bars(-0.2, 23.95, 1, 24.25); bars(-0.5, 21, -0.2, 24.25);
  for (const [x, y] of [[0, 25.5], [-3.6, 24], [-3.6, 28.5], [3.6, 23], [3.7, 18], [2, 13], [2, 8], [2, 2], [-2.5, -2.5], [2.5, -2.5], [3.7, 35.8], [-3.7, 34], [-3.7, 38], [3.7, 39], [0, 39.8], [-4.1, 43.5], [4.1, 43.5], [-0.3, 19.6]]) {
    box(x - 0.6, y - 0.12, z1 - 0.03, x + 0.6, y + 0.12, z1, T('glow_lamp'));
    light(x, y, z1 - 0.3, 6.5, [0.55, 0.53, 0.48]);
  }
}

// ============ viaduct beyond the station ============
// Shimbashi's platform is a floor higher than Shiodome's, and the walkway passes under the track: it climbs on the way there.
const CLIMB = 3.1, climb = (y) => CLIMB * Math.max(0, Math.min(1, (y - 50) / 130)), RUN2 = RUN + CLIMB;
const R = 372;                                                  // edge of the world
const joined = (line) => {                                       // carry on along whichever track starts where this one ends
  const same = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.3;
  for (let more = true; more;) {
    more = false;
    for (const { line: l } of osm.tracks) for (const n of [l, [...l].reverse()]) {
      const [p, q] = line.slice(-2), v = [q[0] - p[0], q[1] - p[1]], w = [n[1][0] - n[0][0], n[1][1] - n[0][1]];
      if (n.length < 20 && same(q, n[0]) && (v[0] * w[0] + v[1] * w[1]) / Math.hypot(...v) / Math.hypot(...w) > 0.99) { line = [...line, ...n.slice(1)]; more = true; }
    }
  }
  return line;
};
const mainLines = osm.tracks.map((t) => t.line).filter((l) => l.length > 20).map((l) => joined(l[0][1] > l[l.length - 1][1] ? [...l].reverse() : l));
// The map's lines have corners where the real track curves: round them off
function smooth(line) {
  for (let pass = 0; pass < 2; pass++) line = line.flatMap((p, i) => {
    const a = line[i - 1], b = line[i + 1];
    if (!a || !b) return [p];
    const u = [a, b].map((q) => [q[0] - p[0], q[1] - p[1], Math.hypot(q[0] - p[0], q[1] - p[1])]);
    if (Math.abs(u[0][0] * u[1][1] - u[0][1] * u[1][0]) / u[0][2] / u[1][2] < 0.012) return [p];
    return u.map(([x, y, L]) => { const k = Math.min(L * 0.3, 4) / L; return [p[0] + x * k, p[1] + y * k]; });
  });
  return line;
}
const CROSS = [[-70.8, 220], [-102.4, 211.6]];                    // where trains leaving Shimbashi change to the other track
const spans = mainLines.map((line, k) => {
  const i = line.findIndex((p, k) => Math.abs(p[0]) < 12 && p[1] <= 0 && line[k + 1][1] > 0), from = line.findIndex((p) => p[1] > -300), x = k ? TRACK : -TRACK;
  return [smooth([...line.slice(from, i + 1).filter((p) => p[1] < -30), [x, -27]]), smooth([[x, END], ...line.slice(i + 1).filter((p) => p[1] > END + 3)])];
});
// a ribbon that climbs with the track
function rising(line, left, right, z0, z1, tex, capTex) {
  const full = line.flatMap((p, i) => {
    const q = line[i + 1];
    return [p, ...(q ? [50, 180].filter((y) => (p[1] - y) * (q[1] - y) < 0).map((y) => [p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]), y]) : [])];
  });
  const [l, r] = edges(full, left, right), h = full.map((p) => climb(p[1]));
  for (let i = 0; i + 1 < full.length; i++) {
    const at = (z) => [[...r[i], z + h[i]], [...r[i + 1], z + h[i + 1]], [...l[i + 1], z + h[i + 1]], [...l[i], z + h[i]]], lo = at(z0), hi = at(z1);
    for (const ks of Math.abs(h[i] - h[i + 1]) < 1e-6 ? [[0, 1, 2, 3]] : [[0, 1, 2], [0, 2, 3]]) prism(ks.map((k) => lo[k]), ks.map((k) => hi[k]), tex, capTex);
  }
}
const gapFor = { 0: [-106, -86], 1: [-87, -67] };                 // no walls where the crossover comes through, on the inner side
for (const [k, pair] of spans.entries()) for (const line of pair) {
  rising(line, 1.75, -1.75, RUN - 0.5, RUN - 0.08, T('girder'), T('track'));
  for (const [a, b] of [[1.75, 1.55], [-1.55, -1.75]]) rising(line, a, b, RUN - 2.1, RUN - 0.5, T('girder'));
  const [g1, g0] = gapFor[k], inner = k ? 1 : -1, open = line.some((p) => p[0] < g1) && line.some((p) => p[0] > g0);
  const cutAt = (x) => { const i = line.findIndex((p) => p[0] < x && p[1] > 195), [p, q] = [line[i - 1], line[i]], u = (x - p[0]) / (q[0] - p[0]); return [i, [x, p[1] + (q[1] - p[1]) * u]]; };
  const pieces = open ? [[...line.slice(0, cutAt(g0)[0]), cutAt(g0)[1]], [cutAt(g1)[1], ...line.slice(cutAt(g1)[0])]] : [line];
  for (const s of [-1, 1]) for (const l of s === inner ? pieces : [line]) {
    const [a, b] = s > 0 ? [1.95, 1.75] : [-1.75, -1.95];
    rising(l, a, b, RUN - 1, RUN + 1, T('girder'));
    rising(l, s * 1.42 + 0.04, s * 1.42 - 0.04, RUN + 0.25, RUN + 0.4, T('steel'));
  }
  for (const d of [-0.75, 0.75]) rising(line, d + 0.28, d - 0.28, RUN - 0.08, RUN, T('path'));
  rising(line, 0.12, -0.12, RUN - 0.08, RUN + 0.04, T('white'));
}
{
  const [p, q] = CROSS, at = (u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
  ribbon([at(0.05), at(0.95)], 1.75, -1.75, RUN2 - 0.5, RUN2 - 0.09, T('girder'), T('track'));
  for (const d of [-0.75, 0.75]) ribbon([at(0.02), at(0.98)], d + 0.28, d - 0.28, RUN2 - 0.09, RUN2 - 0.01, T('path'));
}
const alongX = (line, x) => { const y = along(line.map(([a, b]) => [b, a]), x); return y; };
for (const [k, lo, hi] of [[0, -112, -30], [1, 50, 182]]) {
  for (let y = lo; y <= hi; y += 6) {                            // cross-beams between the two tracks, and piers
    const p = along(spans[0][k], y), q = along(spans[1][k], y), z = RUN + climb(y);
    if (p === undefined || q === undefined) continue;
    const [l, r] = [Math.min(p, q), Math.max(p, q)];
    if (r - l > 3.8) box(l + 1.75, y - 0.2, z - 1.6, r - 1.75, y + 0.2, z - 0.6, T('girder'));
    if (Math.round((y - lo) / 6) % 5 === 2) {
      box(l - 1.6, y - 0.9, z - 3.2, r + 1.6, y + 0.9, z - 2.1, T('white'));
      box((l + r) / 2 - 1, y - 0.9, 0, (l + r) / 2 + 1, y + 0.9, z - 3.2, T('white'));
    }
  }
}
// round the corner and along to Shimbashi the piers are gateways: two round columns and a beam
function portal(p, q, over = 1.2) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), v = [(q[0] - p[0]) / L * over, (q[1] - p[1]) / L * over];
  ribbon([[p[0] - v[0], p[1] - v[1]], [q[0] + v[0], q[1] + v[1]]], 0.8, -0.8, RUN2 - 3.2, RUN2 - 2.1, T('white'));
  for (const c of [p, q]) column(...c, 0, RUN2 - 3.2, 0.8, 0.8, 14, T('white'));
}
const far = spans.map((s) => s[1].filter((p) => p[1] > 195)), nearTrack = (x) => { const ys = far.map((l) => alongX(l, x)); return [Math.min(...ys), Math.max(...ys)]; };
portal([-13.5, 193.5], [2, 201.5]);
for (const x of [-38, -62, -88, -114]) { const [a, b] = nearTrack(x); portal([x, a + 1], [x, b + 1.6]); }
for (let x = -50; x > -140; x -= 6) { const [a, b] = nearTrack(x); if (b - a > 3.8) box(x - 0.2, a + 1.75, RUN2 - 1.6, x + 0.2, b - 1.75, RUN2 - 0.6, T('girder')); }

// ============ decks at concourse level, all the way to Shimbashi ============
const DECK = HALL, NORTH = 262;
const WIDE = { 'Sazanami Path': 2.8, 'Shimbashi Station Pedestrian Bridge': 3.2 };
const turnAt = (a, b, c) => { const v = [b[0] - a[0], b[1] - a[1]], w = [c[0] - b[0], c[1] - b[1]]; return Math.acos(Math.max(-1, Math.min(1, (v[0] * w[0] + v[1] * w[1]) / Math.hypot(...v) / Math.hypot(...w)))); };
const push = (p, from, by) => { const L = Math.hypot(p[0] - from[0], p[1] - from[1]); return [p[0] + (p[0] - from[0]) / L * by, p[1] + (p[1] - from[1]) / L * by]; };
const deckRuns = [];
for (const { name, line: whole } of osm.decks) {
  const length = whole.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - whole[i - 1][0], p[1] - whole[i - 1][1]) : 0), 0);
  const meets = (p) => osm.decks.some((d) => d.line !== whole && d.line.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.2));
  if (name === 'Hamakaze Path' || (name === 'footway' && !(meets(whole[0]) && meets(whole[whole.length - 1])))) continue;   // those lead into the towers
  let line = whole;
  if (line[0][1] > NORTH) { const k = line.findIndex((p) => p[1] < NORTH); line = [[alongX(line.slice(k - 1, k + 1).map(([x, y]) => [y, x]), NORTH), NORTH], ...line.slice(k)]; }
  if (!line.every(([x, y]) => x > -245 && x < 120 && y > -145 && y <= NORTH)) continue;
  const half = WIDE[name] ?? (length < 2 ? 3.2 : 2.3);
  for (let i = 1, from = 0; i < line.length; i++) {              // sharp corners: two straight pieces, squared off
    const last = i === line.length - 1;
    if (!last && turnAt(line[i - 1], line[i], line[i + 1]) < 1.25) continue;
    const part = line.slice(from, i + 1);
    const square = [from > 0, !last];
    if (square[0]) part[0] = push(part[0], part[1], half);
    if (square[1]) part[part.length - 1] = push(part[part.length - 1], part[part.length - 2], half);
    deckRuns.push({ line: part, half, square, main: name.startsWith('Shimbashi') && part.length > 4 });
    from = i;
  }
}
const TERRACE = [-92, 199, -27, 206.6], PIT = [-46.2, 201.9, -36.6, 206];                 // the wide part by the towers, and its stairs
const FORECOURT = [-178, 200.5, -141, 222];
const CLOCK = [-90.6, 78.5, -69.9], clockEdge = (x) => 114.62 - (x + 82.7) * 0.4438;      // timber deck in front of Nippon TV's clock, up to the bridge
const onClockDeck = (x, y) => x > CLOCK[0] && x < CLOCK[2] + 0.05 && y > CLOCK[1] && y < clockEdge(x) + 0.2 && (x > -82.75 || y < 93.6);
const within = ([x0, y0, x1, y1], x, y, e = 0) => x > x0 - e && x < x1 + e && y > y0 - e && y < y1 + e;
const inRun = (d, x, y, e = 0.05) => d.line.some((p, i) => {
  const q = d.line[i + 1];
  if (!q) return false;
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), u = ((x - p[0]) * (q[0] - p[0]) + (y - p[1]) * (q[1] - p[1])) / L, v = Math.abs((x - p[0]) * (q[1] - p[1]) - (y - p[1]) * (q[0] - p[0])) / L;
  return u > -0.1 && u < L + 0.1 && v < d.half + e;
});
const onDeck = (x, y, not) => deckRuns.some((d) => d !== not && inRun(d, x, y)) || [TERRACE, FORECOURT].some((a) => a !== not && within(a, x, y, 0.05)) || (not !== CLOCK && onClockDeck(x, y));
const gaps = [[-14.5, -12, 40, 42], [13.3, 15.7, 40, 42.5], [-5.6, 5.6, 30, 50]];      // stairs, and the station itself
// railing from a to b, leaving out whatever opens onto more deck. Tall glass on the windy side, as in the photos
function rail(a, b, not, style) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 0.6)), at = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
  const clear = Array.from({ length: n }, (_, j) => { const [x, y] = at((j + 0.5) / n); return !onDeck(x, y, not) && !gaps.some((g) => (typeof g === 'function' ? g(x, y) : x > g[0] && x < g[1] && y > g[2] && y < g[3])); });
  for (let j = 0; j < n; j++) if (clear[j]) {
    let e = j;
    while (e + 1 < n && clear[e + 1] && e - j < 17) e++;
    const p = at(j / n), q = at((e + 1) / n), mid = at((j + e + 1) / 2 / n), tall = style === 'screen' && mid[0] > -97 && mid[0] < -30, top = tall ? 2.35 : 1.15;
    ribbon([p, q], 0.02, -0.02, DECK + 0.08, DECK + top, T('glass'));
    beam([...p, DECK + 1.18], [...q, DECK + 1.18], 0.04, T('steel'), 6);
    if (tall) for (const z of [0.5, 0.85]) beam([...p, DECK + z], [...q, DECK + z], 0.03, T('steel'), 6);
    const posts = Math.max(1, Math.round((e + 1 - j) / 3));
    for (let m = 0; m <= posts; m++) {
      const c = at((j + (e + 1 - j) * m / posts) / n);
      box(c[0] - 0.05, c[1] - 0.05, DECK, c[0] + 0.05, c[1] + 0.05, DECK + (tall ? 2.4 : 1.5), T('bronze'));
      if (tall && m % 2 === 0) box(c[0] - 0.14, c[1] - 0.14, DECK + 2.1, c[0] + 0.14, c[1] + 0.14, DECK + 2.75, T('bronze'));
    }
    j = e;
  }
}
// stairs in any direction: from the top at p, towards dir, `steps` risers in `flights` over `length` metres
function descend(p, dir, w, z, steps, flights, length) {
  const rise = 0.16, tread = Math.min(0.36, length / steps), landing = flights > 1 ? (length - tread * (steps - 1)) / (flights - 1) : 0, per = Math.ceil(steps / flights);
  const at = (u, v) => [p[0] + dir[0] * u - dir[1] * v, p[1] + dir[1] * u + dir[0] * v];
  const piece = (u0, u1, v0, v1, a0, a1, b0, b1, tex, cap) => {                       // heights a0..a1 at u0, b0..b1 at u1
    const q = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)];
    prism(q.map((c, i) => [...c, i === 1 || i === 2 ? b0 : a0]), q.map((c, i) => [...c, i === 1 || i === 2 ? b1 : a1]), tex, cap);
  };
  let u = 0, left = steps;
  while (left > 0) {
    const n = Math.min(per, left), u0 = u, z0 = z;
    for (let i = 0; i < n; i++) {
      z -= rise; left--;
      if (!left && z < DECK / 2 - 1) break;                                             // the last riser lands on the street
      piece(u, u + tread, -w, w, z - 0.3, z, z - 0.3, z, T('concrete'));
      u += tread;
    }
    for (const s of [-1, 1]) {
      piece(u0, u, ...(s < 0 ? [-w - 0.1, -w] : [w, w + 0.1]), z0 - 0.45, z0 + 1.05, Math.max(0, z - 0.45), z + 1.05, T('louvre'));
      beam([...at(u0, s * (w - 0.07)), z0 + 0.88], [...at(u, s * (w - 0.07)), z + 0.88], 0.03, T('steel'), 6);
    }
    if (left) {
      piece(u, u + landing, -w, w, z - 0.3, z, z - 0.3, z, T('concrete'));
      for (const s of [-1, 1]) piece(u, u + landing, ...(s < 0 ? [-w - 0.1, -w] : [w, w + 0.1]), z - 0.45, z + 1.05, z - 0.45, z + 1.05, T('louvre'));
      column(...at(u + landing / 2, 0), 0, z - 0.3, 0.3, 0.3, 10, T('white'));
      u += landing;
    }
  }
}
// the stairs OpenStreetMap shows between these decks and the street
for (const [top, foot] of [[[-140.3, 200.5], [-109.5, 201.3]], [[-140.8, 225.8], [-108.4, 227.5]], [[20.3, 210.4], [20.4, 178.9]], [[27.3, 123.4], [56.3, 156.1]], [[-27.3, 86.2], [-68.9, 67.9]]]) {
  const L = Math.hypot(foot[0] - top[0], foot[1] - top[1]), dir = [(foot[0] - top[0]) / L, (foot[1] - top[1]) / L], w = 1.2;
  let u = 0;
  while (onDeck(top[0] + dir[0] * u, top[1] + dir[1] * u) || [-w, w].some((v) => onDeck(top[0] + dir[0] * u - dir[1] * v, top[1] + dir[1] * u + dir[0] * v))) u += 0.05;
  const p = [top[0] + dir[0] * u, top[1] + dir[1] * u];
  const back = (v) => { let k = 0; while (k < 8 && !onDeck(p[0] - dir[0] * k - dir[1] * v, p[1] - dir[1] * k + dir[0] * v)) k += 0.05; return k + 0.05; };
  const deep = Math.max(back(-w), back(w));                        // square off to a deck that meets the stairs at an angle
  ribbon([[p[0] - dir[0] * deep, p[1] - dir[1] * deep], p], w, -w, DECK - 0.4, DECK, T('white'), T('deck'));
  descend(p, dir, w, DECK, 40, 3, L - u);
  gaps.push((x, y) => { const a = (x - p[0]) * dir[0] + (y - p[1]) * dir[1], v = Math.abs((x - p[0]) * dir[1] - (y - p[1]) * dir[0]); return a > -deep - 0.6 && a < 0.6 && v < w; });
}
for (const d of deckRuns) {
  // the cross deck meets the station's two side doors rather than running through it
  const crosses = d.line.some((p) => p[0] < -6) && d.line.some((p) => p[0] > 6) && d.line.every((p) => p[1] > 40 && p[1] < 47);
  const sorted = [...d.line].sort((a, b) => a[0] - b[0]);
  const parts = crosses ? [[...sorted.filter((p) => p[0] < -6), [-X, 43.5]], [[X, 43.5], ...sorted.filter((p) => p[0] > 6)]] : [d.line];
  for (const line of parts) {
    ribbon(line, d.half, -d.half, DECK - 0.7, DECK, T('white'), T('deck'));
    for (const side of edges(line, d.half - 0.08, -d.half + 0.08)) for (let i = 0; i + 1 < side.length; i++) rail(side[i], side[i + 1], d, d.main && side[i][1] > line[i][1] ? 'screen' : '');
    for (const k of crosses ? [] : [0, 1]) {
      const end = k ? line[line.length - 1] : line[0], o = k ? line[line.length - 2] : line[1], L = Math.hypot(end[0] - o[0], end[1] - o[1]), v = [(end[1] - o[1]) / L * d.half, -(end[0] - o[0]) / L * d.half];
      const [a, b] = [[end[0] - v[0], end[1] - v[1]], [end[0] + v[0], end[1] + v[1]]];
      const stairsHere = Math.abs(end[0] + 140.5) < 1 && (end[1] < 201 || end[1] > 225);
      if (d.square[k] || stairsHere) rail(a, b, d);
      else if (!onDeck(...end, d)) ribbon([a, b], 0.1, -0.1, DECK, DECK + 2.2, T('louvre'));                                        // where our piece of the city stops
    }
    for (let i = 0; i + 1 < line.length; i++) {                  // legs
      const [a, b] = [line[i], line[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let u = 8; u < L - 4; u += 20) column(a[0] + (b[0] - a[0]) * u / L, a[1] + (b[1] - a[1]) * u / L, 0, DECK - 0.7, 0.55, 0.55, 10, T('white'));
      if (!d.main && d.half < 2.8) continue;                       // lamp posts
      for (let u = 5; u < L - 2; u += 22) {
        const n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], s = a[0] < 15 ? -1 : 1, x = a[0] + (b[0] - a[0]) * u / L + s * n[0] * (d.half - 0.45), y = a[1] + (b[1] - a[1]) * u / L + s * n[1] * (d.half - 0.45);
        if (within(FORECOURT, x, y, 6)) continue;
        column(x, y, DECK, DECK + 2.7, 0.07, 0.07, 8, T('bronze'));
        column(x, y, DECK + 2.7, DECK + 3.7, 0.12, 0.12, 8, T('bronze'));
      }
    }
  }
}
// the terrace by the towers, with stairs to the street through an opening in it
{
  const [x0, y0, x1, y1] = TERRACE, [a0, b0, a1, b1] = PIT, mid = (b0 + b1) / 2;
  slab(x0, y0, x1, y1, DECK - 0.7, DECK, [PIT], T('white'), T('deck'));
  for (const [a, b] of [[[x0, y0], [x1, y0]], [[x1, y0], [x1, y1]], [[x0, y0], [x0, y1]]]) rail(a, b, TERRACE);
  for (const x of [-72, -56, -32]) column(x, 202.5, 0, DECK - 0.7, 0.55, 0.55, 10, T('white'));
  // fence round the opening, with the pine-tree panels from the photos
  for (const [p, q, face] of [[[a0, b1], [a1, b1], 90], [[a0, b0], [a1, b0], 270], [[a0, b0], [a0, b1], 180], [[a1, b0], [a1, mid], 0]]) {
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(L / 1.05), dx = (q[0] - p[0]) / n, dy = (q[1] - p[1]) / n, out = [Math.round(Math.cos(face * Math.PI / 180)), Math.round(Math.sin(face * Math.PI / 180))];
    for (let i = 0; i <= n; i++) box(p[0] + dx * i - 0.05, p[1] + dy * i - 0.05, DECK, p[0] + dx * i + 0.05, p[1] + dy * i + 0.05, DECK + 1.6, T('bronze'));
    for (const z of [0.95, 1.5]) beam([...p, DECK + z], [...q, DECK + z], 0.03, T('bronze'), 6);
    for (let i = 0; i < n; i++) sign(T('lit_pines'), p[0] + dx * (i + 0.5) + out[0] * 0.03, p[1] + dy * (i + 0.5) + out[1] * 0.03, DECK + 0.48, face, 0.95, 0.75, { side: T('white'), both: true });
  }
  descend([a1, (mid + b1) / 2], [-1, 0], (b1 - mid) / 2 - 0.15, DECK, 20, 1, 7.2);
  box(a0, b0, DECK / 2 - 0.3, a1 - 7.2, b1, DECK / 2, T('concrete'));
  for (const [p, q] of [[[a0, b0], [a0, b1]], [[a0, b0], [a1 - 7.2, b0]], [[a0, b1], [a1 - 7.2, b1]]]) ribbon([p, q], 0.06, -0.06, DECK / 2, DECK / 2 + 1.1, T('louvre'));
  column(a0 + 0.9, mid, 0, DECK / 2 - 0.3, 0.3, 0.3, 10, T('white'));
  descend([a1 - 7.2, (mid + b0) / 2], [1, 0], (mid - b0) / 2 - 0.15, DECK / 2, 20, 1, 7.2);
}
// the timber deck under the clock
{
  const [x0, y0, x1] = CLOCK, deck = (r) => prism(r.map((p) => [...p, DECK - 0.7]), r.map((p) => [...p, DECK]), T('white'), T('timber'));
  deck([[-82.7, y0], [x1, y0], [x1, clockEdge(x1)], [-82.7, clockEdge(-82.7)]]);
  deck([[x0, y0], [-82.7, y0], [-82.7, 93.6], [x0, 93.6]]);
  rail([x1 - 0.08, y0], [x1 - 0.08, clockEdge(x1)], CLOCK);
  rail([x0, y0 + 0.08], [x1, y0 + 0.08], CLOCK);
  for (const [x, y] of [[-72, 82], [-72, 94], [-72, 105], [-86, 82]]) column(x, y, 0, DECK - 0.7, 0.45, 0.45, 10, T('white'));
  box(-77.3, 95, DECK, -76.3, 110, DECK + 0.2, T('concrete'));
  box(-77.2, 95.1, DECK + 0.2, -76.4, 109.9, DECK + 0.6, T('grass'));
}
// glass canopy between the two towers, rising towards the hotel
{
  const [x0, x1, y0, y1] = [-83.2, -62.6, 115.8, 150], z = (x) => DECK + 5.6 + (x - x0) * 0.13;
  const sheet = (a, b, c, d, lo, hi, tex) => { const r = [[a, c], [b, c], [b, d], [a, d]]; prism(r.map((p) => [...p, z(p[0]) + lo]), r.map((p) => [...p, z(p[0]) + hi]), tex); };
  sheet(x0, x1, y0, y1, 0, 0.04, T('glass'));
  for (let y = y0; y <= y1 + 0.01; y += (y1 - y0) / 14) sheet(x0, x1, y - 0.04, y + 0.04, -0.3, 0, T('steel'));
  for (let x = x0 + 0.1; x <= x1; x += 1.7) sheet(x - 0.05, x + 0.05, y0, y1, -0.14, 0, T('steel'));
  for (let y = y0 + 2; y < y1; y += 7.5) { column(-79.4, y, DECK - 0.7, z(-79.4) - 0.1, 0.11, 0.11, 10, T('steel')); column(-64, y, 0, z(-64) - 0.1, 0.16, 0.16, 10, T('steel')); }
}
// yellow guiding strip along the whole way, gate to gate
const ROUTE = [[15.9, 44.4], [28.2, 44.8], [28.5, 73.8], [28.2, 82.6], [26.7, 123.4], [26.5, 149.6], [25.8, 208.9], [19.1, 208.9], [-33.9, 208.2], [-85.6, 206.1], [-134.2, 204.8], [-146, 205], [-146, 211.5], [-181, 211.5]];
for (let i = 0; i + 1 < ROUTE.length; i++) {
  const [a, b] = [ROUTE[i], ROUTE[i + 1]], across = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
  ribbon([a, b], 0.15, -0.15, DECK, DECK + 0.016, T(across ? 'bars_x' : 'bars'));
  if (i && turnAt(ROUTE[i - 1], a, b) > 0.8) box(a[0] - 0.45, a[1] - 0.45, DECK, a[0] + 0.45, a[1] + 0.45, DECK + 0.02, T('dots'));
}
// signposts at the turns
function post(pic, x, y, angle) {
  const r = angle * Math.PI / 180;
  for (const s of [-1, 1]) column(x - Math.sin(r) * 0.85 * s, y + Math.cos(r) * 0.85 * s, DECK, DECK + 2.85, 0.05, 0.05, 8, T('bronze'));
  sign(T(pic), x, y, DECK + 2.5, angle, 2.2, 0.62, { depth: 0.08, side: T('bronze') });
}
post('lit_to_shimbashi_l', 30.2, 46.5, 180);
post('lit_to_shimbashi_l', 27.4, 212.6, 270);
post('lit_to_shimbashi_u', -28, 205, 0);
post('lit_to_shiodome_u', -100, 204.3, 180);
post('lit_to_shiodome_r', 28.7, 207.5, 180);
post('lit_to_shiodome_r', 27.6, 42.9, 90);

// ============ Shimbashi Station (U01) ============
// Platforms, tracks, decks, and where each way up starts, turns and arrives, are from OpenStreetMap. Photos say what the platform looks
// like. Estimated: the hall and its gates, every height, and what is stairs and what is an escalator.
const SHIMBASHI = { plat: PLAT + CLIMB, x: -190 };                // platform height, and the middle of a standing train
{
  const runs = deckRuns.filter((d) => d.line.some((p) => p[0] < -240)).map((d) => d.line).sort((a, b) => a[0][1] - b[0][1]), south = (x) => alongX(runs[0], x), north = (x) => alongX(runs[1], x);
  const top = RUN2 - 2.15, E = -150, W = -238, FRONT = -178, BACK = -233.5, P = SHIMBASHI.plat, MID = DECK + 24 * 7.9 / 49;
  const quad = (xa, xb, lo, hi, z0, z1, tex, cap) => { const r = [[xb, lo(xb)], [xa, lo(xa)], [xa, hi(xa)], [xb, hi(xb)]]; prism(r.map((p) => [...p, z0]), r.map((p) => [...p, z1]), tex, cap); };
  const edgeS = (x) => south(x) - 2.5, edgeN = (x) => north(x) + 2.5, inS = (x) => south(x) + 2.35, inN = (x) => north(x) - 2.35;
  box(-177.95, FORECOURT[1], DECK - 0.7, FORECOURT[2], FORECOURT[3], DECK, T('white'), T('deck'));
  // the same, with holes: [x0, y0, x1, y1]
  const holed = (xa, xb, lo, hi, z0, z1, holes, tex, cap) => {
    const xs = [...new Set([xa, xb, ...holes.flatMap((h) => [h[0], h[2]])])].sort((p, q) => q - p);
    for (let i = 0; i + 1 < xs.length; i++) {
      let from = lo;
      for (const h of holes.filter((h) => h[0] < xs[i] && h[2] > xs[i + 1]).sort((p, q) => p[1] - q[1])) { quad(xs[i], xs[i + 1], from, () => h[1], z0, z1, tex, cap); from = () => h[3]; }
      quad(xs[i], xs[i + 1], from, hi, z0, z1, tex, cap);
    }
  };
  const STEPS_UP = [-211.1, 207.3, -201.25, 212.25], ESCS = [-232, 207.3, -221.4, 211.9];      // shafts through the hall's ceiling
  const STEPS_TOP = [-211, 207.3, -204.5, 209.7], ESC_TOP = [-227.3, 210.3, -221.4, 211.75];     // openings in the platform
  holed(E, W, edgeS, edgeN, top - 0.2, top, [STEPS_UP, ESCS], T('wall'));                  // ceiling over the forecourt, hall and decks
  for (const x of [-153, -167]) for (const y of [205.6, 217.6]) box(x - 0.5, y - 0.5, 0, x + 0.5, y + 0.5, top - 0.2, T('wall'));
  for (let x = E - 3; x > W; x -= 14) for (const y of [edgeS(x) + 0.45, edgeN(x) - 0.45]) box(x - 0.3, y - 0.3, 0, x + 0.3, y + 0.3, top - 0.2, T('wall'));
  for (let x = E - 4; x > FRONT; x -= 6) for (const y of [203.5, 211.5, 219.5]) {
    column(x, y, top - 0.24, top - 0.2, 0.3, 0.3, 12, T('glow_lamp'));
    if (y === 211.5) light(x, y, top - 0.8, 10, [0.42, 0.41, 0.38]);
  }
  // the hall: glass front, gates, and the ways up behind them
  quad(FRONT, BACK, inS, inN, DECK - 0.7, DECK, T('white'), T('hall_white'));
  quad(BACK, W, inS, inN, DECK - 0.7, top - 0.2, T('shell'));
  quad(BACK + 0.05, BACK, (x) => inS(x) + 0.2, (x) => inN(x) - 0.2, DECK, top - 0.2, T('wall'));
  for (const f of [inS, (x) => inN(x) - 0.2]) quad(FRONT, BACK, f, (x) => f(x) + 0.2, DECK, top - 0.2, T('wall'));
  const lo = inS(FRONT), hi = inN(FRONT), door = [209.3, 213.7];
  for (const [a, b] of [[lo, door[0]], [door[1], hi]]) {
    box(FRONT - 0.03, a, DECK + 0.1, FRONT + 0.03, b, DECK + 3, T('glass'));
    for (let k = 0, n = Math.round((b - a) / 1.4); k <= n; k++) box(FRONT - 0.06, a + (b - a) * k / n - 0.05, DECK, FRONT + 0.06, a + (b - a) * k / n + 0.05, DECK + 3, T('steel'));
    box(FRONT - 0.06, a, DECK, FRONT + 0.06, b, DECK + 0.1, T('steel'));
  }
  box(FRONT - 0.2, lo, DECK + 3, FRONT + 0.2, hi, top - 0.2, T('wall'));
  sign(T('s_shimbashi'), FRONT + 0.24, 211.5, DECK + 3.65, 0, 7, 0.95, { side: T('steel') });
  // gates
  const gx = -185;
  box(gx - 0.9, 206.7, DECK, gx + 0.9, 216.3, DECK + 0.015, T('dark'));
  for (let i = 0; i < 8; i++) {
    const y = 207.8 + i * 1.06, ic = i % 3 === 1;
    box(gx - 0.75, y - 0.11, DECK, gx + 0.75, y + 0.11, DECK + 0.82, T('steel'));
    box(gx - 0.6, y - 0.13, DECK + 0.82, gx + 0.6, y + 0.13, DECK + 0.98, T('black'));
    for (const s of [-1, 1]) box(gx + s * 0.75, y - 0.14, DECK, gx + s * 0.9, y + 0.14, DECK + 0.8, T(ic ? 'gate_pink' : 'gate_blue'));
    sign(T(i === 7 ? 's_no' : ic ? 's_ic' : 's_go'), gx + 0.91, y, DECK + 0.62, 0, 0.18, 0.18, { depth: 0.02 });
  }
  for (const [a, b] of [[inS(gx) + 0.2, 207.6], [215.4, inN(gx) - 0.2]]) { box(gx - 0.02, a, DECK + 0.1, gx + 0.02, b, DECK + 1.1, T('glass_tint')); beam([gx, a, DECK + 1.1], [gx, b, DECK + 1.1], 0.04, T('steel'), 6); }
  box(gx - 0.3, inS(gx) + 0.2, DECK + 2.55, gx + 0.3, inN(gx) - 0.2, DECK + 2.75, T('glow_blue'));
  box(gx - 0.3, inS(gx) + 0.2, DECK + 2.75, gx + 0.3, inN(gx) - 0.2, top - 0.2, T('wall'));
  const lampAt = (x, y, r = 8.5) => { box(x - 0.12, y - 0.6, top - 0.23, x + 0.12, y + 0.6, top - 0.2, T('glow_lamp')); light(x, y, top - 0.6, r, [0.62, 0.61, 0.57]); };
  for (const x of [-181, -189, -196]) for (const y of [207, 211.5, 216]) lampAt(x, y);
  for (const x of [-203, -211, -219, -227]) for (const y of [204.4, 215]) lampAt(x, y);
  for (const y of [207.5, 211.5]) lampAt(-215.5, y);
  // stairs: up towards the gates, a turn, and back up to the platform. 49 risers in all
  const rise = 7.9 / 49, stepBox = (x, x2, y0, y1, z0, z1) => box(x, y0, z0, x2, y1, z1, T('hall_white'));
  for (let i = 0; i < 24; i++) stepBox(-211 + i * 0.3, -210.7 + i * 0.3, 209.9, 212.1, DECK, DECK + (i + 1) * rise);
  box(-203.8, 207.45, DECK, -201.4, 212.1, MID, T('wall'), T('hall_white'));
  box(-211, 207.45, DECK, -203.8, 209.65, MID - 0.4, T('wall'));
  for (let i = 0; i < 24; i++) stepBox(-203.8 - i * 0.3, -204.1 - i * 0.3, 207.45, 209.65, MID - 0.4, MID + (i + 1) * rise);
  const walls = ([x0, y0, x1, y1], z0, z1, open, t = 0.15) => {   // round a shaft, leaving out the sides named
    if (!open.includes('s')) box(x0, y0, z0, x1, y0 + t, z1, T('wall'));
    if (!open.includes('n')) box(x0, y1 - t, z0, x1, y1, z1, T('wall'));
    if (!open.includes('w')) box(x0, y0 + t, z0, x0 + 0.1, y1 - t, z1, T('wall'));
    if (!open.includes('e')) box(x1 - t, y0 + t, z0, x1, y1 - t, z1, T('wall'));
  };
  const under = RUN2 + 0.6, slopeX = (xa, za, xb, zb, y0, y1, d0, d1, tex) => {              // upright, following a slope along x
    if (xa > xb) [xa, za, xb, zb] = [xb, zb, xa, za];
    const ring = (d) => [[xa, y0, za + d], [xb, y0, zb + d], [xb, y1, zb + d], [xa, y1, za + d]];
    prism(ring(d0), ring(d1), tex);
  };
  walls(STEPS_UP, DECK, top - 0.2, 'w'); walls(STEPS_UP, top - 0.2, under, '');
  box(-211, 209.68, DECK, -203.8, 209.87, MID, T('wall'));
  slopeX(-211, P, -203.8, MID, 209.68, 209.87, -4.1, 1, T('wall'));
  for (const [y, xa, za, xb, zb] of [[212.02, -211, DECK, -203.8, MID], [209.97, -211, DECK, -203.8, MID], [207.53, -203.8, MID, -211, P], [209.58, -203.8, MID, -211, P]]) beam([xa, y, za + 0.9], [xb, y, zb + 0.9], 0.03, T('soft_steel'), 6);    // not solid, or its end catches anyone close to the wall
  box(-212.1, 209.9, DECK, -211.5, 212.1, DECK + 0.012, T('dots'));
  box(-212.1, 207.45, P, -211.5, 209.65, P + 0.012, T('dots'));
  // escalators, up only: away from the gates, a turn, and back
  const RUNS = (P - MID) / Math.tan(Math.PI / 6), FOOT = -221.5, TURN = FOOT - RUNS;
  const escalator = (y, xa, za, xb, zb) => {
    const d = Math.sign(xb - xa);
    slopeX(xa, za, xb, zb, y - 0.5, y + 0.5, -0.4, 0, T('steps'));
    for (const c of [y - 0.65, y + 0.65]) {
      slopeX(xa, za, xb, zb, c - 0.15, c + 0.15, -0.4, 0.22, T('steel'));
      slopeX(xa, za, xb, zb, c - 0.015, c + 0.015, 0.2, 0.9, T('glass'));
      const r = [[xa - d * 0.9, za], [xa, za], [xb, zb], [xb + d * 0.9, zb]].map(([x, z]) => [x, c, z + 0.95]);
      for (let i = 0; i < 3; i++) beam(r[i], r[i + 1], 0.05, T('black'), 6);
      for (const [x, e, z] of [[xa, -d, za], [xb, d, zb]]) box(x, c - 0.015, z, x + e * 0.9, c + 0.015, z + 0.9, T('glass'));
    }
    for (const [x, e, z] of [[xa, -d, za], [xb, d, zb]]) box(x, y - 0.5, z, x + e * 1.1, y + 0.5, z + 0.012, T('steel'));
    conveyor([Math.min(xa - d * 0.2, xb + d * 0.3), y - 0.5, za], [Math.max(xa - d * 0.2, xb + d * 0.3), y + 0.5, zb + 3], [d * 0.52, 0, 0.3]);
  };
  escalator(208.25, FOOT, DECK, TURN, MID);
  escalator(211, TURN, MID, FOOT, P);
  {                                                               // unseen: steers anyone close to the wall past the end of the handrail
    const wedge = [[TURN - 1.7, 211.76], [TURN - 0.85, 211.48], [TURN - 0.85, 211.76]], at = (z) => wedge.map((p) => [...p, z]);
    prism(at(MID), at(MID + 2.2), 'common/clip');
  }
  box(-231.9, 207.45, DECK, TURN, 211.75, MID, T('wall'), T('hall_white'));
  box(TURN, 209.1, DECK, -221.4, 210.2, under, T('wall'));
  box(TURN, 210.2, DECK, -221.5, 211.75, MID - 0.4, T('wall'));
  slopeX(TURN, MID, FOOT, P, 210.2, 211.75, -0.75, -0.4, T('wall'));
  walls(ESCS, DECK, top - 0.2, 'e'); walls(ESCS, top - 0.2, under, '');
  box(-221.5, 210.2, DECK, -221.4, 211.75, top - 0.2, T('wall'));
  // lift, in at one side and out at the other
  {
    const x0 = -217.6, x1 = -215.7, y0 = 209.7, y1 = 211.3, t = 0.1, c = (y0 + y1) / 2, xm = (x0 + x1) / 2;
    for (const [f, door, d, h] of [[DECK, x1, 1, top - 0.2], [P, x0, -1, P + 2.75]]) {
      const back = door === x1 ? x0 : x1;
      for (const [p, q] of [[y0 - t, y0], [y1, y1 + t]]) box(x0 - t, p, f, x1 + t, q, h, T('steel'));
      box(back, y0, f, back - d * t, y1, h, T('steel'));
      for (const [p, q] of [[y0, c - 0.45], [c + 0.45, y1]]) box(door, p, f, door + d * t, q, h, T('door'));
      box(door, c - 0.45, f + 2.1, door + d * t, c + 0.45, h, T('door'));
      sign(T('s_lift'), door + d * 0.14, c, f + 2.35, d > 0 ? 0 : 180, 1.1, 0.34);
      box(x0, y0, f + 2.4, x1, y1, f + 2.45, T('steel'));
      box(xm - 0.4, c - 0.4, f + 2.37, xm + 0.4, c + 0.4, f + 2.4, T('glow_lamp'));
      light(xm, c, f + 2.1, 4, [0.6, 0.58, 0.52]);
      lift([x0 + (d < 0 ? 0.7 : 0), y0, f], [x1 - (d > 0 ? 0.7 : 0), y1, f + 2], [0, 0, f === DECK ? P - DECK : DECK - P]);
    }
    box(x0 - t, y0 - t, P + 2.75, x1 + t, y1 + t, P + 2.85, T('steel'));
  }
  // what you see on coming through the gates
  sign(T('s_led_s2'), -201.2, 208.8, DECK + 2.3, 0, 2, 0.56, { side: T('black') });
  sign(T('s_led_s1'), -201.2, 211, DECK + 2.3, 0, 2, 0.56, { side: T('black') });
  sign(T('s_line_s'), -201.2, 209.75, DECK + 1.35, 0, 3.4, 1.1, { side: T('steel') });
  for (const [x, y] of [[-213.2, 211], [-220.2, 208.25]]) {
    sign(T(x > -215 ? 's_platform' : 's_escalator'), x, y, DECK + 2.6, x > -215 ? 180 : 0, 2.1, 0.33, { depth: 0.1, side: T('black') });
    for (const d of [-0.8, 0.8]) beam([x, y + d, DECK + 2.75], [x, y + d, top - 0.2], 0.025, T('black'));
  }
  sign(T('s_exit'), -196, 211.5, DECK + 2.6, 180, 1.5, 0.38, { depth: 0.1, side: T('black'), both: true });
  for (const d of [-0.5, 0.5]) beam([-196, 211.5 + d, DECK + 2.75], [-196, 211.5 + d, top - 0.2], 0.025, T('black'));
  for (const [i, x] of [-194, -199, -205, -224].entries()) { sign(T(`lit_poster${i % 3 + 1}`), x, inS(x) + 0.28, DECK + 1.6, 90, 1.1, 1.55); sign(T(`lit_poster${(i + 1) % 3 + 1}`), x, inN(x) - 0.28, DECK + 1.6, 270, 1.1, 1.55); }
  sign(T('s_map'), BACK + 0.09, 214.5, DECK + 1.6, 0, 2.2, 1.7, { side: T('steel') });
  const guide = [[-189, 211.5], [-199, 211.5], [-199, 214.6], [-213.6, 214.6], [-213.6, 211], [-219.8, 208.25]];
  for (let i = 0; i + 1 < guide.length; i++) { const [a, b] = [guide[i], guide[i + 1]]; ribbon([a, b], 0.15, -0.15, DECK, DECK + 0.016, T(Math.abs(b[0] - a[0]) > 1 ? 'bars_x' : 'bars')); box(b[0] - 0.3, b[1] - 0.3, DECK, b[0] + 0.3, b[1] + 0.3, DECK + 0.02, T('dots')); }
  // platform floor above, between the tracks, under an arched roof
  holed(E - 2, W, (x) => nearTrack(x)[0] + 1.3, (x) => nearTrack(x)[1] - 1.3, under, P, [STEPS_TOP, ESC_TOP], T('wall'), T('hall_white'));
  // platform doors. Trains use platform 2, the near track; nothing runs from platform 1 yet
  const stopAt = (k) => { const line = far[k], y = alongX(line, SHIMBASHI.x), i = line.findIndex((p, j) => p[0] >= SHIMBASHI.x && line[j + 1][0] < SHIMBASHI.x), v = [line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]], L = Math.hypot(...v); return { o: [SHIMBASHI.x, y], fwd: [v[0] / L, v[1] / L] }; };
  const look = { z: P, a: -35, b: 45, frame: 'steel', band: 'navy' };
  const sides = [platformDoors({ ...stopAt(0), s: 1, stop: 1, header: 'lit_header_s2', ...look }), platformDoors({ ...stopAt(1), s: -1, header: 'lit_header_s1', ...look })];
  for (const [k, s] of [[0, 1], [1, -1]]) {
    const { at, bar, angle } = sides[k];
    for (const y of DOORS) { bar(s * 1.42, y - 0.8, P, s * 1.95, y + 0.8, P + 0.012, T('dots')); bar(s * 1.42, y - 1.6, P, s * 2.6, y - 1.45, P + 0.008, T('dark')); bar(s * 1.42, y + 1.45, P, s * 2.6, y + 1.6, P + 0.008, T('dark')); }
    bar(s * 2.75, -34, P, s * 3.05, 44, P + 0.014, T('bars_x'));
    bar(s * 3.5, -34, P, s * 4.1, 44, P + 0.006, T('floor_dark'));
    for (let y = -31.5; y < 45; y += 9) {                         // steel posts between the doors, carrying dark ribs over the platform
      if (y > 44) continue;
      bar(s * 1.5, y - 0.22, P, s * 1.94, y + 0.22, P + 3.05, T('steel'));
      sign(T('s_stop'), ...at(s * 1.97, y), P + 2.1, angle, 0.3, 0.3, { depth: 0.03 });
    }
  }
  for (const [x, dir] of [[-155, 1], [-235, -1]]) {               // glazed ends
    const a = nearTrack(x)[0] + 1.4, b = nearTrack(x)[1] - 1.4, n = 7;
    box(x - 0.05, a, P, x + 0.05, b, P + 0.15, T('dark'));
    box(x - 0.01, a, P + 0.15, x + 0.01, b, P + 2.25, T('glass'));
    box(x - 0.12, a, P + 2.22, x + 0.12, b, P + 2.6, T('steel'));
    for (let i = 0; i <= n; i++) { const y = a + (b - a) * i / n; box(x - 0.05, y - 0.05, P, x + 0.05, y + 0.05, P + 2.25, T('steel')); }
    for (const y of [207, 215]) sign(T('s_board_s'), x - dir * 0.16, y, P + 1.5, dir > 0 ? 180 : 0, 1.8, 1.1, { side: T('steel') });
  }
  // rails round the openings, and a canopy with the way out on it
  for (const [[x0, y0, x1, y1], open] of [[STEPS_TOP, x => x < -208], [ESC_TOP, x => x > -224]]) {
    glassRail(x0, y0, x1, y0, P); glassRail(x0, y1, x1, y1, P);
    const shut = open(x0) ? x1 : x0;
    glassRail(shut, y0, shut, y1, P);
  }
  {
    const cx = -207.5, cy = 208.5, N2 = 20, ring = (a, b, z) => Array.from({ length: N2 }, (_, i) => [cx + a * Math.cos(i / N2 * 2 * Math.PI), cy + b * Math.sin(i / N2 * 2 * Math.PI), z]);
    prism(ring(4.2, 1.75, P + 2.75), ring(4.4, 1.95, P + 2.95), T('white'), T('steel'));
    for (const x of [-210.6, -204.4]) for (const y of [207.1, 209.9]) column(x, y, P, P + 2.76, 0.07, 0.07, 8, T('steel'));
    sign(T('s_exit'), -211.2, cy, P + 2.5, 180, 1.5, 0.38, { depth: 0.1, side: T('black'), both: true });
  }
  // black frames with boards in them, benches, and hanging displays, down the middle
  for (const x of [-162, -172, -183, -194]) {
    for (const s of [-0.95, 0.95]) box(x + s - 0.05, 211.35, P, x + s + 0.05, 211.45, P + 2.35, T('black'));
    box(x - 1, 211.35, P + 2.35, x + 1, 211.45, P + 2.45, T('black'));
    sign(T('s_board_s'), x, 211.4, P + 2.02, 90, 1.1, 0.64, { depth: 0.06, side: T('black'), both: true });
    for (const [pic, d] of [['s_line_s', -0.45], ['s_map', 0.45]]) sign(T(pic), x + d, 211.4, P + 1.2, 90, 0.85, 0.85, { depth: 0.06, side: T('black'), both: true });
    for (const y of [210.3, 212.5]) { box(x + 1.6, y - 0.24, P + 0.38, x + 4, y + 0.24, P + 0.44, T('steel')); for (const d of [1.8, 3.8]) box(x + d - 0.04, y - 0.2, P, x + d + 0.04, y + 0.2, P + 0.38, T('dark')); }
  }
  const high = (y) => RUN2 + 3.6 + 2.6 * Math.sin(Math.PI * (y - edgeS(SHIMBASHI.x) + 1) / (edgeN(SHIMBASHI.x) - edgeS(SHIMBASHI.x) + 2));
  for (const x of [-167, -188, -219]) for (const [y, pic] of [[207, 's_led_s2'], [215.2, 's_led_s1']]) {
    box(x - 0.05, y - 1, P + 2.85, x + 0.05, y + 1, P + 2.93, T('black'));
    for (const d of [-0.8, 0.8]) beam([x, y + d, P + 2.9], [x, y + d, high(y) + 0.1], 0.02, T('black'));
    for (const a of [0, 180]) { sign(T(pic), x, y + 0.2, P + 2.6, a, 1.4, 0.42, { depth: 0.1, side: T('black') }); sign(T('s_clock'), x, y - 0.8, P + 2.6, a, 0.42, 0.42, { depth: 0.1, side: T('black') }); }
  }
  for (let x = -158; x > -236; x -= 9) for (const y of [207.2, 215]) { column(x, y, high(y) - 0.12, high(y) + 0.1, 0.14, 0.14, 10, T('glow_lamp')); light(x, y, high(y) - 0.4, 8.5, [0.42, 0.4, 0.36]); }
  for (const [f, k] of [[edgeS, 1], [edgeN, -1]]) {
    const [a, b] = k > 0 ? [f, (x) => f(x) + 0.2] : [(x) => f(x) - 0.2, f];
    quad(E, W, a, b, top, RUN2 + 1.4, T('shell'));
    quad(E, W, (x) => a(x) + 0.08, (x) => b(x) - 0.08, RUN2 + 1.4, RUN2 + 3.6, T('glass_tint'));
    for (let x = E; x >= W; x -= 4) box(x - 0.08, f(x) - 0.12, RUN2 + 1.4, x + 0.08, f(x) + 0.12, RUN2 + 3.7, T('steel'));
  }
  const arch = (u) => RUN2 + 3.6 + 2.6 * Math.sin(Math.PI * u), at = (x, u) => edgeS(x) - 1 + (edgeN(x) - edgeS(x) + 2) * u;
  const us = [0, 0.1, 0.2, 0.3, 0.4, 0.46, 0.54, 0.6, 0.7, 0.8, 0.9, 1];
  for (let i = 0; i + 1 < us.length; i++) {
    const u = us[i], v = us[i + 1], ridge = u === 0.46;
    const sheet = (xa, xb, lo, hi, under, over) => {              // from xa down to xb; two triangles, as the edges aren't parallel
      const r = (z) => [[xb, at(xb, u), arch(u) + z], [xa, at(xa, u), arch(u) + z], [xa, at(xa, v), arch(v) + z], [xb, at(xb, v), arch(v) + z]], a = r(lo), b = r(hi);
      for (const k of [[0, 1, 2], [0, 2, 3]]) prism(k.map((j) => a[j]), k.map((j) => b[j]), under, over);
    };
    for (const [xa, xb] of ridge ? [[E + 2.5, -158], [-234, W]] : [[E + 2.5, W]]) sheet(xa, xb, 0, 0.25, T('white'), T('roof'));
    if (ridge) {
      sheet(-158, -234, 0.2, 0.23, T('glass'), T('glass'));
      for (let x = -158; x > -233.9; x -= 2) sheet(x, x - 0.12, -0.05, 0.3, T('white'), T('white'));
    }
    for (let x = -158.5; x > W; x -= 4.5) sheet(x + 0.11, x - 0.11, -0.2, 0, T('dark'), T('dark'));
    const g = [[E + 2.5, at(E, u)], [E + 2.6, at(E, u)], [E + 2.6, at(E, v)], [E + 2.5, at(E, v)]], za = [arch(u), arch(u), arch(v), arch(v)];
    prism(g.map((p, j) => [...p, za[j] - 0.9]), g.map((p, j) => [...p, za[j] + 0.25]), T('white'));
  }
  sign(T('s_shimbashi'), E + 2.66, 211.6, RUN2 + 5.95, 0, 6.2, 0.75, { side: T('white') });
}
{
  // stairs down to the street, on both sides of the station
  for (const [x, from] of [[-13.25, 36], [14.5, 36]]) {
    const w = 1.2, T0 = 41.3;
    box(x - w, from, DECK - 0.4, x + w, T0, DECK, T('white'), T('deck'));
    for (const s of [-1, 1]) glassRail(x + s * (w - 0.05), from, x + s * (w - 0.05), T0 - 0.1, DECK, 1.15);
    const [foot] = stairs(x - w, x + w, from, DECK, -1, 4, 10, 0.33, 1.5, T('concrete'));
    let y = from, z = DECK;
    for (let f = 0; f < 4; f++) {
      const y2 = y - (f < 3 ? 3.3 : from - foot - 3 * 4.8), z2 = z - 1.6;
      for (const s of [-1, 1]) {
        sloped(x + s * w, x + s * (w + 0.1), y, z - 0.45, y2, z2 - (f < 3 ? 0.45 : 0), 1.5, T('louvre'));
        if (f < 3) box(x + s * w, y2, z2 - 0.45, x + s * (w + 0.1), y2 - 1.5, z2 + 1.05, T('louvre'));
      }
      y = y2 - 1.5; z = z2;
    }
    box(x - w, T0 - 0.9, DECK, x + w, T0 - 0.3, DECK + 0.012, T('dots'));
    for (const yy of [from + 3, from - 9.4]) if (yy < 40) box(x - 0.25, yy - 0.25, 0, x + 0.25, yy + 0.25, (yy > from ? DECK : DECK - 3.3) - 0.4, T('white'));
  }
}

// ============ street ============
box(-R, -R, -0.6, R, R, 0, 'common/none', T('paving'));
const width = (r) => (r.lanes ? r.lanes * 3.3 : /secondary$/.test(r.kind) ? 9 : /link/.test(r.kind) ? 5 : /service/.test(r.kind) ? 4 : 6);
const tidy = (l) => l.filter((p, i) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 0.6).filter(([x, y]) => Math.abs(x) < R - 12 && Math.abs(y) < R - 12);
for (const r of osm.roads) {
  const line = tidy(r.line), w = width(r) / 2;
  if (r.bridge || line.length < 2) continue;
  ribbon(line, w, -w, 0, 0.03, 'common/none', T('asphalt'));
  if (!/secondary$/.test(r.kind)) continue;
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i], line[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), at = (u, o) => [a[0] + (b[0] - a[0]) * u / L - (b[1] - a[1]) / L * o, a[1] + (b[1] - a[1]) * u / L + (b[0] - a[0]) / L * o];
    if (Math.hypot(...a) > 220 && Math.hypot(...b) > 220) continue;
    for (let u = 1; u + 5 < L; u += 10) ribbon([at(u, 0), at(u + 5, 0)], 0.08, -0.08, 0.03, 0.045, T('line'));
    for (const o of [w - 0.35, -w + 0.35]) if (L > 12) ribbon([at(3, o), at(L - 3, o)], 0.07, -0.07, 0.03, 0.045, T('line'));
  }
}
// planting in the middle of the road, under and beyond the station
for (const [y0, y1] of [[-60, -31], [-18, -10], [-4, 4], [10, 18], [50, 62], [106, 136], [140, 176]]) {
  box(-1.5, y0, 0, 2.6, y1, 0.25, T('concrete'));
  box(-1.3, y0 + 0.2, 0.25, 2.4, y1 - 0.2, 0.7, T('grass'));
}
// ginkgo trees along both pavements, as in the photos
for (let y = -100; y < 198; y += 11) for (const [x, leaf] of [[-18.5, 'leafgreen'], [19.5, 'leafgold']]) {
  if (osm.buildings.some((b) => b.line.some((p) => Math.hypot(p[0] - x, p[1] - y) < 5)) || (y > 36 && y < 50) || [-3, 0, 3].some((a) => [-3, 0, 3].some((b) => onDeck(x + a, y + b))) || (x < 0 && y > 0 && y < 18)) continue;
  box(x - 0.9, y - 0.9, 0, x + 0.9, y + 0.9, 0.12, T('concrete'), T('grass'));
  tree(x, y, 0, rand(3.4, 4.6), rand(1.9, 2.5), T(leaf), T('trunk'));
}
// entrances to the Oedo Line below, shut behind glass for now
for (const roof of osm.subwayRoofs) {
  const xs = roof.map((p) => p[0]), ys = roof.map((p) => p[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  if (Math.abs(y0) > 40) continue;
  const n = x0 > 0 ? (y0 > 0 ? 9 : 10) : (y0 > 0 ? 7 : 8), front = y1, d = 1;
  box(x0, y0, 2.7, x1, y1, 2.95, T('white'));
  box(x0, y0, 0, x1, y1, 0.12, T('concrete'));
  for (const x of [x0 + 0.15, x1 - 0.15]) { box(x - 0.02, y0 + 0.3, 0.12, x + 0.02, y1 - 0.3, 2.7, T('glass')); for (let y = y0 + 0.3; y < y1; y += 2.1) box(x - 0.07, y - 0.07, 0, x + 0.07, y + 0.07, 2.7, T('steel')); }
  box(x0 + 0.2, front - d * 0.4, 0.12, x1 - 0.2, front - d * 0.45, 2.1, T('louvre'));
  box(x0 + 0.2, y0 + y1 - front + d * 0.3, 0.12, x1 - 0.2, y0 + y1 - front + d * 0.35, 2.7, T('white'));
  sign(T(`s_exit${n}`), (x0 + x1) / 2, front + d * 0.04, 2.42, d * 90, 2.6, 0.6, { side: T('steel') });
}
// a few cars waiting at the kerb
for (const [x, y, tex] of [[-10.6, -14, 'black'], [-10.6, -20.5, 'taxi'], [5.4, 22, 'car'], [10.6, -30, 'taxi'], [-5.6, 62, 'car']]) {
  box(x - 0.85, y - 2.3, 0.3, x + 0.85, y + 2.3, 0.85, T(tex));
  const q = (w, l, z) => [[x - w, y - l - 0.1, z], [x + w, y - l - 0.1, z], [x + w, y + l - 0.1, z], [x - w, y + l - 0.1, z]];
  prism(q(0.82, 1.4, 0.85), q(0.66, 0.95, 1.38), T('glass_tint'));
  prism(q(0.66, 0.95, 1.38), q(0.62, 0.9, 1.45), T(tex));
  prism(q(0.7, 1.1, 0.85), q(0.5, 0.8, 1.3), T('black'));
  for (const dy of [-1.4, 1.4]) box(x - 0.8, y + dy - 0.32, 0.03, x + 0.8, y + dy + 0.32, 0.6, T('black'));
}

// ============ the towers ============
const LOOK = { 151481808: ['grid', 'fins', 26], 151481857: ['curtain'], 151481753: ['check'], 151481849: ['stone'], 151481820: ['tan'], 151481757: ['teal'], 151481850: ['slate'], 151481755: ['slate'], 607023387: ['curtain'], 151481752: ['panel'], 151481836: ['stone'], 151481750: ['stone'] };
const TALL = { 151481752: 13, 151481836: 32, 151481750: 34 };           // nine-storey blocks the map gives no height for
for (const b of osm.buildings) {
  if (b.id === 1554347835) continue;                              // the clock, below
  b.height = TALL[b.id] ?? b.height;
  if (b.line.length < 3 || b.line.some(([x, y]) => Math.max(Math.abs(x), Math.abs(y)) > R - 4)) continue;
  const [look, base, split] = LOOK[b.id] ?? [b.height > 110 ? ['curtain', 'dark', 'bands', 'grid'][b.id % 4] : b.height > 60 ? 'bands' : ['brick', 'stone', 'bands'][b.id % 3]];
  if (base) outline(b.line, 0, split, T(`far_${base}`), T('roof'));
  outline(b.line, split ?? 0, b.height, T(`far_${look}`), T('roof'));
}

// ============ Nippon TV's big clock ============
// A much simplified version of the copper clock Hayao Miyazaki designed, hung over a shop window. u runs to the right as you face it.
{
  const Y = 103, B = DECK + 3.5, BACK = -82.75, C = T('copper'), D = T('copper_roof'), W = T('glow_warm');
  const part = (u0, u1, z0, z1, front, tex = C) => box(BACK, Y + u0, B + z0, front, Y + u1, B + z1, tex);
  const dome = (u, z, r, h, x, tex = D) => { column(x, Y + u, B + z, B + z + h * 0.55, r, r * 0.82, 12, tex); column(x, Y + u, B + z + h * 0.55, B + z + h, r * 0.82, r * 0.25, 12, tex); };
  const arch = (u, z, w, h, x, tex = W) => {                     // a round-topped window
    box(x - 0.02, Y + u - w / 2, B + z, x + 0.03, Y + u + w / 2, B + z + h - w / 2, tex);
    const top = Array.from({ length: 9 }, (_, i) => [Math.cos(i / 8 * Math.PI) * w / 2, Math.sin(i / 8 * Math.PI) * w / 2]);
    for (let i = 0; i < 8; i++) { const r = [[0, 0], top[i], top[i + 1]].map(([a, b]) => [Y + u + a, B + z + h - w / 2 + b]); prism(r.map((p) => [x - 0.02, ...p]), r.map((p) => [x + 0.03, ...p]), tex); }
  };
  const fence = (u0, u1, z, x) => { part(u0, u1, z - 0.14, z, x + 0.1); beam([x, Y + u0, B + z + 0.62], [x, Y + u1, B + z + 0.62], 0.04, C); for (let u = u0; u <= u1 + 0.01; u += 0.26) box(x - 0.02, Y + u - 0.02, B + z, x + 0.02, Y + u + 0.02, B + z + 0.62, C); };
  // shop window and the white band the clock stands on
  box(BACK, 94.5, DECK, -78.5, 111.2, DECK + 0.5, T('dark'));
  box(BACK, 94.5, DECK + 0.5, -78.9, 111.2, DECK + 2.6, T('far_panel'));
  for (const [u, t] of [[-6.5, 'taxi'], [-4, 'leafgreen'], [-1.2, 'taxi'], [2, 'teal'], [4.4, 'taxi'], [6.6, 'gate_pink']]) box(-78.9, Y + u - 0.7, DECK + 0.6, -78.82, Y + u + 0.7, DECK + 2.3, T(t));
  box(-78.5, 94.5, DECK + 0.5, -78.46, 111.2, DECK + 2.6, T('glass'));
  for (let y = 94.5; y <= 111.3; y += 2.783) box(-78.55, y - 0.05, DECK + 0.5, -78.4, y + 0.05, DECK + 2.6, T('steel'));
  box(BACK, 94.4, DECK + 2.6, -78.1, 111.6, B, T('wall'));
  // the drum and its face
  const cz = B + 4.1, cyl = (x0, x1, r, tex, u = 0, z = cz, n = 24) => beam([x0, Y + u, z], [x1, Y + u, z], r, tex, n);
  part(-8.3, 8.3, 0, 3, -81.6);
  part(-7.6, 7.6, 3, 5.4, -81.9);
  cyl(BACK, -78.3, 3.35, C);
  cyl(-78.3, -77.9, 3.1, C);
  sign(T('lit_bigclock'), -77.87, Y, cz, 0, 4.3, 4.3, { side: C });
  for (let i = 0; i < 8; i++) {                                  // its roof
    const at = (k, r) => { const a = (28 + k * 15.5) * Math.PI / 180; return [Y + Math.cos(a) * r * 1.04, cz + Math.sin(a) * r * 0.98]; };
    const r = [at(i, 3.4), at(i, 3.85), at(i + 1, 3.85), at(i + 1, 3.4)];
    prism(r.map((p) => [BACK, ...p]), r.map((p) => [-77.2, ...p]), D);
  }
  part(-1, 1, 7.7, 8.9, -78.6);                                  // lantern
  arch(0, 7.85, 1.5, 1.1, -78.58);
  cyl(-78.6, -78.5, 0.28, T('gate_pink'), 0, B + 8.35, 10);
  dome(0, 8.9, 1.2, 0.45, -80);
  for (const s of [-1, 1]) {                                     // clawed feet
    beam([-78.6, Y + s * 2.5, B + 1.9], [-77.9, Y + s * 3.3, B + 0.8], 0.28, C, 8);
    blob(-77.9, Y + s * 3.4, B + 0.55, 0.72, 0.72, 0.62, C);
  }
  // houses on the left
  part(-8.5, -6, 0.1, 2.7, -79.2); arch(-7.25, 0.4, 1.7, 2, -79.18);
  part(-5.8, -3.6, 0.5, 2.6, -79.6); arch(-4.8, 0.8, 1.1, 1.5, -79.58);
  fence(-6.2, -3.3, 2.9, -78.6);
  column(-80.6, Y - 7.3, B + 2.7, B + 5.2, 1.35, 1.25, 12, C); arch(-7.3, 3, 1.1, 1.8, -79.3, C); dome(-7.3, 5.2, 1.75, 1.5, -80.6);
  column(-80.4, Y - 4.8, B + 2.9, B + 6.4, 0.9, 0.75, 12, C); arch(-4.8, 4.4, 0.8, 1.3, -79.6); dome(-4.8, 6.4, 1.05, 0.7, -80.4);
  // and on the right
  part(4.6, 8.2, 0.4, 0.7, -78.4); column(-80.4, Y + 6.4, B + 0.7, B + 2.1, 1.6, 1.6, 12, C); arch(6.4, 0.75, 1.9, 1.4, -78.78); dome(6.4, 2.1, 2.05, 1.2, -80.3);
  for (let i = 0; i < 6; i++) part(3.5 + i * 0.28, 3.78 + i * 0.28, 0.5, 2.6 - i * 0.34, -79);
  column(-80.5, Y + 4.5, B + 3.2, B + 5.1, 1.05, 1, 12, C); arch(4.5, 3.5, 0.95, 1.4, -79.46); dome(4.5, 5.1, 1.4, 0.9, -80.5);
  fence(3.4, 7.4, 3.3, -78.9);
  column(-80.6, Y + 6.5, B + 3.3, B + 5.9, 0.75, 0.65, 10, C); arch(6.5, 4.2, 0.6, 1.1, -79.88); dome(6.5, 5.9, 0.9, 0.6, -80.6);
  part(7.3, 8.5, 3, 6, -80); column(-80.8, Y + 7.9, B + 6, B + 7.1, 0.85, 0.6, 10, C); dome(7.9, 7.1, 0.75, 0.4, -80.8);
  for (const s of [-1, 1]) { column(-80.6, Y + s * 9, B - 1.1, B + 2.6, 0.42, 0.42, 10, C); blob(-80.6, Y + s * 9, B + 2.8, 0.62, 0.62, 0.55, C); }
  light(-76.8, Y, B + 1, 8, [0.3, 0.2, 0.09]);
  // dark conifers below the deck
  for (const [x, y, h] of [[-65.5, 82, 11], [-63, 90.5, 9.5], [-66.3, 98, 10]]) {
    column(x, y, 0, 2, 0.22, 0.18, 6, T('trunk'));
    for (let i = 0; i < 4; i++) column(x, y, 1.6 + i * h * 0.2, 1.6 + i * h * 0.2 + h * 0.33, 2 - i * 0.42, 0.15, 8, T('fir'));
  }
}

// ============ trains ============
// 7300-series size: six 8.5 m bodies on a 9 m pitch, 2.5 m wide, two 1.1 m doors a side. How they move: shared/common/train.h.
// Every piece is measured from the middle of its car's floor, and lit at a workbench up in the sky.
{
  const BENCH = [-300, -60, 280], TRAINS = 3, W = 1.25, t = 0.08, D = TRAIN_DOORS, HALF = 4.25, roofZ = RUN + 3.34 - PLAT;
  const B = (i) => [BENCH[0], BENCH[1] + i * 16, BENCH[2]];
  let bench = 0;
  const piece = (props, per, build, where = B(bench++)) => part({ classname: 'train_part', origin: vec(where), copies: per, ...props }, () => build(
    (x0, y0, z0, x1, y1, z1, ...tex) => box(where[0] + x0, where[1] + y0, where[2] + z0, where[0] + x1, where[1] + y1, where[2] + z1, ...tex), where));
  const body = (back, front) => (b, [X, Y, Z]) => {               // back, front: whether the train ends there
    const ring = (d, z) => [[X - W + d, Y - HALF, Z + z], [X + W - d, Y - HALF, Z + z], [X + W - d, Y + HALF, Z + z], [X - W + d, Y + HALF, Z + z]];
    b(-W, -HALF, -0.25, W, HALF, 0, T('train_blue'), T('train_floor'));
    b(-1, -3.95, RUN + 0.2 - PLAT, 1, 3.95, -0.25, T('black'));
    for (const y of [-2.9, 2.9]) for (const s of [-1, 1]) b(s * 0.6, y - 0.45, RUN - PLAT, s * 0.9, y + 0.45, RUN + 0.9 - PLAT, T('black'));
    prism(ring(0, 2.05), ring(0.22, roofZ), T('train'));
    b(-0.12, -HALF + 0.2, 2.02, 0.12, HALF - 0.2, 2.05, T('glow_lamp'));
    for (const y of [-2.6, 0, 2.6]) light(X, Y + y, Z + 1.9, 4.5, [0.42, 0.42, 0.4]);
    for (const s of [-1, 1]) {
      const p = s * (W - t), q = s * W, mid = s * (W - t / 2), X0 = s * (W - t);
      for (const [y, e] of [[-HALF, D[0] - 0.55], [D[0] + 0.55, D[1] - 0.55], [D[1] + 0.55, HALF]]) {
        b(p, y, 0, q, e, 0.72, T('train'));
        b(p + s * 0.02, y, 0.42, q + s * 0.004, e, 0.6, T('train_blue'));
        b(p, y, 1.78, q, e, 2.05, T('train'));
        b(mid - 0.01, y + 0.1, 0.72, mid + 0.01, e - 0.1, 1.78, T('glass'));
        for (const v of [y, e - 0.1]) b(p, v, 0.72, q, v + 0.1, 1.78, T('train'));
        { b(X0, y + 0.45, 0.28, X0 - s * 0.45, e - 0.15 - (e === HALF ? 0.3 : 0), 0.44, T('seat')); b(X0, y + 0.45, 0.44, X0 - s * 0.08, e - 0.15 - (e === HALF ? 0.3 : 0), 0.72, T('seat')); }
      }
      for (const d of D) {
        b(p, d - 0.55, 1.9, q, d + 0.55, 2.05, T('train'));
        for (const k of [-0.75, 0.75]) beam([X + X0 - s * 0.42, Y + d + k, Z], [X + X0 - s * 0.42, Y + d + k, Z + 2.05], 0.018, T('steel'), 6);
      }
      beam([X + s * 0.62, Y - HALF + 0.3, Z + 1.85], [X + s * 0.62, Y + HALF - 0.3, Z + 1.85], 0.015, T('steel'));
    }
    for (const [s, nose] of [[-1, back], [1, front]]) {
      const e = s * HALF, w = s > 0 ? 0.7 : 0.66, z = s > 0 ? 0 : -0.01;
      if (nose) {                                                 // the front seat: these trains have no driver
        b(-W, e, -0.4, W, e + s * 0.3, 0.68, T('train'));
        b(-W + 0.06, e, 1.8, W - 0.06, e + s * 0.22, 2.1, T('train'));
        for (const k of [-1, 1]) b(k * (W - 0.1), e, 0.68, k * (W - 0.02), e + s * 0.24, 1.8, T('train'));
        b(-W + 0.1, e + s * 0.2, 0.68, W - 0.1, e + s * 0.22, 1.8, T('glass'));
        sign(T('s_nose'), X, Y + e + s * 0.32, Z + 0.14, s * 90, 2.25, 1.08, { depth: 0.04, side: T('black') });
        b(-0.85, e - s * 0.75, 0.28, 0.85, e - s * 0.3, 0.44, T('seat'));
        continue;
      }
      for (const k of [-1, 1]) b(k * 0.5, e - s * 0.06, 0, k * W, e, 2.05, T('train'));
      b(-0.5, e - s * 0.06, 1.95, 0.5, e, 2.05, T('train'));
      // half of the way through to the next car; the two halves overlap, so they can turn
      b(-w, e, z - 0.1, w, e + s * 0.42, z, T('dark'));
      b(-w, e, 1.95 + z, w, e + s * 0.42, 2.05 + z, T('dark'));
      for (const k of [-1, 1]) b(k * (w - 0.18), e, z, k * w, e + s * 0.42, 1.95 + z, T('dark'));
    }
  };
  piece({ cars: 1 }, TRAINS, body(true, false));
  piece({ cars: 30 }, TRAINS * 4, body(false, false));
  piece({ cars: 32 }, TRAINS, body(false, true));
  const doorBench = B(bench++);
  for (const s of [-1, 1]) for (const k of [-1, 1]) piece({ side: s, slide: k * 0.5 * 32 }, TRAINS * 6, (b) => {
    for (const d of D) {
      const x = s * (W - t / 2), [lo, hi] = k < 0 ? [d - 0.55, d] : [d, d + 0.55];
      b(x - 0.02, lo, 0, x + 0.02, hi, 0.5, T('train'));
      b(x - 0.02, lo, 1.82, x + 0.02, hi, 1.9, T('train'));
      for (const v of [lo, hi - 0.06]) b(x - 0.02, v, 0.5, x + 0.02, v + 0.06, 1.82, T('train'));
      b(x - 0.008, lo + 0.06, 0.5, x + 0.008, hi - 0.06, 1.82, T('glass'));
    }
  }, doorBench);
  for (const [route, name] of [[0, 'shimbashi'], [1, 'toyosu']]) for (const [cars, s] of [[1, -1], [32, 1]])
    piece({ route, cars }, TRAINS, (b, [X, Y, Z]) => sign(T(`s_to_${name}`), X, Y + s * (HALF + 0.24), Z + 1.95, s * 90, 1.7, 0.24, { depth: 0.03, side: T('black') }));
  // over each way through to the next car, but not over the windows at the two ends
  for (const [next, name] of [[1, 'shimbashi'], [2, 'shiodome'], [-1, 'end']]) for (const [cars, s] of [[62, -1], [31, 1]])
    piece({ next, cars }, 5, (b, [X, Y, Z]) => sign(T(`s_in_${name}`), X, Y + s * (HALF - 0.1), Z + 1.9, s * -90, 1.2, 0.2, { depth: 0.03, side: T('black') }));

  // the still copy people really stand in (the "yard"): only its collision
  const [X, Y, Z] = [-300, -200, 280], clip = (x0, y0, z0, x1, y1, z1) => box(X + x0, Y + y0, Z + z0, X + x1, Y + y1, Z + z1, 'train/clip'), L = 3 * CAR;
  clip(-2.2, -L - 1, -0.3, 2.2, L + 1, 0);
  for (const s of [-1, 1]) {
    let y = -L - 1;
    for (const d of [...DOORS, L + 1.55]) { clip(s * (W - t), y, 0, s * 2.2, d - 0.55, 2.5); y = d + 0.55; }
    for (const d of DOORS) {
      const c = Math.floor((d + L) / CAR) * CAR - L + CAR / 2, outer = d < c ? [c - HALF + 0.45, d - 0.7] : [d + 0.7, c + HALF - 0.45];
      clip(s * (W - t - 0.45), outer[0], 0, s * (W - t), outer[1], 1.2);
      if (d < c) clip(s * (W - t - 0.45), d + 1, 0, s * (W - t), d + 4.5 - 0.7, 1.2);
    }
    for (let c = 1; c < 6; c++) clip(s * 0.64, c * CAR - L - 0.31, 0, s * (W - t), c * CAR - L + 0.31, 2.5);           // a bit wider than it looks, so nobody catches on it
    clip(-W, s * (L - 0.25), 0, W, s * (L + 1), 2.5);
    clip(-0.85, s * (L - 1), 0, 0.85, s * (L - 0.55), 1.2);
    part({ classname: 'func_gate', name: s > 0 ? 'right' : 'left' }, () => { for (const d of DOORS) clip(s * (W - t), d - 0.55, 0, s * W, d + 0.55, 2.3); });
  }

  // the line, floor by floor: out on the near track, back over the crossover and down the other one
  const back = spans[1][1], leave = back.findIndex((p) => p[0] < CROSS[0][0] + 5), end = spans[0][1], join = end.findIndex((p) => p[0] < CROSS[1][0] - 5);
  const lines = [[...spans[0][0], ...end], [...spans[1][0], ...back.slice(0, leave - 2), ...smooth([...back.slice(leave - 2, leave), ...CROSS, ...end.slice(join, join + 2)]), ...end.slice(join + 2)]];
  const routes = lines.map((line) => line.flatMap((p, i) => {     // the climb starts and ends between the map's points
    const q = line[i + 1];
    return [p, ...(q ? [50, 180].filter((y) => (p[1] - y) * (q[1] - y) < 0).map((y) => [p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]), y]) : [])];
  }).map((p) => [...p, PLAT + climb(p[1])]));
  const when = (line, test) => { let d = 0; for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i], line[i + 1]], L = Math.hypot(...b.map((v, k) => v - a[k])), u = test(a, b); if (u >= 0 && u < 1) return d + L * u; d += L; } throw new Error('never gets there'); };
  const atY = (Y0) => (a, b) => (Y0 - a[1]) / (b[1] - a[1]), atX = (X0) => (a, b) => (b[0] < -150 ? (X0 - a[0]) / (b[0] - a[0]) : -1);
  const stops = [when(routes[0], atY(0)), when(routes[0], atX(SHIMBASHI.x)), when(routes[1], atY(0)), when(routes[1], atX(SHIMBASHI.x))];
  routes.forEach((r, i) => r.forEach((p) => entity({ classname: 'train_point', route: i, origin: vec(p) })));
  entity({ classname: 'train_line', origin: vec([X, Y, Z]), pitch: CAR * 32, count: TRAINS, stops: vec(stops), starts: vec([30, 30]), dwell: '26 30 22', speed: vec([9, 0.9]) });
}

// ============ sound, light, edges ============
for (const [x, y, z, s] of [[-9, 0, 1, 'traffic'], [9, 30, 1, 'traffic'], [9, -30, 1, 'traffic'], [0, 0, 12.5, 'hum'], [0, 33, 8, 'hum'], [0, -6, 7.5, 'escalator'], [0, -12, 12, 'escalator'], [-0.3, 19.5, 8.5, 'birds'], [-0.3, 10, 12.5, 'birds'], [16, 120, 1, 'traffic'], [-5, 200, 1, 'traffic'], [-60, 216, 1, 'traffic'], [-118, 216, 1, 'traffic'], [-184, 211.5, 9, 'hum'], [-190, 211.5, 18, 'hum'], [-225, 208.25, 8.5, 'escalator'], [-225, 211, 12.5, 'escalator']])
  entity({ classname: 'ambient', origin: vec([x, y, z]), sound: `sound/${s}${s === 'escalator' ? '.ogg' : '.wav'}` });
for (const [x0, y0, x1, y1] of [[-262, -150, -260, 264], [113, -150, 115, 264], [-262, -152, 115, -150], [-262, 264, 115, 266]]) box(x0, y0, 0, x1, y1, 40, 'common/clip');
for (const s of [-1, 1]) {                                        // no walking off along the track from the train or platform ends
  box(-6.1, s * 29.5, RUN, 6.1, s * 29.6, RUN + 8, 'common/clip');
  box(s * 6.1, -30, PLAT - 1, s * 6.2, 30, PLAT + 6, 'common/clip');
}
sky(R, -20, 300);
start(0.9, 4, PLAT + 0.8, 90);
console.log(text({ message: 'Shiodome',
  steps: 'tile=shio/floor,shio/floor_dark,shio/hall,shio/hall_dark,shio/dots,shio/bars,shio/bars_x,shio/hall_white,shio/lit_wheel,shio/glass,train/clip;metal=shio/steps,shio/steel,shio/dark;grass=shio/grass;wood=shio/timber',
  speed: 200, radius: 8, detail: [[-34, -70, 34, 75], [12, 75, 36, 262], [-244, 194, 36, 229], [-92, 74, -26, 194], [-310, -80, -290, 240]].flat().map((v) => v * 32).join(' '), sun: '-0.22 -0.95 0.82', sun_color: '0.8 0.72 0.58', sky_color: '0.36 0.41 0.48', ambient: '0.5 0.5 0.505' }));
