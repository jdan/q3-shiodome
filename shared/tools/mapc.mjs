// Compiles a Quake 3 .map (brushes only, standard format) to a .bsp with baked sun and sky light.
//   node shared/tools/mapc.mjs in.map out.bsp
// Light settings are worldspawn keys (see `setting` below); "light" entities are lamps with origin, radius and color.
// There is no visibility pass: every level is drawn whole, which is fine for small maps.
import { readFileSync, writeFileSync } from 'fs';
import { availableParallelism } from 'os';
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';

const PAGE = 128, CHUNK = 960, WORLD = 32768, EPS = 0.02;
const SKY_RAYS = 24, SUN_RAYS = 16;

// How each material behaves. Anything not listed is ordinary solid, lit, shadow-casting geometry.
const SURF_SKY = 0x4, SURF_NODRAW = 0x80, SURF_NOLIGHTMAP = 0x400;
function material(name) {
  if (name.endsWith('/clip')) return { contents: 0x10000, flags: SURF_NODRAW, draw: false, shadow: false };
  if (name.endsWith('/none')) return { contents: 1, flags: SURF_NODRAW, draw: false, shadow: true };       // solid, for faces nobody sees
  if (name.endsWith('/sky')) return { contents: 1, flags: SURF_SKY | SURF_NOLIGHTMAP, draw: true, shadow: false, lit: false };
  if (name.endsWith('/water')) return { contents: 0, flags: SURF_NOLIGHTMAP, draw: true, shadow: false, lit: false };
  if (name.includes('/glass')) return { contents: 1, flags: SURF_NOLIGHTMAP, draw: true, shadow: false, lit: false };         // see-through
  if (name.includes('/glow')) return { contents: 1, flags: SURF_NOLIGHTMAP, draw: true, shadow: true, lit: false, opaque: true };  // signs, lamps
  if (name.includes('/soft')) return { contents: 0, flags: 0, draw: true, shadow: true, lit: true };                          // walk through it
  if (name.includes('/far')) return { contents: 1, flags: 0, draw: true, shadow: true, lit: true, opaque: true, coarse: true };  // scenery: cheap light
  if (name.includes('/leaf')) return { contents: 0, flags: 0, draw: true, shadow: true, lit: true };
  return { contents: 1, flags: 0, draw: true, shadow: true, lit: true, opaque: true };
}

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function mad(a, s, b) { return [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]]; }
function norm(a) { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; }
function bounds(pts) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of pts) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); }
  return [lo, hi];
}
let seed = 1;
const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

// ---------- parsing ----------

function parseMap(text) {
  const tok = text.replace(/\/\/.*$/gm, '').match(/"[^"]*"|[(){}]|[^\s(){}"]+/g);
  let i = 0;
  const fail = (why) => { throw new Error(`map: ${why} near token ${i} (${tok.slice(Math.max(0, i - 4), i + 4).join(' ')})`); };
  const entities = [];
  while (i < tok.length) {
    if (tok[i++] !== '{') fail('expected {');
    const ent = { props: {}, brushes: [] };
    while (tok[i] !== '}') {
      if (tok[i] === '{') {
        i++;
        const sides = [];
        while (tok[i] !== '}') {
          const p = [];
          for (let k = 0; k < 3; k++) {
            if (tok[i++] !== '(') fail('only plain brushes are supported (no patches), expected (');
            p.push([+tok[i], +tok[i + 1], +tok[i + 2]]);
            i += 3;
            if (tok[i++] !== ')') fail('expected )');
          }
          const tex = tok[i++], nums = [];
          while (tok[i] !== '(' && tok[i] !== '}') nums.push(+tok[i++]);
          const normal = norm(cross(sub(p[2], p[0]), sub(p[1], p[0])));
          if (normal.some(Number.isNaN)) fail('degenerate plane');
          sides.push({ normal, dist: dot(normal, p[0]), tex: 'textures/' + tex, uv: nums, given: p });
        }
        i++;
        ent.brushes.push(buildBrush(sides));
      } else {
        const key = tok[i++].slice(1, -1);
        ent.props[key] = tok[i++].slice(1, -1);
      }
    }
    i++;
    entities.push(ent);
  }
  return entities;
}

