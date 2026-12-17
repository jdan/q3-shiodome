// Shiodome Station (U02) and its surroundings, in metres.
// +y runs along the platform towards Shimbashi (north-east), +x is to the right of that, z = 0 is the street.
//
// From OpenStreetMap (osm.json): tracks, platform size, decks, stairs to the street, roads, building outlines and heights.
// From photos: what is where inside, and what it looks like. From published figures: the train's size and door spacing.
// Estimated from photos, because nobody publishes them: every floor height, and distances inside the concourse.
import { readFileSync } from 'fs';
import { createMap } from '../shared/tools/mapkit.mjs';
const osm = JSON.parse(readFileSync(new URL('osm.json', import.meta.url)));
const T = (n) => `shio/${n}`;
const { prism, box, column, beam, outline, edges, ribbon, sign, decal, tree, entity, vec, conveyor, lift, light, start, sky, text, rand } = createMap({
  unit: 32, repeat: Object.fromEntries(Object.entries({
    floor: 2.4, floor_dark: 2.4, hall: 2.4, hall_dark: 2.4, paving: 2.4, deck: 2.4, wall: 1.2, shell: 2.4, shell_yellow: 2.4, slats: 1.6, slats_hall: 1.6, louvre: 1.2,
    dots: 0.6, bars: 0.6, column: 2, concrete: 4, white: 4, black: 2, steel: 2, dark: 2, bronze: 2, pink: 2, teal: 2, ring: 0.6, counter: 1, door: 2, girder: 4, roof: 3,
    track: 4, path: 4, asphalt: 5, line: 3, grass: 3, trunk: 2, leafgreen: 3, leafgold: 3, train: 2, train_blue: 2, train_floor: 1, seat: 0.5, car: 2, taxi: 2, glass: 2, glass_tint: 2, glass_reed: 0.5, steps: 0.4,
    far_grid: 19, far_fins: 12, far_curtain: 16, far_dark: 16, far_bands: 16, far_stone: 14, far_brick: 14,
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
// Platform 1 (x > 0) has a train in, so its doors are open; platform 2's are shut.
for (const s of [-1, 1]) {
  const x = s * 2.75, t = 0.04, open = s > 0, Z = PLAT;
  for (const y of DOORS) {
    for (const k of [-1, 1]) {                                     // two leaves, 0.8 m each
      const a = y + k * (open ? 0.8 : 0), b = a + k * 0.8, X = open ? x + s * 0.06 : x, lo = Math.min(a, b), hi = Math.max(a, b);
      box(X - t, lo + 0.07, Z + 0.15, X + t, hi - 0.07, Z + 2.1, T('glass'));
      for (const e of [[lo, lo + 0.07], [hi - 0.07, hi]]) box(X - t, e[0], Z, X + t, e[1], Z + 2.2, T('teal'));
      box(X - t, lo + 0.07, Z, X + t, hi - 0.07, Z + 0.15, T('teal'));
      box(X - t, lo + 0.07, Z + 2.1, X + t, hi - 0.07, Z + 2.2, T('teal'));
    }
    sign(T(s > 0 ? 'lit_header1' : 'lit_header2'), x, y, Z + 2.52, s > 0 ? 180 : 0, 4.5, 0.6, { depth: 0.26, side: T('shell_yellow') });
  }
  for (let i = 0; i <= DOORS.length; i++) {                        // fixed glass between them
    const a = i ? DOORS[i - 1] + 0.8 : -27, b = i < DOORS.length ? DOORS[i] - 0.8 : 27, mid = (a + b) / 2;
    box(x - 0.05, a, Z, x + 0.05, b, Z + 0.14, T('dark'));
    for (const y of b - a > 2 ? [a + 0.05, mid, b - 0.05] : [a + 0.05, b - 0.05]) box(x - 0.05, y - 0.05, Z + 0.14, x + 0.05, y + 0.05, Z + 2.22, T('steel'));
    box(x - 0.01, a + 0.1, Z + 0.14, x + 0.01, b - 0.1, Z + 0.8, T('glass_tint'));
    box(x - 0.01, a + 0.1, Z + 0.8, x + 0.01, b - 0.1, Z + 1.3, [T('glass'), T('glass'), T('glass_reed')]);
    box(x - 0.01, a + 0.1, Z + 1.3, x + 0.01, b - 0.1, Z + 2.22, T('glass'));
  }
}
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

// ============ train at platform 1 ============
// 7300-series size: six 8.5 m bodies on a 9 m pitch, 2.5 m wide, two 1.1 m doors a side.
for (let car = 0; car < 6; car++) {
  const cy = -22.5 + car * 9, y0 = cy - 4.25, y1 = cy + 4.25, xa = TRACK - 1.25, xb = TRACK + 1.25, z = PLAT, t = 0.08, roofZ = RUN + 3.34;
  box(xa, y0, z - 0.25, xb, y1, z, T('train_blue'), T('train_floor'));
  box(xa + 0.25, y0 + 0.3, RUN + 0.2, xb - 0.25, y1 - 0.3, z - 0.25, T('black'));
  for (const wy of [cy - 2.9, cy + 2.9]) for (const s of [-1, 1]) box(TRACK + s * 0.6, wy - 0.45, RUN, TRACK + s * 0.9, wy + 0.45, RUN + 0.9, T('black'));
  const ring = (d) => [[xa + d, y0, 0], [xb - d, y0, 0], [xb - d, y1, 0], [xa + d, y1, 0]], lift3 = (r, h) => r.map(([a, b]) => [a, b, h]);
  prism(lift3(ring(0), z + 2.05), lift3(ring(0.22), roofZ), T('train'));
  box(TRACK - 0.12, y0 + 0.2, z + 2.02, TRACK + 0.12, y1 - 0.2, z + 2.05, T('glow_lamp'));
  light(TRACK, cy - 2, z + 1.9, 4.5, [0.5, 0.5, 0.48]);
  light(TRACK, cy + 2, z + 1.9, 4.5, [0.5, 0.5, 0.48]);
  for (const s of [-1, 1]) {
    const [p, q] = s < 0 ? [xa, xa + t] : [xb - t, xb], mid = (p + q) / 2, doors = [cy - 2.25, cy + 2.25];
    let y = y0;
    for (const d of [...doors, null]) {
      const e = d === null ? y1 : d - 0.55;
      box(p, y, z, q, e, z + 0.72, T('train'));
      box(p - 0.004, y, z + 0.42, q + 0.004, e, z + 0.6, T('train_blue'));
      box(p, y, z + 1.78, q, e, z + 2.05, T('train'));
      box(mid - 0.01, y + 0.1, z + 0.72, mid + 0.01, e - 0.1, z + 1.78, T('glass_tint'));
      for (const v of [y, e - 0.1]) box(p, v, z + 0.72, q, v + 0.1, z + 1.78, T('train'));
      if (d === null) break;
      box(p, d - 0.55, z + 1.9, q, d + 0.55, z + 2.05, T('train'));
      if (s > 0) {                                                // far side: shut
        box(p, d - 0.55, z, q, d + 0.55, z + 0.5, T('train'));
        box(mid - 0.01, d - 0.5, z + 0.5, mid + 0.01, d + 0.5, z + 1.85, T('glass_tint'));
        for (const v of [d - 0.55, d - 0.04, d + 0.47]) box(p, v, z + 0.5, q, v + 0.08, z + 1.9, T('train'));
      }
      y = d + 0.55;
    }
    // seats along the sides, and poles
    const X0 = s < 0 ? xa + t : xb - t;
    for (const [a, b] of [[y0 + 0.5, doors[0] - 0.7], [doors[0] + 0.7, doors[1] - 0.7], [doors[1] + 0.7, y1 - 0.5]]) if (b - a > 0.5) {
      box(X0, a, z + 0.28, X0 - s * 0.45, b, z + 0.44, T('seat'));
      box(X0, a, z + 0.44, X0 - s * 0.08, b, z + 0.72, T('seat'));
    }
    for (const d of doors) for (const k of [-0.7, 0.7]) column(X0 - s * 0.42, d + k, z, z + 2.05, 0.018, 0.018, 6, T('steel'));
  }
  // ends: a nose at each end of the train, gangways between cars
  for (const s of [-1, 1]) {
    const e = s < 0 ? y0 : y1, nose = (s < 0 && car === 0) || (s > 0 && car === 5);
    if (nose) {
      const r = (d, w) => { const q = [[TRACK - w, e, 0], [TRACK + w, e, 0], [TRACK + w - 0.12, e + s * d, 0], [TRACK - w + 0.12, e + s * d, 0]]; return s > 0 ? q : q.reverse(); };
      prism(lift3(r(0.3, 1.25), z - 0.4), lift3(r(0.12, 1.22), z + 2), T('train'));
      sign(T('s_front'), TRACK, e + s * 0.32, z + 0.78, s * 90, 2.25, 2.4, { depth: 0.06, side: T('black') });
    } else {
      for (const k of [-1, 1]) box(TRACK + k * 0.5, e - s * 0.06, z, TRACK + k * 1.25, e, z + 2.05, T('train'));
      box(TRACK - 0.5, e - s * 0.06, z + 1.95, TRACK + 0.5, e, z + 2.05, T('train'));
      if (s > 0) {
        box(TRACK - 0.7, e, z - 0.1, TRACK + 0.7, e + 0.5, z, T('dark'));
        box(TRACK - 0.7, e, z + 1.95, TRACK + 0.7, e + 0.5, z + 2.05, T('dark'));
        for (const k of [-1, 1]) box(TRACK + k * 0.5, e, z, TRACK + k * 0.7, e + 0.5, z + 1.95, T('dark'));
      }
    }
  }
}

// ============ viaduct beyond the station ============
const through = osm.tracks.map((t) => t.line).filter((l) => l.length > 20);
const mainLines = through.map((l) => (l[0][1] > l[l.length - 1][1] ? [...l].reverse() : l));
function stretch(line, lo, hi) {                                 // the part of a track between two y values near the station
  const c = line.findIndex((p, i) => i + 1 < line.length && Math.abs(p[0]) < 12 && p[1] <= 0 && line[i + 1][1] > 0);
  const out = [];
  for (const [from, step, stop] of [[c, -1, lo], [c + 1, 1, hi]]) {
    const part = [];
    for (let i = from, last = [along(line.slice(c, c + 2), step < 0 ? 0 : 0), 0]; i >= 0 && i < line.length; i += step) {
      const p = line[i];
      if ((p[1] - stop) * step >= 0) { const t = (stop - last[1]) / (p[1] - last[1]); part.push([last[0] + (p[0] - last[0]) * t, stop]); break; }
      if (step > 0 && i > 1 && p[1] < last[1]) break;
      part.push(p); last = p;
    }
    out.push(part);
  }
  return out;
}
const R = 372;                                                  // edge of the world
const spans = [];
for (const line of mainLines) {
  const [south, north] = [stretch(line, -300, 180), stretch(line, -300, 180)].map((s, i) => s[i]);
  const sx = along(line.slice(line.findIndex((p) => Math.abs(p[0]) < 12 && p[1] > -80)), -27) ?? line[0][0];
  const below = [[sx, -27], ...south.filter((p) => p[1] < -28)].reverse(), nx = along([...south, ...north].sort((a, b) => a[1] - b[1]), END);
  const above = [[nx, END], ...north.filter((p) => p[1] > END + 1)];
  spans.push(below, above);
}
for (const line of spans) {
  ribbon(line, 1.75, -1.75, RUN - 0.5, RUN - 0.08, T('girder'), T('track'));
  for (const [a, b] of [[1.75, 1.55], [-1.55, -1.75]]) ribbon(line, a, b, RUN - 2.1, RUN - 0.5, T('girder'));
  for (const [a, b] of [[1.95, 1.75], [-1.75, -1.95]]) ribbon(line, a, b, RUN - 1, RUN + 1, T('white'));
  for (const d of [-0.75, 0.75]) ribbon(line, d + 0.28, d - 0.28, RUN - 0.08, RUN, T('path'));
  ribbon(line, 0.12, -0.12, RUN - 0.08, RUN + 0.04, T('white'));
  for (const d of [-1.42, 1.42]) ribbon(line, d + 0.04, d - 0.04, RUN + 0.25, RUN + 0.4, T('steel'));
}
for (const [a, b, lo, hi] of [[spans[0], spans[2], -112, -30], [spans[1], spans[3], 50, 176]]) {
  for (let y = lo; y <= hi; y += 6) {                            // cross-beams between the two tracks, and piers
    const p = along(a, y), q = along(b, y);
    if (p === undefined || q === undefined) continue;
    const [l, r] = [Math.min(p, q), Math.max(p, q)];
    if (r - l > 3.8) box(l + 1.75, y - 0.2, RUN - 1.6, r - 1.75, y + 0.2, RUN - 0.6, T('girder'));
    if (Math.round((y - lo) / 6) % 5 === 2) {
      box(l - 1.6, y - 0.9, RUN - 3.2, r + 1.6, y + 0.9, RUN - 2.1, T('white'));
      box((l + r) / 2 - 1, y - 0.9, 0, (l + r) / 2 + 1, y + 0.9, RUN - 3.2, T('white'));
    }
  }
}

// ============ decks at concourse level ============
const DECK = HALL;
const near = osm.decks.map((d) => d.line).filter((l) => l.every(([x, y]) => Math.abs(x) < 120 && y > -145 && y < 152));
const deckRuns = near.map((line) => ({ line, half: 2.3 }));
{
  const inDeck = (x, y, not) => deckRuns.some((d) => d !== not && d.line.some((p, i) => {
    const q = d.line[i + 1];
    if (!q) return false;
    const L = Math.hypot(q[0] - p[0], q[1] - p[1]), u = ((x - p[0]) * (q[0] - p[0]) + (y - p[1]) * (q[1] - p[1])) / L, v = Math.abs((x - p[0]) * (q[1] - p[1]) - (y - p[1]) * (q[0] - p[0])) / L;
    return u > -0.1 && u < L + 0.1 && v < d.half + 0.05;
  }));
  const gaps = [[-14.5, -12, 40, 42], [13.3, 15.7, 40, 42.5], [-5.6, 5.6, 30, 50]];      // stairs, and the station itself
  for (const d of deckRuns) {
    // the cross deck meets the station's two side doors rather than running through it
    const crosses = d.line.some((p) => p[0] < -6) && d.line.some((p) => p[0] > 6) && d.line.every((p) => p[1] > 40 && p[1] < 47);
    const sorted = [...d.line].sort((a, b) => a[0] - b[0]);
    const parts = crosses ? [[...sorted.filter((p) => p[0] < -6), [-X, 43.5]], [[X, 43.5], ...sorted.filter((p) => p[0] > 6)]] : [d.line];
    for (const line of parts) {
      ribbon(line, d.half, -d.half, DECK - 0.7, DECK, T('white'), T('deck'));
      for (const [k, side] of edges(line, d.half - 0.08, -d.half + 0.08).entries()) for (let i = 0; i + 1 < side.length; i++) {
        const [a, b] = [side[i], side[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 1.8)), at = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
        const clear = Array.from({ length: n }, (_, j) => { const [x, y] = at((j + 0.5) / n); return !inDeck(x, y, d) && !gaps.some((g) => x > g[0] && x < g[1] && y > g[2] && y < g[3]); });
        for (let j = 0; j < n; j++) if (clear[j]) {
          let e = j;
          while (e + 1 < n && clear[e + 1] && e - j < 9) e++;
          const p = at(j / n), q = at((e + 1) / n);
          ribbon([p, q], 0.02, -0.02, DECK + 0.08, DECK + 1.15, T('glass'));
          beam([...p, DECK + 1.18], [...q, DECK + 1.18], 0.04, T('steel'), 6);
          for (let m = j; m <= e; m++) { const c = at(m / n); box(c[0] - 0.05, c[1] - 0.05, DECK, c[0] + 0.05, c[1] + 0.05, DECK + 1.5, T('bronze')); }
          j = e;
        }
      }
      for (const end of crosses ? [] : [line[0], line[line.length - 1]]) if (!inDeck(...end, d)) {   // where our piece of the city stops
        const o = end === line[0] ? line[1] : line[line.length - 2], L = Math.hypot(end[0] - o[0], end[1] - o[1]), v = [(end[1] - o[1]) / L * d.half, -(end[0] - o[0]) / L * d.half];
        ribbon([[end[0] - v[0], end[1] - v[1]], [end[0] + v[0], end[1] + v[1]]], 0.1, -0.1, DECK, DECK + 2.2, T('louvre'));
      }
      for (let i = 0; i + 1 < line.length; i++) {                  // legs
        const [a, b] = [line[i], line[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let u = 8; u < L - 4; u += 20) column(a[0] + (b[0] - a[0]) * u / L, a[1] + (b[1] - a[1]) * u / L, 0, DECK - 0.7, 0.55, 0.55, 10, T('white'));
      }
    }
  }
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
for (const [y0, y1] of [[-60, -31], [-18, -10], [-4, 4], [10, 18], [50, 62]]) {
  box(-1.5, y0, 0, 2.6, y1, 0.25, T('concrete'));
  box(-1.3, y0 + 0.2, 0.25, 2.4, y1 - 0.2, 0.7, T('grass'));
}
// ginkgo trees along both pavements, as in the photos
for (let y = -100; y < 60; y += 11) for (const [x, leaf] of [[-18.5, 'leafgreen'], [19.5, 'leafgold']]) {
  if (osm.buildings.some((b) => b.line.some((p) => Math.hypot(p[0] - x, p[1] - y) < 5)) || (y > 36 && y < 50) || (x < 0 && y > 0 && y < 18)) continue;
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
const LOOK = { 151481808: ['grid', 'fins', 26], 151481857: ['curtain'], 151481753: ['dark'], 151481849: ['stone'] };
for (const b of osm.buildings) {
  if (b.line.length < 3 || b.line.some(([x, y]) => Math.max(Math.abs(x), Math.abs(y)) > R - 4)) continue;
  const [look, base, split] = LOOK[b.id] ?? [b.height > 110 ? ['curtain', 'dark', 'bands', 'grid'][b.id % 4] : b.height > 60 ? 'bands' : ['brick', 'stone', 'bands'][b.id % 3]];
  if (base) outline(b.line, 0, split, T(`far_${base}`), T('roof'));
  outline(b.line, split ?? 0, b.height, T(`far_${look}`), T('roof'));
}

// ============ sound, light, edges ============
for (const [x, y, z, s] of [[-9, 0, 1, 'traffic'], [9, 30, 1, 'traffic'], [9, -30, 1, 'traffic'], [0, 0, 12.5, 'hum'], [0, 33, 8, 'hum'], [0, -6, 7.5, 'escalator'], [0, -12, 12, 'escalator'], [-0.3, 19.5, 8.5, 'birds'], [-0.3, 10, 12.5, 'birds']])
  entity({ classname: 'ambient', origin: vec([x, y, z]), sound: `sound/${s}${s === 'escalator' ? '.ogg' : '.wav'}` });
for (const [x0, y0, x1, y1] of [[-135, -150, -133, 152], [113, -150, 115, 152], [-135, -152, 115, -150], [-135, 152, 115, 154]]) box(x0, y0, 0, x1, y1, 40, 'common/clip');
for (const s of [-1, 1]) {                                        // no walking off along the track from the train or platform ends
  box(-6.1, s * 29.5, RUN, 6.1, s * 29.6, RUN + 8, 'common/clip');
  box(s * 6.1, -30, PLAT - 1, s * 6.2, 30, PLAT + 6, 'common/clip');
}
sky(R, -20, 300);
start(0.9, 4, PLAT + 0.8, 90);
console.log(text({ message: 'Shiodome',
  steps: 'tile=shio/floor,shio/floor_dark,shio/hall,shio/hall_dark,shio/dots,shio/bars,shio/lit_wheel,shio/glass;metal=shio/steps,shio/steel,shio/dark;grass=shio/grass',
  speed: 200, radius: 8, detail: vec([-34, -70, 34, 75, 0]).split(' ').slice(0, 4).join(' '), sun: '-0.22 -0.95 0.82', sun_color: '0.8 0.72 0.58', sky_color: '0.36 0.41 0.48', ambient: '0.5 0.5 0.505' }));
