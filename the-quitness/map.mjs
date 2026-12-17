// Writes the level. Units: the player is 56 tall and sees from about 50. North is +y.
import { createMap } from '../shared/tools/mapkit.mjs';
const { rand, prism, box, column, blob, tree: anyTree, entity, door, start, sky, text } = createMap();
const tree = (...a) => anyTree(...a, 'court/trunk');

// A panel whose board is centred on (x, y, z) facing `angle`, with a metal frame and a conduit to the ground.
function panel(id, x, y, angle, { size = 56, z = 56 } = {}) {
  const h = size / 2 + 4, a = angle * Math.PI / 180, nx = Math.round(Math.cos(a)), ny = Math.round(Math.sin(a));
  const slab = (w, back, front, z0, z1, tex) => {
    const xs = nx ? [x - nx * back, x + nx * front] : [x - w, x + w], ys = ny ? [y - ny * back, y + ny * front] : [y - w, y + w];
    box(Math.min(...xs), Math.min(...ys), z0, Math.max(...xs), Math.max(...ys), z1, tex);
  };
  slab(h, 5, -0.6, z - h, z + h, 'court/metal');
  slab(4, 5, -1.5, 0, z - h, 'court/metal');
  entity({ classname: 'info_panel', panel: id, origin: `${x} ${y} ${z}`, angle, size });
}
const cable = (id, ...pts) => entity({ classname: 'info_cable', panel: id, points: pts.map(([x, y]) => `${x} ${y} 0.6`).join(' ') });

function wall(x0, y0, x1, y1, h = 112, tex = 'court/wall') {
  box(x0, y0, 0, x1, y1, h, tex);
  box(x0 - 4, y0 - 4, h, x1 + 4, y1 + 4, h + 8, 'court/cap');
}

// ---- sea and sky ----
const R = 6000, seaZ = -220;
box(-R, -R, seaZ - 16, R, R, seaZ, 'court/water');
sky(R, -500, 3000);

// ---- the island: flat tops, with cliffs that widen towards the sea ----
function land(x0, y0, x1, y1) {
  const ring = (g, z) => [[x0 - g, y0 - g, z], [x1 + g, y0 - g, z], [x1 + g, y1 + g, z], [x0 - g, y1 + g, z]];
  prism(ring(90, -260), ring(0, -16), 'court/rock');
}
land(-300, -790, 300, -20);
land(-560, -120, 560, 830);
land(-340, 800, 340, 1140);
for (const [x, y, r] of [[-900, 300, 150], [-760, 900, 90], [820, 1150, 170], [980, 760, 80], [-420, 1600, 120], [260, 1900, 200], [700, -500, 130], [-620, -700, 110]]) blob(x, y, seaZ + r * 0.1, r, r * rand(0.7, 1), r * rand(0.5, 0.9), 'court/rock');

// ---- garden ----
box(-300, -790, -16, -48, -64, 0, 'court/grass');
box(48, -790, -16, 300, -64, 0, 'court/grass');
box(-48, -790, -16, 48, -64, 0, 'court/path');
wall(-248, -728, -224, -64);
wall(224, -728, 248, -64);
wall(-224, -728, 224, -704);
tree(-150, -560, 0, 90, 70, 'court/leafpink');
tree(150, -250, 0, 84, 62, 'court/leafpink');
tree(160, -640, 0, 70, 50, 'court/leafyellow');
for (const y of [-600, -420, -240]) for (const s of [-1, 1]) box(Math.min(s * 52, s * 64), y - 40, 0, Math.max(s * 52, s * 64), y + 40, 10, 'court/cap');

panel('garden1', 96, -470, 270);
panel('garden2', -219, -300, 0);
panel('garden3', 112, -69, 270);
cable('garden1', [96, -473], [96, -486], [0, -486], [0, -300], [-214, -300]);
cable('garden2', [-214, -286], [-190, -286], [-190, -110], [112, -110], [112, -74]);
cable('garden3', [100, -74], [100, -90], [60, -90], [60, -66]);

// ---- wall between garden and courtyard, with the first door ----
box(-560, -64, -16, 560, -40, 0, 'court/tile');
wall(-504, -64, -56, -40, 128);
wall(56, -64, 504, -40, 128);
box(-56, -64, 112, 56, -40, 128, 'court/wall');
box(-60, -68, 128, 60, -36, 136, 'court/cap');
door('garden3', [0, 0, -113], () => box(-56, -58, 0, 56, -46, 112, 'court/door'));

