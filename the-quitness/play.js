// Plays the whole game through real input events. With `make serve` running, open the page, then in its console:
//   const t = await import('/the-quitness/play.js'); await t.playAll()        (`make playtest` copies this file into place)
// It erases saved progress, and drives a fake pointer lock, so real mouse capture still needs a human.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZE = 56;

// id, grid size, start row, where to stand, shortest solution (build/puzzletest <file> x prints these)
export const PANELS = [
  ['garden1', 2, 1, '96,-560,90', 'RRR'],
  ['garden2', 3, 0, '-110,-300,180', 'RURRUUU'],
  ['garden3', 4, 0, '112,-170,90', 'RRRURUUUU'],
  ['dots1', 3, 0, '-370,160,180', 'RURURUU'],
  ['dots2', 3, 0, '-370,360,180', 'RRRUULLLURRRU'],
  ['dots3', 4, 0, '-370,560,180', 'RULUUURDRDDDRRUUUUU'],
  ['squares1', 2, 0, '370,160,0', 'RUURU'],
  ['squares2', 3, 0, '370,360,0', 'RRULURURU'],
  ['squares3', 4, 0, '370,560,0', 'RUUULURRDDDRRULURUU'],
  ['gate', 4, 0, '112,650,90', 'UUURDDDRRURULLURRUU'],
];

export async function open(spawn) {
  document.querySelector('iframe')?.remove();
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:9';
  f.src = `/the-quitness/?spawn=${spawn}`;
  document.body.append(f);
  await new Promise((r) => { f.onload = r; });
  const w = f.contentWindow, d = w.document, c = d.getElementById('canvas');
  while (!d.getElementById('status').textContent.startsWith('Click')) await sleep(50);
  d.getElementById('menu').click();
  while (!w.game) await sleep(50);
  await sleep(2500);
  Object.defineProperty(d, 'pointerLockElement', { get: () => c });
  d.dispatchEvent(new w.Event('pointerlockchange'));
  const mouse = (t, o) => c.dispatchEvent(new w.MouseEvent(t, { bubbles: true, cancelable: true, view: w, clientX: 300, clientY: 300, ...o }));
  const key = (t, k) => c.dispatchEvent(new w.KeyboardEvent(t, { bubbles: true, cancelable: true, code: 'Key' + k, key: k.toLowerCase(), keyCode: k.charCodeAt(0), which: k.charCodeAt(0) }));
  const g = {
    async drag(dx, dy, steps = 12) {
      let x = 0, y = 0;
      for (let i = 1; i <= steps; i++) {
        const X = Math.round(dx * i / steps), Y = Math.round(dy * i / steps);
        mouse('mousemove', { movementX: X - x, movementY: Y - y });
        x = X; y = Y;
        await sleep(10);
      }
      await sleep(40);
    },
    async click(button = 0) { mouse('mousedown', { button, buttons: button ? 2 : 1 }); await sleep(60); mouse('mouseup', { button, buttons: 0 }); await sleep(120); },
    async walk(k, ms) { key('keydown', k); await sleep(ms); key('keyup', k); await sleep(200); },
    async begin(n, row) {
      g.unit = SIZE * 0.9 / (n + 0.9) / (0.033 * 2.6);
      await g.click(); await sleep(500);
      await g.drag(-n / 2 * g.unit, (n / 2 - row) * g.unit);
      await g.click();
    },
    async trace(route) {
      for (let i = 0; i < route.length; i++) {
        const L = (i === route.length - 1 ? 0.5 : 1) * g.unit, [x, y] = { R: [1, 0], L: [-1, 0], U: [0, -1], D: [0, 1] }[route[i]];
        await g.drag(x * L, y * L);
      }
    },
  };
  return g;
}

export const solved = () => (localStorage.getItem('the-quitness-save') ?? '').split('\n').map((l) => l.split(' ')[0]).filter(Boolean);

export async function playAll(log = []) {
  localStorage.removeItem('the-quitness-save');
  for (const [id, n, row, spawn, route] of PANELS) {
    const g = await open(spawn);
    await g.begin(n, row);
    await g.trace(route);
    await g.click();
    await sleep(1300);
    log.push(`${id}: ${solved().includes(id) ? 'solved' : 'NOT SOLVED'}`);
  }
  log.push('done');
  return log;
}
