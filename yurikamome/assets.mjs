// Textures, sky and sounds. Colours were picked by eye from photos of the station; nothing is copied from them.
import { createAssets, hash, fbm, noise, mix, clamp, sin, bell } from '../shared/tools/assetkit.mjs';
const { tga, texture, flat, shader, pictures, sky, wav, loop, recording, footsteps, basics, write } = createAssets(process.argv[2], 'shio');
const here = new URL('.', import.meta.url).pathname;

// squares with grout lines; n squares across the texture
const tiles = (name, rgb, n, { line = 2, dark = 0.72, vary = 0.07, size = 256, grain = 0.1 } = {}) => texture(name, size, (x, y) => {
  const s = size / n, g = x % s < line || y % s < line, k = (g ? dark : 1 - vary / 2 + vary * hash(Math.floor(x / s), Math.floor(y / s), 3)) * (1 + (hash(x, y, 8) - 0.5) * grain);
  return rgb.map((c) => c * k);
});
tiles('floor', [150, 150, 148], 4);                                  // platform, 60 cm
tiles('floor_dark', [92, 91, 96], 4);
tiles('hall', [172, 156, 138], 8, { dark: 0.78 });                    // concourse
tiles('hall_dark', [138, 112, 98], 8, { dark: 0.78 });
tiles('paving', [184, 176, 164], 4, { line: 1, dark: 0.85 });
tiles('deck', [160, 156, 150], 6, { line: 1, dark: 0.85 });
tiles('wall', [232, 231, 226], 1, { line: 3, dark: 0.5, vary: 0, grain: 0.02 });
tiles('shell', [158, 152, 150], 2, { line: 2, dark: 0.55, vary: 0.05, grain: 0.05 });
tiles('shell_yellow', [226, 204, 112], 2, { line: 2, dark: 0.6, vary: 0.04, grain: 0.05 });
const slats = (name, rgb, n) => texture(name, 128, (x) => { const u = (x * n / 128) % 1, k = u < 0.1 ? 0.35 : 0.96 + 0.06 * u; return rgb.map((c) => c * k); });
slats('slats', [176, 176, 180], 8);
slats('slats_hall', [206, 203, 196], 8);
const louvre = (name, rgb, n) => texture(name, 128, (x, y) => { const u = (y * n / 128) % 1, k = 0.72 + 0.34 * u; return rgb.map((c) => c * k); });
louvre('louvre', [178, 176, 174], 8);
const bumps = (name, dots) => texture(name, 128, (x, y) => {
  const u = (x % 32) - 16, v = (y % 32) - 16, on = dots ? Math.hypot(u, v) < 9 : Math.abs(u) < 8 && y % 128 > 8 && y % 128 < 120;
  return [222, 182, 74].map((c) => c * (on ? 1.06 : 0.9));
});
bumps('dots', true);
bumps('bars', false);
texture('bars_x', 128, (x, y) => [222, 182, 74].map((c) => c * (Math.abs((y % 32) - 16) < 8 && x % 128 > 8 && x % 128 < 120 ? 1.06 : 0.9)));
tiles('hall_white', [206, 206, 204], 6, { line: 1, dark: 0.75, vary: 0.04 });
flat('column', [186, 176, 168], 0.06, 8);
flat('concrete', [176, 174, 168], 0.18, 8);
flat('white', [222, 224, 224], 0.05, 4);
flat('black', [34, 35, 38], 0.1, 8);
flat('steel', [176, 180, 184], 0.08, 4);
flat('soft_steel', [176, 180, 184], 0.08, 4);
flat('dark', [84, 86, 92], 0.08, 4);
flat('bronze', [86, 82, 74], 0.08, 4);
flat('navy', [39, 48, 95], 0.03, 4);
flat('pink', [214, 170, 198], 0.04, 4);
flat('teal', [128, 190, 186], 0.04, 4);
flat('ring', [166, 168, 170], 0.05, 4, (x, y) => (y % 32 < 8 ? 0.6 : 1));
flat('gate_blue', [34, 86, 190], 0.04, 4);
flat('gate_pink', [206, 44, 104], 0.04, 4);
flat('counter', [40, 40, 42], 0.2, 16);
flat('door', [214, 206, 160], 0.04, 4);
flat('girder', [158, 200, 216], 0.06, 4, (x) => (x % 64 < 3 ? 0.85 : 1));
flat('roof', [168, 170, 172], 0.08, 4, (x, y) => (y % 32 < 3 ? 0.75 : 1));
flat('track', [150, 144, 136], 0.25, 8);
flat('path', [168, 134, 104], 0.12, 8);
flat('asphalt', [92, 93, 96], 0.2, 16);
flat('line', [228, 228, 222], 0.15, 16);
flat('grass', [104, 140, 66], 0.4, 16);
flat('timber', [104, 82, 70], 0.14, 8, (x) => (x % 32 < 2 ? 0.5 : 0.9 + 0.12 * hash(Math.floor(x / 32), 3, 5)));
flat('copper', [112, 74, 62], 0.35, 8);
flat('copper_roof', [104, 108, 108], 0.35, 16);
flat('fir', [52, 84, 56], 0.5, 16);
flat('trunk', [120, 98, 82], 0.3, 8);
flat('leafgreen', [116, 152, 62], 0.35, 8);
flat('leafgold', [206, 176, 62], 0.3, 8);
flat('train', [206, 210, 214], 0.03, 4);
flat('train_blue', [18, 84, 172], 0.03, 4);
flat('train_floor', [116, 118, 122], 0.1, 16);
flat('seat', [42, 92, 158], 0.14, 16);
flat('car', [196, 198, 202], 0.02, 4);
flat('taxi', [228, 178, 34], 0.02, 4);

