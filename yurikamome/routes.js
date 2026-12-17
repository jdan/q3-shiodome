// Walks every route through the station and reports where each one ended, in metres.
// Keep the tab in front: the browser stops the game when it's hidden.
//   const r = await import('/yurikamome/routes.js'); await r.all()        (`make playtest` copies this into place)
import { go, walk, turn } from '/shots.js';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), m = (v) => Math.round(v * 32);
// x, y, z in metres, then which train the player is on (or 0). On a train, x y z are in its still copy: see shared/common/train.h
const last = () => (frames[0].lines.filter((s) => s.startsWith('where')).pop() ?? '').split(' ');
export const where = () => { const l = last(); return l.length > 1 ? [...l.slice(1, 4).map((v) => Math.round(v / 3.2) / 10), +l[5]] : null; };
// wait for the doors at a stop: 0 Shiodome platform 2, 1 Shimbashi, 2 Shiodome platform 1
const doors = async (stop, open = true) => { for (let i = 0; i < 600 && last()[7]?.[stop] !== (open ? '1' : '0'); i++) await sleep(250); await sleep(open ? 900 : 0); };
const arrives = async (stop) => { await doors(stop, false); await doors(stop); };         // not one about to leave
const at = (x, y, angle, z) => go([m(x), m(y), angle, m(z) + 26].join(), '+set g_where 1');
const HALL = 6.4, PLAT = 11.2, SHIM = PLAT + 3.1;
// name, start x, y, angle, floor, what to do, and a test of the end point [x, y, z above the floor the route should reach]
export const ROUTES = [
  ['stairs down', -0.3, 7, 90, PLAT, async () => { await walk('W', 3500); }, ([, y, z]) => y > 20 && z < HALL + 1],
  ['stairs up', -0.3, 21, 270, HALL, async () => { await walk('W', 3000); }, ([, y, z]) => y < 10 && z > PLAT],
  ['escalator up', 0, -2, 270, HALL, async () => { await walk('W', 600); await sleep(19000); }, ([, y, z]) => y < -12.9 && z > PLAT],
  ['gates, inwards', 1.3, 36, 270, HALL, async () => { await walk('W', 1200, true); }, ([, y]) => y < 30],
  ['gates, outwards', -0.8, 26, 90, HALL, async () => { await walk('W', 1600, true); }, ([, y]) => y > 33],
  ['lift up', 1.1, 25, 270, HALL, async () => { await walk('W', 800); await sleep(3000); await walk('W', 400); }, ([, y, z]) => y < 21.3 && z > PLAT],
  ['lift down', 1.1, 20.3, 90, PLAT, async () => { await walk('W', 600); await sleep(3000); await walk('W', 400); }, ([, y, z]) => y > 23.7 && z < HALL + 1],
  ['onto a train and along it', -1.6, 2.25, 90, PLAT, async () => { await arrives(0); await walk('A', 450); await walk('D', 130); await walk('W', 5000); }, ([x, y, , train]) => train && x < -299 && y > -180],
  ['ride to Shimbashi', -1.6, 2.25, 90, PLAT, async () => { await arrives(0); await walk('A', 450); await doors(0, false); await doors(1); await walk('D', 700); }, ([x, y, z, train]) => !train && Math.abs(x + 192) < 3 && y > 205 && z > SHIM],
  ['ride to Shiodome', -192.25, 206.6, 182, SHIM, async () => { await arrives(1); await walk('A', 450); await doors(1, false); await doors(2); await walk('A', 700); }, ([x, y, z, train]) => !train && x < 2.7 && Math.abs(y) < 5 && z > PLAT],
  ['put off where the map ends', 1.6, 2.25, 90, PLAT, async () => { await arrives(2); await walk('D', 450); await doors(2, false); await sleep(1500); }, ([x, y, z, train]) => !train && x > 0 && x < 2.7 && z > PLAT],
  ['west gate to the deck', -4.1, 43.5, 180, HALL, async () => { await walk('W', 2500); }, ([x, , z]) => x < -15 && z > HALL],
  ['east gate to the deck', 4.1, 43.5, 0, HALL, async () => { await walk('W', 2500); }, ([x, , z]) => x > 15 && z > HALL],
  ['west stairs to the street', -13.25, 43, 270, HALL, async () => { await walk('W', 4200); }, ([, y, z]) => y < 18 && z < 1],
  ['east stairs to the street', 14.5, 43, 270, HALL, async () => { await walk('W', 4200); }, ([, y, z]) => y < 18 && z < 1],
  ['walkway, north from Shiodome', 28.5, 47, 90, HALL, async () => { await walk('W', 26000, true); }, ([, y, z]) => y > 200 && z > HALL],
  ['walkway, west to Shimbashi', 21, 207.9, 180, HALL, async () => { await walk('W', 27000, true); }, ([x, , z]) => x < -130 && z > HALL],
  ['in at Shimbashi, through the gates', -146, 211.5, 180, HALL, async () => { await walk('W', 11000, true); }, ([x, , z]) => x < -195 && z > HALL],
  ['out through the gates', -195, 211.5, 0, HALL, async () => { await walk('W', 4000, true); }, ([x, , z]) => x > -180 && z > HALL],
  ['Shimbashi, stairs to the platform', -213, 211, 0, HALL, async () => { await walk('W', 4000); await walk('D', 700); await walk('S', 4500); }, ([x, , z]) => x < -210 && z > SHIM],
  ['Shimbashi, stairs from the platform', -213, 208.5, 0, SHIM, async () => { await walk('W', 4000); await walk('A', 700); await walk('S', 4500); }, ([x, , z]) => x < -210 && z < HALL + 1.5],
  ['Shimbashi, escalators', -219.5, 208.25, 180, HALL, async () => { await walk('W', 600); await sleep(14000); await walk('W', 700); await walk('D', 510); await walk('S', 600); await sleep(14000); }, ([, , z]) => z > SHIM],
  ['Shimbashi, lift up', -214, 210.5, 180, HALL, async () => { await walk('W', 800); await sleep(3000); await walk('W', 500); }, ([x, , z]) => x < -217.5 && z > SHIM],
  ['Shimbashi, lift down', -219.2, 210.5, 0, SHIM, async () => { await walk('W', 800); await sleep(3000); await walk('W', 500); }, ([x, , z]) => x > -215.7 && z < HALL + 1.5],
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
  ['closed doors stay closed', -1.6, 2.25, 180, PLAT, async () => { await doors(0); await doors(0, false); await walk('W', 1200); }, ([x, , , train]) => x > -2.8 && !train],
  ['in the way when the doors shut', -2.2, 2.25, 90, PLAT, async () => { await arrives(0); await walk('A', 130, false); console.log('in the doorway', where()); await doors(0, false); const [x] = where(); await walk('W', 600); await walk('S', 1200); await walk(x < -100 ? 'A' : 'D', 500); }, ([x, , , train]) => (train ? x < -300.4 : x > -1.6)],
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
