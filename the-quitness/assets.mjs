// Draws the textures and sky, and synthesises the sounds.
import { createAssets, blocks, bell, sin, fbm, noise, mix, clamp } from '../shared/tools/assetkit.mjs';
const { tga, flat, shader, sky, wav, loop, footsteps, basics, write } = createAssets(process.argv[2], 'court');

flat('wall', [236, 222, 196], 0.14, 4);
flat('brick', [226, 196, 158], 0.16, 8, blocks(64, 32, 2));
flat('cap', [206, 188, 160], 0.12, 8);
flat('path', [238, 214, 170], 0.18, 16);
flat('tile', [214, 206, 192], 0.12, 8, blocks(64, 64, 2));
flat('grass', [132, 190, 70], 0.4, 16);
flat('rock', [176, 150, 128], 0.45, 8);
flat('wood', [176, 120, 76], 0.2, 4, (x, y) => 0.92 + 0.16 * noise(x / 4, y / 64, 32, 9));
flat('door', [92, 124, 140], 0.1, 4, (x) => (x % 32 < 2 ? 0.75 : 1));
flat('metal', [74, 76, 84], 0.12, 8);
flat('trunk', [128, 92, 72], 0.3, 8);
flat('leafpink', [246, 150, 176], 0.3, 8);
flat('leaforange', [244, 150, 62], 0.3, 8);
flat('leafgreen', [106, 172, 78], 0.35, 8);
flat('leafyellow', [246, 206, 76], 0.3, 8);
tga('textures/court/water', 128, 128, (x, y) => { const f = fbm(x / 128, y / 128, 4, 40, 4), r = clamp((Math.abs(f - 0.5) < 0.02 ? 1 : 0)); return [44 + 40 * f + 40 * r, 132 + 50 * f + 34 * r, 168 + 40 * f + 30 * r]; });


tga('gfx/cursor', 32, 32, (x, y) => [255, 255, 255, 255 * clamp(15 - Math.hypot(x - 15.5, y - 15.5))]);

sky(([x, y, z]) => {
  const t = clamp(z * 1.5), base = [mix(214, 72, t ** 0.7), mix(232, 140, t ** 0.7), mix(240, 208, t ** 0.7)];
  if (z < 0) { const k = clamp(-z * 12); return [mix(214, 70, k), mix(232, 158, k), mix(240, 190, k)]; }
  const u = x / (z + 0.18), v = y / (z + 0.18), c = clamp((fbm(u * 0.11 + 9, v * 0.11 + 9, 16, 77, 5) - 0.53) * 5) * clamp(z * 7);
  return base.map((b) => mix(b, 252, c * 0.85));
});
shader(`textures/court/water
{
	cull none
	{
		map textures/court/water.tga
		tcMod scale 0.5 0.5
		tcMod scroll 0.012 0.02
		rgbGen identity
	}
}

panel
{
	cull none
	{
		map $whiteimage
		blendFunc GL_SRC_ALPHA GL_ONE_MINUS_SRC_ALPHA
		rgbGen vertex
		alphaGen vertex
		depthWrite
	}
}

cursor
{
	nopicmip
	{
		clampmap gfx/cursor.tga
		blendFunc GL_SRC_ALPHA GL_ONE_MINUS_SRC_ALPHA
		rgbGen vertex
		alphaGen vertex
	}
}
`);

basics();
footsteps('concrete', 'wood', 'grass', 'gravel');
wav('start', 0.5, (t) => 0.3 * bell(392, t, 0.12) + 0.15 * bell(784, t, 0.08));
wav('solve', 1.8, (t) => 0.22 * (bell(523.25, t, 0.5) + bell(659.25, t - 0.09, 0.5) + bell(783.99, t - 0.18, 0.6)));
wav('fail', 0.6, (t) => 0.3 * (bell(146.8, t, 0.16) + bell(138.6, t - 0.12, 0.2)));
wav('cancel', 0.3, (t) => 0.22 * bell(294 - 200 * t, t, 0.07));
loop('wind', 6, 0.02, (n, t) => 0.55 * n * (0.5 + 0.3 * sin(1 / 6, t) + 0.2 * sin(2 / 6, t + 1)));
write();