// ---------- polygons ----------

function basePolygon(n, d) {           // counter-clockwise seen from outside
  const up = Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const r = norm(cross(up, n)), u = cross(n, r), o = [n[0] * d, n[1] * d, n[2] * d], S = WORLD * 2;
  return [[-S, -S], [S, -S], [S, S], [-S, S]].map(([a, b]) => mad(mad(o, a, r), b, u));
}

function clip(poly, n, d) {            // keep the part behind the plane
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = dot(a, n) - d, db = dot(b, n) - d;
    if (da <= EPS) out.push(a);
    if ((da < -EPS && db > EPS) || (da > EPS && db < -EPS)) out.push(mad(a, da / (da - db), sub(b, a)));
  }
  return out;
}

function buildBrush(sides) {
  for (const s of sides) {
    s.poly = basePolygon(s.normal, s.dist);
    for (const o of sides) if (o !== s && s.poly.length) s.poly = clip(s.poly, o.normal, o.dist);
    if (s.poly.length < 3) s.poly = [];
  }
  const pts = sides.flatMap((s) => s.poly);
  if (pts.length < 4) throw new Error(`map: a brush has no volume (${sides[0].tex}, a side facing ${sides[2]?.normal.map((v) => v.toFixed(2))} at ${sides[2]?.dist.toFixed(1)}, size ${bounds(sides.flatMap((s) => s.given)).map((p) => p.map(Math.round)).join(' to ')})`);
  const [lo, hi] = bounds(pts);
  return { sides, lo, hi, mat: material(sides[0].tex), tex: sides[0].tex };
}

const inside = (b, p, e) => b.sides.every((s) => dot(p, s.normal) < s.dist - e);

// ---------- compile ----------

const [input, output] = isMainThread ? process.argv.slice(2) : workerData.files;
const t0 = Date.now();
const entities = parseMap(readFileSync(input, 'utf8'));
const world = entities[0].brushes;
const setting = (key, fallback) => (entities[0].props[key] ?? fallback).split(' ').map(Number);
const SUN = norm(setting('sun', '-0.5 -0.42 0.72')), SUN_COLOR = setting('sun_color', '0.92 0.82 0.64');
const SKY_COLOR = setting('sky_color', '0.36 0.43 0.56'), AMBIENT = setting('ambient', '0.12 0.11 0.1'), [LUXEL] = setting('luxel', '8');
const DETAIL = setting('detail', '-99999 -99999 99999 99999');      // boxes of min x, min y, max x, max y: beyond them, light is eight times coarser
const lamps = entities.filter((e) => e.props.classname === 'light').map(({ props: p }) => ({ o: p.origin.split(' ').map(Number), r: +p.radius, c: p.color.split(' ').map(Number) }));
// A brush entity with an "origin" is a loose part, drawn by the client wherever it likes: lit where it stands in the map,
// but without the sun, then measured from that origin. It has no collision. "copies" makes more of it (the engine draws each
// model once per view); its "models" key lists them all.
const loose = entities.slice(1).filter((e) => e.brushes.length && e.props.origin);
const solidish = [...world, ...loose.flatMap((e) => e.brushes)];
const opaque = solidish.filter((b) => b.mat.opaque);
const casters = solidish.filter((b) => b.mat.shadow);

const planes = [], shaders = [], brushes = [], brushSides = [], verts = [], indexes = [], surfaces = [], models = [];
const planeMap = new Map(), shaderMap = new Map();
function planeNum(n, d) {
  const key = [...n, d].map((v) => v.toFixed(5)).join();
  if (!planeMap.has(key)) { planeMap.set(key, planes.length); planes.push([...n, d]); }
  return planeMap.get(key);
}
// "steps" says what floors sound like: "tile=shio/hall,shio/floor;metal=shio/steel". Concrete unless listed.
// The number goes in unused high bits of the surface flags, where the client reads it (same order in cg_main.c).
const STEPS = ['concrete', 'tile', 'metal', 'wood', 'grass', 'gravel'], stepOf = new Map();
for (const part of (entities[0].props.steps ?? '').split(';').filter(Boolean)) {
  const [kind, names] = part.split('=');
  if (!STEPS.includes(kind)) throw new Error(`map: unknown kind of step "${kind}"`);
  for (const n of names.split(',')) stepOf.set('textures/' + n, STEPS.indexOf(kind));
}
function shaderNum(name) {
  if (!shaderMap.has(name)) { const m = material(name); shaderMap.set(name, shaders.length); shaders.push({ name, ...m, flags: m.flags | (stepOf.get(name) ?? 0) << 24 }); }
  return shaderMap.get(name);
}

