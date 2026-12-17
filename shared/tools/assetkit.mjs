// Helpers for drawing textures and synthesising sounds. Nothing in these games comes from Quake or any other game.
//   const kit = createAssets(outputFolder, 'texturefolder')
import { mkdirSync, writeFileSync, readdirSync, copyFileSync } from 'fs';

// ---- maths and tiling noise ----
export function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 974634777) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export const smooth = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t, clamp = (v) => Math.max(0, Math.min(1, v));
export function noise(x, y, period, s) {
  const X = Math.floor(x), Y = Math.floor(y), fx = smooth(x - X), fy = smooth(y - Y), m = (v) => ((v % period) + period) % period;
  return mix(mix(hash(m(X), m(Y), s), hash(m(X + 1), m(Y), s), fx), mix(hash(m(X), m(Y + 1), s), hash(m(X + 1), m(Y + 1), s), fx), fy);
}
export const fbm = (u, v, p, s, oct = 4) => { let t = 0, a = 0.5; for (let i = 0; i < oct; i++) { t += a * noise(u * p, v * p, p, s + i); p *= 2; a /= 2; } return t / (1 - 2 ** -oct); };

export const blocks = (w, h, line, N = 128) => (x, y) => { const r = Math.floor(y / h), X = (x + (r & 1) * w / 2) % w; return (X < line || y % h < line ? 0.8 : 1) * (0.95 + 0.1 * hash(Math.floor(((x + (r & 1) * w / 2) % N) / w), r, 5)); };

// ---- sound pieces ----
const RATE = 22050;
export const sin = (f, t) => Math.sin(2 * Math.PI * f * t);
export const bell = (f, t, d) => (t < 0 ? 0 : (sin(f, t) + 0.35 * sin(f * 2.01, t) + 0.12 * sin(f * 3.9, t)) * Math.exp(-t / d) * Math.min(1, t * 200));
export function hisser() { let low = 0; return (k) => (low += k * (Math.random() * 2 - 1 - low)); }
const FACES = { rt: [3, -1, 2], lf: [-3, 1, 2], bk: [1, 3, 2], ft: [-1, -3, 2], up: [-2, -1, 3], dn: [2, -1, -3] };

export function createAssets(out, folder) {
  for (const d of [`textures/${folder}`, 'env', 'gfx/2d', 'sound/feedback', 'scripts']) mkdirSync(`${out}/${d}`, { recursive: true });
  const shaders = [];
  function tga(path, w, h, pixel) {
    const b = Buffer.alloc(18 + w * h * 4);
    b[2] = 2; b.writeUInt16LE(w, 12); b.writeUInt16LE(h, 14); b[16] = 32; b[17] = 8;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [r, g, bl, a = 255] = pixel(x, y), i = 18 + ((h - 1 - y) * w + x) * 4;
      [bl, g, r, a].forEach((v, k) => { b[i + k] = Math.max(0, Math.min(255, Math.round(v))); });
    }
    writeFileSync(`${out}/${path}.tga`, b);
  }

  const lightmapped = (n, map = `${n}.tga`) => shaders.push(`textures/${folder}/${n}\n{\n\t{\n\t\tmap $lightmap\n\t\trgbGen identity\n\t}\n\t{\n\t\tmap textures/${folder}/${map}\n\t\tblendFunc GL_DST_COLOR GL_ZERO\n\t\trgbGen identity\n\t}\n}\n`);
  // a square texture that takes light; pixel(x, y) returns [r, g, b]
  function texture(name, size, pixel) {
    tga(`textures/${folder}/${name}`, size, size, pixel);
    lightmapped(name);
  }
  // one colour with some noise in it; extra(x, y) multiplies the brightness
  function flat(name, rgb, amount, period, extra) {
    texture(name, 128, (x, y) => {
      let k = 1 + (fbm(x / 128, y / 128, period, name.length * 7, 4) - 0.5) * amount;
      if (extra) k *= extra(x, y);
      return rgb.map((c) => c * k);
    });
  }
  const shader = (text) => shaders.push(text);
  // ready-made pictures (signs), glowing unless the name starts with "lit_"
  function pictures(dir, glow = '') {
    for (const file of readdirSync(dir).filter((n) => n.endsWith('.png'))) {
      const n = file.slice(0, -4);
      copyFileSync(`${dir}/${file}`, `${out}/textures/${folder}/${n}.png`);
      if (n.startsWith('lit_')) lightmapped(n, file);
      else shader(`textures/${folder}/${n}\n{\n\tnopicmip\n\t{\n\t\tmap textures/${folder}/${file}\n\t\trgbGen identity\n\t}\n}\n`);
    }
  }
  // color(direction) for every direction, using the engine's own face orientation
  function sky(color, S = 512) {
    for (const [f, axes] of Object.entries(FACES)) tga(`env/sky_${f}`, S, S, (px, py) => {
      const b = [2 * (px + 0.5) / S - 1, 1 - 2 * (py + 0.5) / S, 1], d = axes.map((k) => (k < 0 ? -b[-k - 1] : b[k - 1])), l = Math.hypot(...d);
      return color(d.map((v) => v / l));
    });
    shader('textures/common/sky\n{\n\tsurfaceparm sky\n\tskyparms env/sky - -\n}\n');
  }
  function wav(name, seconds, f) {
    const n = Math.floor(seconds * RATE), b = Buffer.alloc(44 + n * 2);
    b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, f(i / RATE, i))) * 32000), 44 + i * 2);
    writeFileSync(`${out}/sound/${name}.wav`, b);
  }
  // recordings kept in shared/sounds: one file, or every footstep of the kinds named
  const RECORDED = new URL('../sounds/', import.meta.url).pathname;
  const recording = (name) => copyFileSync(`${RECORDED}${name}.ogg`, `${out}/sound/${name}.ogg`);
  function footsteps(...kinds) {
    mkdirSync(`${out}/sound/step`, { recursive: true });
    for (const f of readdirSync(`${RECORDED}step`)) if (kinds.some((k) => f.startsWith(k))) copyFileSync(`${RECORDED}step/${f}`, `${out}/sound/step/${f}`);
  }
  // what every game needs
  function basics() {
    const hiss = hisser();
    tga('gfx/2d/bigchars', 16, 16, () => [0, 0, 0, 0]);       // the engine asks for a font; the console is the browser's
    wav('feedback/hit', 0.3, (t) => 0.22 * bell(294, t, 0.07));   // the engine insists on this one as its fallback
    wav('door', 2.8, (t) => 0.9 * hiss(0.06) * Math.min(1, t * 6) * clamp((2.8 - t) * 4) + 0.12 * sin(48, t) * clamp((2.6 - t) * 3) * Math.min(1, t * 5));
  }
  // noise that loops without a click; body(noise, t) shapes it
  function loop(name, seconds, k, body) {
    const hiss = hisser(), n = [];
    for (let i = 0; i < (seconds + 1) * RATE; i++) n.push(hiss(k));
    wav(name, seconds, (t, i) => body(i < RATE ? mix(n[i + seconds * RATE], n[i], i / RATE) : n[i], t));
  }
  const write = () => writeFileSync(`${out}/scripts/${folder}.shader`, shaders.join('\n'));
  return { tga, texture, flat, shader, pictures, sky, wav, loop, recording, footsteps, basics, write };
}