// towers: one texture is a few windows; wide = windows across, tall = floors
const facade = (name, wide, tall, paint) => texture(`far_${name}`, 256, (x, y) => {
  const u = x * wide / 256, v = y * tall / 256, shade = hash(Math.floor(u), Math.floor(v), name.length);
  return paint(u % 1, v % 1, 0.86 + 0.28 * shade, fbm(x / 256, y / 256, 4, 3));
});
const glass = (rgb, k, n) => rgb.map((c) => c * k * (0.85 + 0.3 * n));
facade('grid', 6, 4, (u, v, k, n) => (u > 0.2 && v > 0.22 && v < 0.82 ? glass([112, 148, 178], k, n) : [196, 198, 198]));                      // Sumitomo, above
facade('fins', 8, 2, (u, v, k, n) => (u < 0.1 ? [196, 222, 214] : v < 0.03 ? [80, 104, 100] : glass([70, 128, 118], k, n)));                 // Sumitomo, glass hall
facade('curtain', 6, 4, (u, v, k, n) => (u < 0.05 || v < 0.06 ? [120, 134, 142] : v < 0.3 ? [84, 100, 112] : glass([98, 130, 152], k, n)));   // Media Tower
facade('dark', 6, 4, (u, v, k, n) => (u < 0.08 || v < 0.1 ? [70, 76, 84] : glass([58, 74, 88], k, n)));                                      // Tokyo Shiodome Building
facade('bands', 6, 4, (u, v, k, n) => (v < 0.42 ? [206, 206, 200] : u < 0.06 ? [150, 150, 148] : glass([84, 108, 126], k, n)));
facade('stone', 4, 4, (u, v, k) => (u > 0.28 && u < 0.72 && v > 0.2 && v < 0.8 ? [74, 78, 82].map((c) => c * k) : [206, 192, 168]));
facade('brick', 4, 4, (u, v, k) => (u > 0.25 && u < 0.75 && v > 0.25 && v < 0.75 ? [70, 76, 84].map((c) => c * k) : [172, 112, 82]));

facade('tan', 4, 4, (u, v, k, n) => (u > 0.3 && u < 0.68 && v > 0.16 && v < 0.82 ? glass([96, 142, 152], k, n) : [208, 178, 146].map((c) => c * ((v * 16) % 1 < 0.12 ? 0.82 : 1))));   // Shiodome Tower
facade('check', 4, 4, (u, v, k, n) => (u < 0.12 || v < 0.12 ? [198, 196, 192] : glass([38, 66, 68], k, n)));                                  // Tokyo Shiodome Building
facade('teal', 8, 4, (u, v, k, n) => (v < 0.07 ? [186, 204, 200] : u < 0.05 ? [62, 96, 96] : glass([74, 138, 136], k, n)));                     // Shiodome City Center
facade('slate', 6, 4, (u, v, k, n) => ((v * 5) % 1 < 0.22 ? [148, 152, 158] : glass([92, 100, 112], k, n)));                                  // Nippon TV, Dentsu
facade('panel', 6, 4, (u, v) => [214, 215, 212].map((c) => c * (u < 0.03 || v < 0.04 ? 0.72 : 1)));