function splitChunks(poly) {
  let out = [poly];
  const [lo, hi] = bounds(poly);
  for (let a = 0; a < 3; a++) {
    for (let c = Math.ceil((lo[a] + 1) / CHUNK) * CHUNK; c < hi[a] - 1; c += CHUNK) {
      const n = [0, 0, 0], m = [0, 0, 0];
      n[a] = 1; m[a] = -1;
      out = out.flatMap((p) => [clip(p, n, c), clip(p, m, -c)]).filter((p) => p.length > 2);
    }
  }
  return out;
}

function texCoord(side, p) {
  const [sx = 0, sy = 0, rot = 0, kx = 1, ky = 1] = side.uv, n = side.normal.map(Math.abs);
  let u, v;
  if (n[2] >= n[0] && n[2] >= n[1]) [u, v] = [p[0], -p[1]];
  else if (n[0] >= n[1]) [u, v] = [p[1], -p[2]];
  else [u, v] = [p[0], -p[2]];
  const c = Math.cos(rot * Math.PI / 180), s = Math.sin(rot * Math.PI / 180);
  return [((u * c - v * s) / (kx || 1) + sx) / 128, ((u * s + v * c) / (ky || 1) + sy) / 128];
}

function addModel(list, isWorld, isLoose = false) {
  const model = { firstSurface: surfaces.length, firstBrush: brushes.length };
  const [lo, hi] = bounds(list.flatMap((b) => [b.lo, b.hi]));
  for (const b of list) {
    if (b.mat.contents && !isLoose) {
      const firstSide = brushSides.length, sn = shaderNum(b.tex);
      // the engine takes a brush's bounds from its first six sides
      for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
        const n = [0, 0, 0]; n[a] = s;
        const own = b.sides.find((f) => f.normal[a] * s > 0.99999);        // so the floor you walk on is the top's material
        brushSides.push([planeNum(n, s < 0 ? -b.lo[a] : b.hi[a]), own ? shaderNum(own.tex) : sn]);
      }
      for (const s of b.sides) if (Math.max(...s.normal.map(Math.abs)) < 0.99999) brushSides.push([planeNum(s.normal, s.dist), shaderNum(s.tex)]);
      b.index = brushes.length;
      brushes.push([firstSide, brushSides.length - firstSide, sn]);
    }
    for (const side of b.sides) {
      const mat = material(side.tex);
      if (!mat.draw || !side.poly.length) continue;
      const center = side.poly.reduce((a, p) => mad(a, 1 / side.poly.length, p), [0, 0, 0]);
      if (mat.opaque && (isWorld || isLoose)) {
        const probes = [center, ...side.poly.map((p) => mad(p, 0.01, sub(center, p)))].map((p) => mad(p, 0.5, side.normal));
        if (opaque.some((o) => o !== b && probes.every((p) => inside(o, p, 0)))) continue;
      }
      for (const poly of mat.lit === false || mat.coarse ? [side.poly] : splitChunks(side.poly)) {
        const firstVert = verts.length, firstIndex = indexes.length;
        for (const p of poly) verts.push({ p, st: texCoord(side, p), lm: [0, 0], n: side.normal });
        for (let i = 1; i < poly.length - 1; i++) indexes.push(0, i + 1, i);
        const [slo, shi] = bounds(poly);
        surfaces.push({ shader: shaderNum(side.tex), firstVert, numVerts: poly.length, firstIndex, numIndexes: indexes.length - firstIndex, normal: side.normal, poly, lit: mat.lit !== false, shade: isLoose, coarse: mat.coarse, lo: slo, hi: shi });
      }
    }
  }
  Object.assign(model, { lo, hi, numSurfaces: surfaces.length - model.firstSurface, numBrushes: brushes.length - model.firstBrush });
  models.push(model);
}

