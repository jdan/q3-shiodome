// Walks every route through the station and reports where each one ended, in metres.
//   const r = await import('/yurikamome/routes.js'); await r.all()        (`make playtest` copies this into place)
import { go, walk, turn } from '/shots.js';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), m = (v) => Math.round(v * 32);
export const where = () => { const l = frames[0].lines.filter((s) => s.startsWith('where')).pop(); return l ? l.split(' ').slice(1, 4).map((v) => Math.round(v / 3.2) / 10) : null; };
const at = (x, y, angle, z) => go([m(x), m(y), angle, m(z) + 26].join(), '+set g_where 1');
const HALL = 6.4, PLAT = 11.2;
// name, start x, y, angle, floor, what to do, and a test of the end point [x, y, z above the floor the route should reach]
export const ROUTES = [
  ['stairs down', -0.3, 7, 90, PLAT, async () => { await walk('W', 3500); }, ([, y, z]) => y > 20 && z < HALL + 1],
  ['stairs up', -0.3, 21, 270, HALL, async () => { await walk('W', 3000); }, ([, y, z]) => y < 10 && z > PLAT],
  ['escalator up', 0, -2, 270, HALL, async () => { await walk('W', 600); await sleep(19000); }, ([, y, z]) => y < -12.9 && z > PLAT],
  ['gates, inwards', 1.3, 36, 270, HALL, async () => { await walk('W', 1200, true); }, ([, y]) => y < 30],
  ['gates, outwards', -0.8, 26, 90, HALL, async () => { await walk('W', 1600, true); }, ([, y]) => y > 33],
  ['lift up', 1.1, 25, 270, HALL, async () => { await walk('W', 800); await sleep(3000); await walk('W', 400); }, ([, y, z]) => y < 21.3 && z > PLAT],
  ['lift down', 1.1, 20.3, 90, PLAT, async () => { await walk('W', 600); await sleep(3000); await walk('W', 400); }, ([, y, z]) => y > 23.7 && z < HALL + 1],
  ['onto the train', 1.6, 2.25, 0, PLAT, async () => { await walk('W', 600); }, ([x, , z]) => x > 3.5 && z > PLAT],
  ['along the train', 4.1, -24, 90, PLAT, async () => { await walk('W', 9000); }, ([, y]) => y > 23],
  ['west gate to the deck', -4.1, 43.5, 180, HALL, async () => { await walk('W', 2500); }, ([x, , z]) => x < -15 && z > HALL],
  ['east gate to the deck', 4.1, 43.5, 0, HALL, async () => { await walk('W', 2500); }, ([x, , z]) => x > 15 && z > HALL],
  ['west stairs to the street', -13.25, 43, 270, HALL, async () => { await walk('W', 4200); }, ([, y, z]) => y < 18 && z < 1],
  ['east stairs to the street', 14.5, 43, 270, HALL, async () => { await walk('W', 4200); }, ([, y, z]) => y < 18 && z < 1],
  ['walkway, north from Shiodome', 28.5, 47, 90, HALL, async () => { await walk('W', 26000, true); }, ([, y, z]) => y > 200 && z > HALL],
  ['walkway, west to Shimbashi', 21, 207.9, 180, HALL, async () => { await walk('W', 27000, true); }, ([x, , z]) => x < -130 && z > HALL],
  ['in at Shimbashi, as far as the gates', -146, 211.5, 180, HALL, async () => { await walk('W', 9000, true); }, ([x, , z]) => x < -180 && x > -186 && z > HALL],
  ['back out of Shimbashi', -180, 211.5, 0, HALL, async () => { await walk('W', 4500, true); }, ([x, , z]) => x > -160 && z > HALL],
  ['terrace stairs, upper flight', -33, 204.98, 180, HALL, async () => { await walk('W', 5000); }, ([x, , z]) => x < -43 && z < 4.5],
  ['terrace stairs, lower flight', -45, 202.9, 0, HALL / 2, async () => { await walk('W', 5000); }, ([x, , z]) => x > -37 && z < 1],
  ['Shimbashi stairs, south side down', -141, 200.7, 0, HALL, async () => { await walk('W', 6500, true); }, ([x, , z]) => x > -111 && z < 1],
  ['Shimbashi stairs, south side up', -106, 201.4, 181.5, 0, async () => { await walk('W', 7500, true); }, ([x, , z]) => x < -138 && z > HALL],
  ['Shimbashi stairs, north side down', -141, 225.8, 3, HALL, async () => { await walk('W', 6500, true); }, ([x, , z]) => x > -111 && z < 1],
  ['corner stairs down', 20.3, 209, 270, HALL, async () => { await walk('W', 7000, true); }, ([, y, z]) => y < 180 && z < 1],
  ['stairs by Caretta down', 27.3, 123.4, 48.4, HALL, async () => { await walk('W', 8500, true); }, ([x, , z]) => x > 52 && z < 1],
  ['clock bridge, from Shiodome', -32, 92.6, 152, HALL, async () => { await walk('W', 6000, true); }, ([x, , z]) => x < -60 && z > HALL],
  ['clock bridge, from the terrace', -84.6, 195, 272.7, HALL, async () => { await walk('W', 12500, true); }, ([, y, z]) => y < 125 && z > HALL],
  ['along the clock', -73.5, 108, 270, HALL, async () => { await walk('W', 5500, true); }, ([, y, z]) => y < 82 && z > HALL],
  ['stairs by the clock down', -27.3, 86.2, 203.7, HALL, async () => { await walk('W', 8500, true); }, ([x, , z]) => x < -62 && z < 1],
  ['closed doors stay closed', -1.6, 2.25, 180, PLAT, async () => { await walk('W', 1200); }, ([x]) => x > -2.8],
];
export async function all(only) {
  const out = [];
  for (const [name, x, y, angle, z, act, ok] of ROUTES) {
    if (only && !name.includes(only)) continue;
    await at(x, y, angle, z);
    await act();
    await sleep(700);
    const p = where();
    out.push(`${p && ok(p) ? 'ok  ' : 'FAIL'} ${name}: ${p}`);
  }
  return out;
}