// glass, and the reeds on the platform doors
const see = (name, map, blend = 'GL_SRC_ALPHA GL_ONE_MINUS_SRC_ALPHA') => shader(`textures/shio/${name}\n{\n\tcull none\n\t{\n\t\tmap textures/shio/${map}.tga\n\t\tblendFunc ${blend}\n\t\trgbGen identity\n\t}\n}\n`);
tga('textures/shio/glass', 64, 64, (x, y) => [186, 208, 206, 20 + 8 * noise(x / 16, y / 16, 4, 5)]);
see('glass', 'glass');
tga('textures/shio/glass_tint', 64, 64, (x, y) => [70, 84, 90, 112 + 12 * noise(x / 16, y / 16, 4, 5)]);
see('glass_tint', 'glass_tint');
tga('textures/shio/glass_reed', 256, 256, (x, y) => {           // 50 cm of glass, three reeds
  const n = Math.floor(x / 85.4), u = x - n * 85.4, v = 255 - y, bend = u - 34 - v * v / 2600, tall = 215 + 18 * (n - 1);
  const stem = Math.abs(bend) < 2.6 && v > 8 && v < tall, head = v > tall - 80 && v < tall && Math.abs(bend) < 9 * Math.sin((v - tall + 80) / 80 * Math.PI);
  const leaf = [[40, 0.5], [85, -0.42]].some(([from, k]) => v > from && v < from + 95 && Math.abs(bend - (v - from) * k) < 5 * Math.sin((v - from) / 95 * Math.PI));
  return stem || head || leaf ? [246, 214, 104, 235] : [186, 208, 206, 24];
});
see('glass_reed', 'glass_reed');
shader('textures/shio/glow_lamp\n{\n\t{\n\t\tmap $whiteimage\n\t\trgbGen const ( 1 0.98 0.92 )\n\t}\n}\n');
shader('textures/shio/glow_sky\n{\n\t{\n\t\tmap $whiteimage\n\t\trgbGen const ( 0.93 0.97 1 )\n\t}\n}\n');
shader('textures/shio/glow_blue\n{\n\t{\n\t\tmap $whiteimage\n\t\trgbGen const ( 0.1 0.36 0.95 )\n\t}\n}\n');
shader('textures/shio/glow_warm\n{\n\t{\n\t\tmap $whiteimage\n\t\trgbGen const ( 0.98 0.66 0.28 )\n\t}\n}\n');
// escalator steps, climbing towards -y
tga('textures/shio/steps', 64, 64, (x, y) => (y < 6 || x < 3 || x > 60 ? [224, 186, 60] : [96, 98, 102].map((c) => c * (x % 8 < 2 ? 0.7 : 1) * (0.75 + 0.35 * y / 64))));
shader('textures/shio/steps\n{\n\t{\n\t\tmap $lightmap\n\t\trgbGen identity\n\t}\n\t{\n\t\tmap textures/shio/steps.tga\n\t\tblendFunc GL_DST_COLOR GL_ZERO\n\t\ttcMod scroll 0 -1.3\n\t\trgbGen identity\n\t}\n}\n');
pictures(`${here}signs`);

sky(([x, y, z]) => {
  const t = clamp(z * 1.4), base = [mix(222, 96, t ** 0.6), mix(232, 150, t ** 0.6), mix(240, 212, t ** 0.6)];
  if (z < 0) return [186, 190, 192];
  const c = clamp((fbm(x / (z + 0.2) * 0.1 + 5, y / (z + 0.2) * 0.1 + 5, 16, 31, 5) - 0.5) * 4) * clamp(z * 6);
  return base.map((b) => mix(b, 250, c * 0.8));
});

basics();
loop('traffic', 8, 0.03, (n, t) => 0.5 * n * (0.7 + 0.3 * sin(1 / 8, t)) + 0.015 * sin(62.5, t));
loop('hum', 4, 0.05, (n, t) => 0.12 * n + 0.03 * sin(100, t) + 0.015 * sin(200, t));
recording('escalator');
footsteps('concrete', 'tile', 'metal', 'grass', 'wood');
// the bird call that marks stairs for people who can't see them
const chirp = (t) => (t < 0 || t > 0.13 ? 0 : sin(3300 - 5200 * t, t) * Math.sin(Math.PI * t / 0.13));
wav('birds', 6, (t) => 0.1 * (chirp(t - 0.4) + chirp(t - 0.62) + chirp(t - 3.3) + chirp(t - 3.52) + chirp(t - 3.74)));
// the train: rubber tyres on concrete and an electric motor; then its chimes
loop('train', 4, 0.12, (n, t) => 0.34 * n * (0.85 + 0.15 * sin(2, t)) + 0.05 * sin(110, t) + 0.03 * sin(330, t) * (0.8 + 0.2 * sin(0.5, t)) + 0.012 * sin(880, t));
const notes = (list, d) => (t) => 0.16 * list.reduce((s, [f, at]) => s + bell(f, t - at, d), 0);
wav('doors', 1.5, notes([[988, 0], [784, 0.3], [988, 0.6], [784, 0.9]], 0.18));
wav('next', 2.2, notes([[523, 0], [659, 0.22], [784, 0.44], [1047, 0.66]], 0.5));
wav('arrive', 2.6, notes([[659, 0], [523, 0.35], [587, 0.7], [784, 1.05]], 0.45));
write();