// ---- courtyard ----
box(-560, -40, -16, -340, 830, 0, 'court/tile');
box(340, -40, -16, 560, 830, 0, 'court/tile');
box(-340, -40, -16, 340, 100, 0, 'court/path');
box(-340, 620, -16, 340, 784, 0, 'court/path');
box(-340, 100, -16, -200, 620, 0, 'court/grass');
box(200, 100, -16, 340, 620, 0, 'court/grass');
box(-200, 100, -16, 200, 620, 0, 'court/path');
box(-340, 784, -16, -300, 830, 0, 'court/grass');
box(300, 784, -16, 340, 830, 0, 'court/grass');
wall(-504, -40, -480, 784, 128, 'court/brick');
wall(480, -40, 504, 784, 128, 'court/brick');
wall(-480, 760, -56, 784, 128);
wall(56, 760, 480, 784, 128);
box(-56, 760, 112, 56, 784, 128, 'court/wall');
box(-60, 756, 128, 60, 788, 136, 'court/cap');

// pool with a tree on an island
box(-144, 240, 0, 144, 256, 12, 'court/cap');
box(-144, 464, 0, 144, 480, 12, 'court/cap');
box(-144, 256, 0, -128, 464, 12, 'court/cap');
box(128, 256, 0, 144, 464, 12, 'court/cap');
box(-128, 256, 0, 128, 464, 7, 'court/water');
column(0, 360, 0, 26, 52, 44, 8, 'court/rock');
tree(0, 360, 24, 96, 92, 'court/leaforange');
tree(-262, 170, 0, 80, 58, 'court/leafgreen');
tree(268, 560, 0, 88, 64, 'court/leafgreen');
tree(262, 190, 0, 66, 46, 'court/leafyellow');
tree(-268, 540, 0, 76, 54, 'court/leafyellow');

// pergolas throw striped shade along both sides
for (const s of [-1, 1]) {
  const at = (a, b) => [Math.min(s * a, s * b), Math.max(s * a, s * b)];
  const [p0, p1] = at(364, 378), [b0, b1] = at(362, 380), [r0, r1] = at(350, 480);
  for (let y = 60; y <= 660; y += 120) box(p0, y - 7, 0, p1, y + 7, 112, 'court/cap');
  box(b0, 40, 112, b1, 680, 122, 'court/wood');
  for (let y = 48; y <= 672; y += 24) box(r0, y - 3, 122, r1, y + 3, 128, 'court/wood');
}

['dots1', 'dots2', 'dots3'].forEach((id, i) => panel(id, -475, 160 + i * 200, 0));
['squares1', 'squares2', 'squares3'].forEach((id, i) => panel(id, 475, 160 + i * 200, 180));
panel('gate', 112, 755, 270);
cable('garden3', [112, -40], [112, 40], [-430, 40], [-430, 160], [-470, 160]);
cable('garden3', [112, 40], [430, 40], [430, 160], [470, 160]);
for (const [s, name] of [[-1, 'dots'], [1, 'squares']]) {
  for (const i of [0, 1]) cable(name + (i + 1), [s * 470, 174 + i * 200], [s * 430, 174 + i * 200], [s * 430, 360 + i * 200], [s * 470, 360 + i * 200]);
  cable(name + 3, [s * 470, 574], [s * 430, 574], [s * 430, 710], [s < 0 ? 106 : 118, 710], [s < 0 ? 106 : 118, 750]);
}
cable('gate', [100, 750], [100, 734], [62, 734], [62, 758]);
door('gate', [0, 0, -113], () => box(-56, 766, 0, 56, 778, 112, 'court/door'));

// ---- overlook ----
box(-300, 784, -16, 300, 1140, 0, 'court/grass');
box(-60, 784, 0, 60, 1000, 1, 'court/path');
box(-340, 830, -16, -300, 1140, 0, 'court/grass');
box(300, 830, -16, 340, 1140, 0, 'court/grass');
for (const [x0, y0, x1, y1] of [[-300, 784, -284, 1104], [284, 784, 300, 1104], [-300, 1088, 300, 1104]]) {
  box(x0, y0, 0, x1, y1, 30, 'court/wall');
  box(x0 - 3, y0, 30, x1 + 3, y1 + 3, 36, 'court/cap');
  box(x0, y0, 36, x1, y1, 256, 'common/clip');
}
box(-44, 1010, 0, -34, 1034, 16, 'court/cap');
box(34, 1010, 0, 44, 1034, 16, 'court/cap');
box(-52, 1006, 16, 52, 1038, 22, 'court/wood');
tree(-190, 960, 0, 100, 78, 'court/leafpink');
tree(206, 1010, 0, 78, 56, 'court/leaforange');

start(0, -640, 25, 90);
console.log(text({ message: 'The Quitness', steps: 'grass=court/grass;gravel=court/path;wood=court/wood' }));
