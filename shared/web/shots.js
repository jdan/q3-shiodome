// For checking a level from the browser console, on a game's page:
//   const s = await import('/shots.js'); await s.go('x,y,angle,z'); s.turn(dx, dy); await s.walk('W', 2000);
// It fakes the mouse capture, so it says nothing about the real thing.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let frame, win, canvas;
export async function go(spawn, args = '') {
  frame?.remove();
  frame = Object.assign(document.createElement('iframe'), { src: `${location.pathname}?spawn=${spawn}&args=${encodeURIComponent(args)}` });
  frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:9';
  document.body.append(frame);
  await new Promise((r) => { frame.onload = r; });
  win = frame.contentWindow;
  const d = win.document;
  canvas = d.getElementById('canvas');
  while (!d.getElementById('status').textContent.startsWith('Click')) await sleep(50);
  const log = win.lines = [], print = win.console.log.bind(win.console);
  win.console.log = (...a) => { log.push(a.join(' ')); print(...a); };
  d.getElementById('menu').click();
  for (let i = 0; i < 600 && !log.some((l) => l.startsWith('CL_InitCGame')); i++) await sleep(50);
  await sleep(1200);
  Object.defineProperty(d, 'pointerLockElement', { get: () => canvas });
  d.dispatchEvent(new win.Event('pointerlockchange'));
  await sleep(200);
  return log.slice(-3);
}
export async function turn(dx, dy = 0) {
  for (let i = 0; i < 10; i++) {
    canvas.dispatchEvent(new win.MouseEvent('mousemove', { bubbles: true, view: win, clientX: 300, clientY: 300, movementX: Math.round(dx / 10), movementY: Math.round(dy / 10) }));
    await sleep(10);
  }
  await sleep(100);
}
const CODES = { W: ['KeyW', 'w', 87], A: ['KeyA', 'a', 65], S: ['KeyS', 's', 83], D: ['KeyD', 'd', 68], SHIFT: ['ShiftLeft', 'Shift', 16] };
export function key(type, k) {
  const [code, name, n] = CODES[k];
  canvas.dispatchEvent(new win.KeyboardEvent(type, { bubbles: true, cancelable: true, code, key: name, keyCode: n, which: n }));
}
export async function walk(k, ms, run = true) {
  if (run) key('keydown', 'SHIFT');
  key('keydown', k);
  await sleep(ms);
  key('keyup', k);
  if (run) key('keyup', 'SHIFT');
  await sleep(250);
}