addModel(world, true);
const nWorldSurfaces = surfaces.length;
for (const e of entities.slice(1)) if (e.brushes.length) { e.props.model = '*' + models.length; addModel(e.brushes, false, loose.includes(e)); }

// ---------- tree ----------

const nodes = [], leafs = [{ cluster: -1, area: -1, lo: [0, 0, 0], hi: [0, 0, 0], s: [0, 0], b: [0, 0] }], leafSurfaces = [], leafBrushes = [];
const touches = (o, lo, hi) => [0, 1, 2].every((a) => o.lo[a] <= hi[a] + 1 && o.hi[a] >= lo[a] - 1);
function buildTree(lo, hi, bs, ss, depth) {
  const size = [0, 1, 2].map((a) => hi[a] - lo[a]), axis = size.indexOf(Math.max(...size));
  if (depth > 22 || size[axis] <= 128 || bs.length + ss.length <= 10) {
    leafs.push({ cluster: 0, area: 0, lo, hi, s: [leafSurfaces.length, ss.length], b: [leafBrushes.length, bs.length] });
    leafSurfaces.push(...ss.map((s) => s.i));
    leafBrushes.push(...bs.map((b) => b.index));
    return -leafs.length;
  }
  const mid = Math.round((lo[axis] + hi[axis]) / 2), n = [0, 0, 0], node = nodes.length;
  n[axis] = 1;
  nodes.push({ plane: planeNum(n, mid), lo, hi });
  const fl = [...lo], bh = [...hi];
  fl[axis] = mid; bh[axis] = mid;
  const front = buildTree(fl, hi, bs.filter((o) => touches(o, fl, hi)), ss.filter((o) => touches(o, fl, hi)), depth + 1);
  const back = buildTree(lo, bh, bs.filter((o) => touches(o, lo, bh)), ss.filter((o) => touches(o, lo, bh)), depth + 1);
  nodes[node].children = [front, back];
  return node;
}
buildTree([-WORLD / 2, -WORLD / 2, -WORLD / 2], [WORLD / 2, WORLD / 2, WORLD / 2], world.filter((b) => b.mat.contents),
  surfaces.slice(0, nWorldSurfaces).map((s, i) => Object.assign(s, { i })), 0);

// ---------- light ----------

// shadow casters in a tree of boxes, so a ray only looks at what it passes
function rayTree(list) {
  const node = { lo: [0, 1, 2].map((a) => Math.min(...list.map((b) => b.lo[a]))), hi: [0, 1, 2].map((a) => Math.max(...list.map((b) => b.hi[a]))) };
  if (list.length <= 3) return Object.assign(node, { list });
  const mid = (b, a) => b.lo[a] + b.hi[a], spread = [0, 1, 2].map((a) => Math.max(...list.map((b) => mid(b, a))) - Math.min(...list.map((b) => mid(b, a))));
  const axis = spread.indexOf(Math.max(...spread)), s = [...list].sort((a, b) => mid(a, axis) - mid(b, axis)), half = s.length >> 1;
  return Object.assign(node, { a: rayTree(s.slice(0, half)), b: rayTree(s.slice(half)) });
}
const tree = rayTree(casters.map((b) => ({ lo: b.lo, hi: b.hi, p: Float64Array.from(b.sides.flatMap((s) => [...s.normal, s.dist])) })));
const stack = [];
function blocked(o, d, far = 1e9) {
  const ix = 1 / d[0], iy = 1 / d[1], iz = 1 / d[2];
  let top = 0;
  stack[top++] = tree;
  const misses = (b) => {
    let a = (b.lo[0] - o[0]) * ix, c = (b.hi[0] - o[0]) * ix, t0 = Math.min(a, c), t1 = Math.max(a, c);
    a = (b.lo[1] - o[1]) * iy; c = (b.hi[1] - o[1]) * iy; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
    a = (b.lo[2] - o[2]) * iz; c = (b.hi[2] - o[2]) * iz; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
    return t1 < 0.01 || t0 > t1 || t0 > far;
  };
  while (top) {
    const node = stack[--top];
    if (misses(node)) continue;
    if (!node.list) { stack[top++] = node.a; stack[top++] = node.b; continue; }
    for (const b of node.list) {
      if (misses(b)) continue;
      const p = b.p;
      let en = 0, ex = far;
      for (let i = 0; i < p.length; i += 4) {
        const den = p[i] * d[0] + p[i + 1] * d[1] + p[i + 2] * d[2], num = p[i + 3] - (p[i] * o[0] + p[i + 1] * o[1] + p[i + 2] * o[2]);
        if (den < -1e-9) en = Math.max(en, num / den);
        else if (den > 1e-9) ex = Math.min(ex, num / den);
        else if (num < 0) { ex = -1; break; }
      }
      if (ex > en + 0.01) return true;
    }
  }
  return false;
}

