// Building blocks for writing .map files in code. Every game's map.mjs starts with createMap().
// `unit` is how many game units one of your coordinates is worth: 1 to work in game units, 32 to work in metres.
// `repeat` gives the size of one texture repeat, in your coordinates, per texture name; the rest repeat every 128 game units.
export function createMap({ unit = 1, seed = 7, repeat = {} } = {}) {
  const world = [], entities = [];
  let target = world;
  const rand = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 48271) % 2147483647) / 2147483647);
  const f = (n) => +(n * unit).toFixed(3), plain = (n) => +n.toFixed(5);
  const sub = (a, b) => a.map((v, i) => v - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
  const mad = (a, s, b) => a.map((v, i) => v + s * b[i]);

  // texture placement: "shift-x shift-y rotate scale-x scale-y"
  function place(face, tex) {
    const r = repeat[tex];
    if (!r) return '0 0 0 1 1';
    const n = norm(cross(sub(face[1], face[0]), sub(face[2], face[1]))).map(Math.abs), k = r * unit / 128;
    if (n[2] >= n[0] && n[2] >= n[1]) return `0 0 0 ${plain(k)} ${plain(k)}`;
    return `0 0 0 ${plain(k * Math.max(n[0], n[1]) / Math.hypot(n[0], n[1]))} ${plain(k)}`;    // undo the squeeze on angled walls
  }
  // faces: lists of points, counter-clockwise from outside. tex: one name, or one { tex, uv } or name per face.
  const complaints = new Set();
  function brush(faces, tex) {
    // six times the volume: zero or negative means flat, or turned inside out
    let v = 0;
    for (const p of faces) for (let i = 1; i + 1 < p.length; i++) { const c = cross(p[i], p[i + 1]); v += p[0][0] * c[0] + p[0][1] * c[1] + p[0][2] * c[2]; }
    if (!(v * unit ** 3 > 0.01)) {
      const where = new Error().stack.split('\n').filter((l) => !l.includes('mapkit.mjs')).slice(1, 4).map((l) => l.trim().replace(/.*\//, '').replace(')', '')).join(' < ');
      if (!complaints.has(where)) console.error(`bad brush (volume ${v.toFixed(4)}, ${[tex].flat().map((x) => x.tex ?? x)[0]}): ${where}`);
      complaints.add(where);
      process.exitCode = 1;
      return;
    }
    target.push('{\n' + faces.map((p, i) => {
      const t = Array.isArray(tex) ? tex[i] : tex, name = t.tex ?? t;
      return [p[0], p[2], p[1]].map((v) => `( ${v.map(f).join(' ')} )`).join(' ') + ` ${name} ${t.uv ?? place(p, name)} 0 0 0`;
    }).join('\n') + '\n}');
  }
  // two matching rings, counter-clockwise from above. tex may be [bottom, top, sides]
  function prism(bottom, top, tex, capTex = tex) {
    const [under, cap, side] = Array.isArray(tex) ? tex : [tex, capTex, tex];
    const n = bottom.length, sides = bottom.map((_, i) => [bottom[i], bottom[(i + 1) % n], top[(i + 1) % n], top[i]]);
    brush([[...bottom].reverse(), top, ...sides], [under, cap, ...sides.map(() => side)]);
  }
  function box(x0, y0, z0, x1, y1, z1, tex, capTex) {
    if (x0 > x1) [x0, x1] = [x1, x0];
    if (y0 > y1) [y0, y1] = [y1, y0];
    const ring = (z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
    prism(ring(z0), ring(z1), tex, capTex);
  }
  function column(x, y, z0, z1, r0, r1, sides, tex, lean = [0, 0]) {
    const ring = (z, r, dx, dy) => Array.from({ length: sides }, (_, i) => { const a = (i + 0.5) / sides * 2 * Math.PI; return [x + dx + r * Math.cos(a), y + dy + r * Math.sin(a), z]; });
    prism(ring(z0, r0, 0, 0), ring(z1, r1, ...lean), tex);
  }
  // a straight bar between any two points
  function beam(p, q, r, tex, sides = 4) {
    const d = norm(sub(q, p)), a = norm(cross(Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], d)), b = cross(d, a);
    const ring = (o) => Array.from({ length: sides }, (_, i) => { const t = (i + 0.5) / sides * 2 * Math.PI; return mad(mad(o, r * Math.cos(t), a), r * Math.sin(t), b); });
    prism(ring(p), ring(q), tex);
  }
  const area = (ring) => ring.reduce((t, p, i) => { const q = ring[(i + 1) % ring.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  // any simple outline, as one upright triangle per ear
  function outline(points, z0, z1, tex, capTex) {
    const ring = points.filter((p, i) => { const q = points[(i + 1) % points.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; }).map((p) => [p[0], p[1]]);
    if (area(ring) < 0) ring.reverse();
    const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const emit = (t) => prism(t.map((p) => [...p, z0]), t.map((p) => [...p, z1]), tex, capTex);
    while (ring.length > 3) {
      const n = ring.length;
      let i = ring.findIndex((b, k) => {
        const a = ring[(k + n - 1) % n], c = ring[(k + 1) % n];
        return turn(a, b, c) > 1e-4 && !ring.some((p) => p !== a && p !== b && p !== c && turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0);
      });
      if (i < 0) i = ring.findIndex((b, k) => Math.abs(turn(ring[(k + n - 1) % n], b, ring[(k + 1) % n])) <= 1e-4);
      if (i < 0) return;
      const t = [ring[(i + n - 1) % n], ring[i], ring[(i + 1) % n]];
      if (turn(...t) > 1e-4) emit(t);
      ring.splice(i, 1);
    }
    if (turn(...ring) > 1e-4) emit(ring);
  }
  // the two edges of a strip that follows a line, offset to the left and right of it
  function edges(line, left, right) {
    const side = line.map((p, i) => {
      const dir = (a, b) => norm([b[0] - a[0], b[1] - a[1]]);
      const d0 = i ? dir(line[i - 1], p) : dir(p, line[1]), d1 = i < line.length - 1 ? dir(p, line[i + 1]) : d0;
      const n = norm([-(d0[1] + d1[1]), d0[0] + d1[0]]), k = Math.max(0.5, n[0] * -d0[1] + n[1] * d0[0]);
      return [n[0] / k, n[1] / k];
    });
    return [left, right].map((o) => line.map((p, i) => [p[0] + side[i][0] * o, p[1] + side[i][1] * o]));
  }
  function ribbon(line, left, right, z0, z1, tex, capTex) {
    const [a, b] = edges(line, left, right);
    for (let i = 0; i + 1 < line.length; i++) {
      let ring = [b[i], b[i + 1], a[i + 1], a[i]];
      const bend = (k) => { const [p, q, r] = [ring[k], ring[(k + 1) % 4], ring[(k + 2) % 4]]; return (q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]); };
      if ([0, 1, 2, 3].some((k) => bend(k) <= 1e-6)) {           // a bend too tight to mitre: a plain rectangle instead
        const [[c, d], [e, f]] = edges([line[i], line[i + 1]], right, left);
        ring = [c, d, f, e];
      }
      prism(ring.map((p) => [...p, z0]), ring.map((p) => [...p, z1]), tex, capTex);
    }
  }
  // a thin board showing one whole picture on its front, centred on x y z and facing `angle`
  function sign(pic, x, y, z, angle, w, h, { depth = 0.05, side = pic, both = false } = {}) {
    const a = angle * Math.PI / 180, n = [Math.round(Math.cos(a) * 1e6) / 1e6, Math.round(Math.sin(a) * 1e6) / 1e6];
    const fit = (s) => {                        // s = 1 for the front, -1 for the back
      const r = [-n[1] * s, n[0] * s], axis = Math.abs(n[0]) >= Math.abs(n[1]) ? 1 : 0, c = [x + n[0] * s * depth / 2, y + n[1] * s * depth / 2];
      const kx = r[axis] * w * unit / 128, ky = h * unit / 128;
      return { tex: pic, uv: `${plain(-(c[axis] - r[axis] * w / 2) * unit / kx)} ${plain((z + h / 2) * unit / ky)} 0 ${plain(kx)} ${plain(ky)}` };
    };
    const at = (u, v, Z) => [x + n[0] * u - n[1] * v, y + n[1] * u + n[0] * v, Z], D = depth / 2, W = w / 2;
    const ring = (Z) => [at(-D, -W, Z), at(D, -W, Z), at(D, W, Z), at(-D, W, Z)], lo = ring(z - h / 2), hi = ring(z + h / 2);
    brush([[...lo].reverse(), hi, ...lo.map((_, i) => [lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]])], [side, side, side, fit(1), side, both ? fit(-1) : side]);
  }
  // a thin picture lying on the floor; its top points towards +y, or -y when flipped
  function decal(pic, x, y, z, w, h, flip = false, thick = 0.01) {
    const s = flip ? -1 : 1, kx = s * w * unit / 128, ky = s * h * unit / 128;
    const uv = `${plain(-(x - s * w / 2) * unit / kx)} ${plain((y + s * h / 2) * unit / ky)} 0 ${plain(kx)} ${plain(ky)}`;
    box(x - w / 2, y - h / 2, z, x + w / 2, y + h / 2, z + thick, pic, { tex: pic, uv });
  }
  const G = (1 + Math.sqrt(5)) / 2;
  const ICO = [[-1, G, 0], [1, G, 0], [-1, -G, 0], [1, -G, 0], [0, -1, G], [0, 1, G], [0, -1, -G], [0, 1, -G], [G, 0, -1], [G, 0, 1], [-G, 0, -1], [-G, 0, 1]].map((v) => v.map((c) => c / Math.hypot(1, G)));
  const ICOF = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  function blob(x, y, z, rx, ry, rz, tex) {
    const a = rand(0, 6.28), c = Math.cos(a), s = Math.sin(a);
    const v = ICO.map(([X, Y, Z]) => [x + (X * c - Y * s) * rx, y + (X * s + Y * c) * ry, z + Z * rz]);
    brush(ICOF.map((t) => t.map((i) => v[i])), tex);
  }
  function tree(x, y, z, height, spread, leaf, trunk) {
    const lean = [rand(-10, 10) / unit, rand(-10, 10) / unit];
    column(x, y, z, z + height, spread * 0.13, spread * 0.07, 6, trunk, lean);
    blob(x + lean[0], y + lean[1], z + height + spread * 0.35, spread, spread, spread * 0.72, leaf);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + rand(0, 1), r = spread * rand(0.55, 0.75), k = spread * rand(0.5, 0.68);
      blob(x + lean[0] + Math.cos(a) * r, y + lean[1] + Math.sin(a) * r, z + height + spread * rand(-0.02, 0.4), k, k, k * 0.72, leaf);
    }
  }
  const entity = (props, body = []) => entities.push('{\n' + Object.entries(props).map(([k, v]) => `"${k}" "${v}"`).join('\n') + '\n' + body.join('\n') + '\n}');
  const vec = (v) => v.map(f).join(' ');
  function part(props, build) {                // an entity made of whatever brushes `build` makes
    const saved = target;
    target = [];
    build();
    entity(props, target);
    target = saved;
  }
  const door = (name, move, build) => part({ classname: 'func_door', name, move: vec(move) }, build);      // slides by `move` when the client says "open <name>"
  const trigger = (kind, lo, hi, props) => entity({ classname: `trigger_${kind}`, mins: vec(lo), maxs: vec(hi), ...props });
  const conveyor = (lo, hi, velocity) => trigger('conveyor', lo, hi, { velocity: vec(velocity) });
  const lift = (lo, hi, move) => trigger('lift', lo, hi, { move: vec(move) });
  const light = (x, y, z, radius, color) => entity({ classname: 'light', origin: vec([x, y, z]), radius: f(radius), color: color.join(' ') });
  const start = (x, y, z, angle) => entity({ classname: 'info_player_start', origin: vec([x, y, z]), angle });
  function sky(R, bottom, top, tex = 'common/sky') {    // a sealed box around everything
    const t = 64 / unit;
    for (const s of [-1, 1]) { box(s * R, -R, bottom, s * (R + t), R, top, tex); box(-R, s * R, bottom, R, s * (R + t), top, tex); }
    box(-R, -R, top, R, R, top + t, tex);
    box(-R, -R, bottom - t, R, R, bottom, tex);
  }
  const text = (props) => `{\n"classname" "worldspawn"\n${Object.entries(props).map(([k, v]) => `"${k}" "${v}"\n`).join('')}${world.join('\n')}\n}\n${entities.join('\n')}`;
  return { rand, brush, prism, box, column, beam, outline, edges, ribbon, sign, decal, blob, tree, entity, vec, part, door, conveyor, lift, light, start, sky, text };
}