const outside = (s) => {
  for (let i = 0; i < DETAIL.length; i += 4) if (s.hi[0] >= DETAIL[i] && s.hi[1] >= DETAIL[i + 1] && s.lo[0] <= DETAIL[i + 2] && s.lo[1] <= DETAIL[i + 3]) return false;
  return true;
};
const pages = [];
function allocate(w, h) {
  for (let i = 0; ; i++) {
    if (!pages[i]) pages[i] = { data: Buffer.alloc(PAGE * PAGE * 3), shelves: [], y: 0 };
    const pg = pages[i];
    for (const s of pg.shelves) if (h <= s.h && s.x + w <= PAGE) { const x = s.x; s.x += w; return [i, x, s.y]; }
    if (pg.y + h <= PAGE) { pg.shelves.push({ x: w, y: pg.y, h }); pg.y += h; return [i, 0, pg.y - h]; }
  }
}

const lit = surfaces.filter((s) => s.lit);
for (const s of lit) {
  const n = s.normal, u = norm(cross(Math.abs(n[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], n)), v = cross(n, u);
  const us = s.poly.map((p) => dot(p, u)), vs = s.poly.map((p) => dot(p, v)), u0 = Math.min(...us), v0 = Math.min(...vs);
  const extent = Math.max(Math.max(...us) - u0, Math.max(...vs) - v0);
  const step = Math.max(s.coarse ? LUXEL * 16 : outside(s) ? LUXEL * 8 : LUXEL, extent / (PAGE - 2));
  Object.assign(s, { u, v, u0, v0, step, w: Math.ceil((Math.max(...us) - u0) / step) + 1, h: Math.ceil((Math.max(...vs) - v0) / step) + 1, us, vs });
}
function bake(s) {
  const { u, v, u0, v0, w, h, normal: n, step } = s;
  const origin = mad(mad([n[0] * dot(s.poly[0], n), n[1] * dot(s.poly[0], n), n[2] * dot(s.poly[0], n)], u0, u), v0, v);
  const color = new Float32Array(w * h * 3), ok = new Uint8Array(w * h);
  const grow = { lo: s.lo.map((x) => x - 2), hi: s.hi.map((x) => x + 2) };
  const local = opaque.filter((b) => touches(b, grow.lo, grow.hi));
  const near = lamps.filter((l) => [0, 1, 2].every((a) => l.o[a] + l.r > s.lo[a] && l.o[a] - l.r < s.hi[a]) && dot(l.o, n) > dot(s.poly[0], n));
  seed = 1 + Math.abs(Math.round(dot(origin, [7, 131, 1777]))) % 2000000000;      // same noise whichever thread does it
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = mad(mad(mad(origin, x * step, u), y * step, v), 0.5, n), i = y * w + x;
    if (local.some((b) => inside(b, p, 0.05))) continue;
    ok[i] = 1;
    let sun = 0, sky = 0;
    const facing = dot(n, SUN);
    if (facing > 0 && !s.shade) for (let k = 0; k < SUN_RAYS; k++) {
      // a 4x4 grid over a little more than the luxel, so shadow edges come out smooth
      const o = mad(mad(p, ((k & 3) + rand() - 2) / 4 * 1.6 * step, u), ((k >> 2) + rand() - 2) / 4 * 1.6 * step, v);
      if (local.some((b) => inside(b, o, 0.05)) || !blocked(o, norm([SUN[0] + (rand() - 0.5) * 0.02, SUN[1] + (rand() - 0.5) * 0.02, SUN[2]]))) sun += facing / SUN_RAYS;
    }
    for (let k = 0; k < SKY_RAYS; k++) {
      const r = Math.sqrt((k + rand()) / SKY_RAYS), a = k * 2.39996 + rand() * 0.6, z = Math.sqrt(Math.max(0, 1 - r * r));
      const d = mad(mad([n[0] * z, n[1] * z, n[2] * z], r * Math.cos(a), u), r * Math.sin(a), v);
      if (d[2] > -0.15 && !blocked(p, d)) sky += 1 / SKY_RAYS;
    }
    for (let c = 0; c < 3; c++) color[i * 3 + c] = SUN_COLOR[c] * sun + SKY_COLOR[c] * sky + AMBIENT[c];
    for (const l of near) {
      const to = sub(l.o, p), dist = Math.hypot(...to), dir = norm(to), k = dot(dir, n) * (1 - dist / l.r) ** 2;
      if (dist < l.r && k > 0.002 && !blocked(p, dir, dist - 1)) for (let c = 0; c < 3; c++) color[i * 3 + c] += l.c[c] * k;
    }
  }
  // luxels buried in a neighbouring brush borrow from the nearest lit ones, so seams don't go black
  for (let pass = 0; pass < w + h && ok.includes(0) && ok.includes(1); pass++) {
    const was = ok.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (was[i]) continue;
      let k = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy, j = Y * w + X;
        if (X < 0 || Y < 0 || X >= w || Y >= h || !was[j]) continue;
        for (let c = 0; c < 3; c++) color[i * 3 + c] += color[j * 3 + c];
        k++;
      }
      if (k) { for (let c = 0; c < 3; c++) color[i * 3 + c] /= k; ok[i] = 1; }
    }
  }
  // a light blur hides what noise is left
  const soft = new Float32Array(color.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let k = 0;
    for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) {
      const X = x + dx, Y = y + dy, f = (2 - Math.abs(dx)) * (2 - Math.abs(dy));
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      k += f;
      for (let c = 0; c < 3; c++) soft[(y * w + x) * 3 + c] += f * color[(Y * w + X) * 3 + c];
    }
    for (let c = 0; c < 3; c++) soft[(y * w + x) * 3 + c] /= k;
  }
  const out = Buffer.alloc(w * h * 3);
  soft.forEach((v, i) => { out[i] = Math.min(255, Math.round(v * 255)); });
  return out;
}

if (!isMainThread) {
  parentPort.on('message', (i) => parentPort.postMessage([i, bake(surfaces[i])]));
  await new Promise(() => {});              // the main thread ends us
}
const todo = surfaces.map((s, i) => i).filter((i) => surfaces[i].lit).sort((a, b) => surfaces[b].w * surfaces[b].h - surfaces[a].w * surfaces[a].h);
const baked = [];
let luxels = 0, given = 0, done = 0;
await new Promise((finish, fail) => {
  const workers = Array.from({ length: Math.min(availableParallelism(), todo.length) }, () => {
    const w = new Worker(new URL(import.meta.url), { workerData: { files: [input, output] } });
    const next = () => { if (given < todo.length) w.postMessage(todo[given++]); };
    w.on('error', fail);
    w.on('message', ([i, data]) => {
      baked[i] = data;
      if (++done === todo.length) { workers.forEach((x) => x.terminate()); finish(); } else next();
    });
    next(); next();
    return w;
  });
});

for (const s of [...lit].sort((a, b) => b.h - a.h || b.w - a.w)) {
  const { u, v, u0, v0, w, h, normal: n, step } = s, data = baked[surfaces.indexOf(s)];
  const origin = mad(mad([n[0] * dot(s.poly[0], n), n[1] * dot(s.poly[0], n), n[2] * dot(s.poly[0], n)], u0, u), v0, v);
  luxels += w * h;
  const [page, X, Y] = allocate(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++)
    pages[page].data[((Y + y) * PAGE + X + x) * 3 + c] = data[(y * w + x) * 3 + c];
  Object.assign(s, { page, X, Y, origin });
  s.poly.forEach((_, i) => { verts[s.firstVert + i].lm = [(X + (s.us[i] - u0) / step + 0.5) / PAGE, (Y + (s.vs[i] - v0) / step + 0.5) / PAGE]; });
}

// ---------- loose parts ----------

for (const e of loose) {
  const m = models[+e.props.model.slice(1)], o = e.props.origin.split(' ').map(Number), mine = surfaces.slice(m.firstSurface, m.firstSurface + m.numSurfaces);
  for (const s of mine) for (let i = 0; i < s.numVerts; i++) { const v = verts[s.firstVert + i]; v.p = sub(v.p, o); }
  m.lo = sub(m.lo, o); m.hi = sub(m.hi, o);
  const numbers = [e.props.model.slice(1)];
  for (let i = 1; i < +(e.props.copies ?? 1); i++) {
    numbers.push(models.length);
    models.push({ ...m, firstSurface: surfaces.length });
    surfaces.push(...mine);
  }
  e.props.models = numbers.join(' ');
}
if (models.length > 256) throw new Error(`map: ${models.length} models, and the engine stops at 256`);

// ---------- writing ----------

const ints = (rows) => Buffer.from(Int32Array.from(rows.flat(9)).buffer);
const name64 = (s) => { const b = Buffer.alloc(64); b.write(s); return b; };
const mixed = (fmt, vals) => { const b = Buffer.alloc(fmt.length * 4); [...fmt].forEach((c, i) => (c === 'f' ? b.writeFloatLE(vals[i], i * 4) : b.writeInt32LE(vals[i], i * 4))); return b; };
const floor = (v) => v.map(Math.floor), ceil = (v) => v.map(Math.ceil);

const entityText = entities.map((e) => `{\n${Object.entries(e.props).map(([k, v]) => `"${k}" "${v}"\n`).join('')}}\n`).join('') + '\0';
const lumps = [
  Buffer.from(entityText),
  Buffer.concat(shaders.map((s) => Buffer.concat([name64(s.name), ints([s.flags, s.contents])]))),
  Buffer.from(Float32Array.from(planes.flat()).buffer),
  ints(nodes.map((n) => [n.plane, n.children, floor(n.lo), ceil(n.hi)])),
  ints(leafs.map((l) => [l.cluster, l.area, floor(l.lo), ceil(l.hi), l.s, l.b])),
  ints(leafSurfaces),
  ints(leafBrushes),
  Buffer.concat(models.map((m) => mixed('ffffffiiii', [...m.lo, ...m.hi, m.firstSurface, m.numSurfaces, m.firstBrush, m.numBrushes]))),
  ints(brushes),
  ints(brushSides),
  Buffer.concat(verts.map((v) => mixed('ffffffffffi', [...v.p, ...v.st, ...v.lm, ...v.n, -1]))),
  ints(indexes),
  Buffer.alloc(0),
  Buffer.concat(surfaces.map((s) => mixed('iiiiiiiiiiiiffffffffffffii', [s.shader, -1, 1, s.firstVert, s.numVerts, s.firstIndex, s.numIndexes,
    s.lit ? s.page : -3, s.X ?? 0, s.Y ?? 0, s.w ?? 0, s.h ?? 0, ...(s.origin ?? [0, 0, 0]), ...(s.u ?? [0, 0, 0]), ...(s.v ?? [0, 0, 0]), ...s.normal, 0, 0]))),
  Buffer.concat(pages.map((p) => p.data)),
  Buffer.alloc(0),
  Buffer.alloc(0),
];
const header = Buffer.alloc(8 + 17 * 8);
header.write('IBSP');
header.writeInt32LE(46, 4);
let offset = header.length;
const chunks = [header];
lumps.forEach((l, i) => {
  header.writeInt32LE(offset, 8 + i * 8);
  header.writeInt32LE(l.length, 12 + i * 8);
  const padded = Buffer.concat([l, Buffer.alloc(-l.length & 3)]);
  chunks.push(padded);
  offset += padded.length;
});
writeFileSync(output, Buffer.concat(chunks));
console.log(`${output}: ${world.length} brushes, ${surfaces.length} faces, ${models.length - 1} moving parts, ${luxels} luxels on ${pages.length} pages, ${((Date.now() - t0) / 1000).toFixed(1)}s`);
