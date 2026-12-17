// Draws every sign and picture as SVG and renders them to signs/*.png with rsvg-convert (brew install librsvg).
// The PNGs are kept in the repo, so this only needs running after a change: node yurikamome/signs.mjs
// Names starting with lit_ take the light around them; the rest glow. Wording follows photos of the station.
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';
const here = new URL('signs/', import.meta.url).pathname;
const BLUE = '#0b4da2', CYAN = '#009fd9', YELLOW = '#ffe378', INK = '#222';

const text = (s, x, y, size, { fill = INK, anchor = 'start', weight = 600, font = 'Hiragino Sans', extra = '' } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}" font-family="${font}, Helvetica" ${extra}>${s}</text>`;
const rect = (x, y, w, h, fill, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
// the station-number mark: a blue ring, with a red bar between letter and number
const mark = (n, x, y, r) => `<g transform="translate(${x} ${y}) scale(${r / 50})"><circle r="50" fill="#0585ce"/><circle r="45.5" fill="none" stroke="#fff" stroke-width="2.6"/>
  ${text('U', 0, -9, 36, { fill: '#fff', anchor: 'middle', weight: 800 })}<rect x="-43" y="-3.5" width="86" height="6" fill="#e60012"/>${text(n, 0, 33, 34, { fill: '#fff', anchor: 'middle', weight: 800 })}</g>`;
const arrow = (x, y, s, turn, fill = INK) => `<path transform="translate(${x} ${y}) rotate(${turn}) scale(${s / 100})" d="M0-50 45-2H16V50H-16V-2H-45Z" fill="${fill}"/>`;

// w and h are the drawing's own units; px is the texture, a power of two each way
const signs = {};
const sign = (name, w, h, px, body) => { signs[name] = { w, h, px, body }; };

const header = (next, en, n) => rect(0, 0, 900, 110, YELLOW) + rect(0, 104, 900, 6, '#d9bf57')
  + mark('02', 330, 52, 36) + text('汐留', 378, 60, 46) + text('しおどめ  Shiodome', 380, 88, 19)
  + arrow(690, 52, 30, 90) + text(next, 716, 58, 32) + text(en, 716, 84, 17) + mark(n, 848, 52, 25)
  + [60, 90, 120, 150].map((x) => `<path d="M${x} 100Q${x + 4} 50 ${x + 18} 22M${x + 3} 74Q${x + 18} 60 ${x + 26} 52" stroke="#e3c95f" stroke-width="4" fill="none"/>`).join('');
sign('lit_header1', 900, 110, [1024, 128], header('竹芝', 'Takeshiba', '03'));
sign('lit_header2', 900, 110, [1024, 128], header('新橋', 'Shimbashi', '01'));

sign('s_gate', 720, 160, [1024, 256], rect(0, 0, 720, 160, '#f4f8fa') + rect(0, 88, 720, 72, CYAN)
  + text('1', 14, 70, 70, { fill: BLUE, weight: 800 }) + text('2', 660, 70, 70, { fill: BLUE, weight: 800 })
  + ['台場', '東京ビッグサイト', '市場前', '豊洲'].map((s, i) => { const x = [74, 168, 378, 486][i]; return mark(['07', '11', '14', '16'][i], x + 12, 42, 14) + text(s, x + 32, 50, 22); }).join('')
  + mark('01', 590, 42, 14) + text('新橋', 608, 50, 22)
  + text('ゆりかもめ', 40, 124, 30, { fill: '#fff' }) + text('YURIKAMOME', 42, 148, 17, { fill: '#fff' })
  + mark('02', 420, 124, 28) + text('汐留駅', 462, 124, 32, { fill: '#fff' }) + text('Shiodome Station', 463, 148, 17, { fill: '#fff' }));
sign('s_platform', 360, 56, [512, 64], rect(0, 0, 360, 56, BLUE) + arrow(110, 28, 38, 0, '#fff') + text('のりば', 150, 38, 30, { fill: '#fff' }) + text('Platform', 250, 37, 20, { fill: '#fff' }));
sign('s_lift', 180, 56, [256, 64], rect(0, 0, 180, 56, BLUE) + rect(14, 8, 34, 40, 'none', 'stroke="#fff" stroke-width="4"') + arrow(25, 28, 16, 0, '#fff') + arrow(38, 28, 16, 180, '#fff') + text('のりば', 62, 28, 22, { fill: '#fff' }) + text('Platform', 62, 46, 15, { fill: '#fff' }));
sign('s_escalator', 360, 56, [512, 64], rect(0, 0, 360, 56, BLUE) + arrow(24, 28, 36, 0, '#fff') + text('エスカレーター', 50, 30, 22, { fill: '#fff' }) + text('Escalator', 50, 49, 15, { fill: '#fff' }) + rect(226, 6, 128, 44, '#fff') + text('お手洗い', 234, 28, 20) + text('Toilets', 234, 45, 14));
sign('s_exit', 220, 56, [256, 64], rect(0, 0, 220, 56, '#ffd24a') + arrow(34, 28, 38, 180) + text('出口', 70, 34, 30) + text('Exit', 150, 34, 24));
const way = (n, en, ja, left) => rect(0, 0, 180, 56, '#4b4f54') + text(n, left ? 10 : 148, 45, 46, { fill: left ? '#5fd0a0' : '#f08a8a', weight: 800 })
  + text(`for ${en}`, left ? 48 : 140, 20, 13, { fill: '#fff', anchor: left ? 'start' : 'end' }) + text(ja, left ? 48 : 140, 45, 20, { fill: '#fff', anchor: left ? 'start' : 'end' });
sign('s_way1', 180, 56, [512, 128], way('1', 'Daiba, Toyosu', '台場・豊洲方面', true));
sign('s_way2', 180, 56, [512, 128], way('2', 'Shimbashi', '新橋方面', false));
const led = (n, ja, en) => rect(0, 0, 200, 56, '#26292b') + rect(34, 8, 160, 40, '#080a08') + text(n, 8, 42, 34, { fill: n === '1' ? '#5fd0a0' : '#f08a8a', weight: 800 })
  + text('普通', 40, 26, 16, { fill: '#62e04a' }) + text(ja, 82, 26, 16, { fill: '#ff8a1e' }) + text(`Local  ${en}`, 40, 43, 13, { fill: '#ff5a2a' }) + text('6両', 160, 26, 14, { fill: '#62e04a' });
sign('s_led1', 200, 56, [512, 128], led('1', '豊洲', 'Toyosu'));
sign('s_led2', 200, 56, [512, 128], led('2', '新橋', 'Shimbashi'));
sign('s_clock', 64, 56, [128, 128], rect(0, 0, 64, 56, '#1c2420') + Array.from({ length: 12 }, (_, i) => `<circle cx="${32 + 21 * Math.sin(i * Math.PI / 6)}" cy="${28 - 21 * Math.cos(i * Math.PI / 6)}" r="2.4" fill="#48e06a"/>`).join('') + `<path d="M32 28V14M32 28 42 34" stroke="#48e06a" stroke-width="3.4"/>`);
sign('s_board', 100, 110, [256, 256], rect(0, 0, 100, 110, BLUE) + mark('02', 50, 34, 24) + text('汐留', 50, 84, 24, { fill: '#fff', anchor: 'middle' }) + text('Shiodome', 50, 100, 11, { fill: '#fff', anchor: 'middle' }));
// the walk to Shimbashi
const towards = (n, ja, en, turn, left) => rect(0, 0, 220, 62, '#f4f6f7') + rect(0, 0, 220, 8, CYAN) + arrow(left ? 26 : 194, 36, 34, turn, BLUE)
  + mark(n, left ? 68 : 26, 36, 18) + text(ja, left ? 94 : 52, 40, 24) + text(en, left ? 95 : 53, 55, 12);
sign('lit_to_shimbashi_l', 220, 62, [512, 128], towards('01', '新橋駅', 'Shimbashi Station', 270, true));
sign('lit_to_shimbashi_u', 220, 62, [512, 128], towards('01', '新橋駅', 'Shimbashi Station', 0, true));
sign('lit_to_shiodome_u', 220, 62, [512, 128], towards('02', '汐留駅', 'Shiodome Station', 0, true));
sign('lit_to_shiodome_r', 220, 62, [512, 128], towards('02', '汐留駅', 'Shiodome Station', 90, false));
sign('s_shimbashi', 700, 95, [1024, 128], rect(0, 0, 700, 95, '#f4f8fa') + rect(0, 85, 700, 10, CYAN) + mark('01', 60, 44, 34) + text('ゆりかもめ', 112, 60, 42) + text('新橋駅', 350, 60, 46, { weight: 800 }) + text('Shimbashi Sta.', 506, 58, 25));
// Shimbashi's platform, where the line starts: headers are navy with white writing
for (const n of [1, 2]) sign(`lit_header_s${n}`, 900, 110, [1024, 128], rect(0, 0, 900, 110, '#27305f') + text(n, 40, 78, 64, { fill: '#fff', weight: 800 }) + mark('01', 330, 54, 36) + text('新橋', 378, 62, 46, { fill: '#fff' }) + text('しんばし  Shimbashi', 380, 90, 19, { fill: '#fff' })
  + arrow(n === 2 ? 690 : 840, 54, 30, n === 2 ? 270 : 90, '#fff') + text('汐留', 716, 60, 32, { fill: '#fff' }) + text('Shiodome', 716, 86, 17, { fill: '#fff' }));
sign('s_board_s', 180, 110, [512, 256], rect(0, 0, 180, 110, BLUE) + mark('01', 40, 46, 26) + text('新橋', 76, 56, 38, { fill: '#fff' }) + text('Shimbashi', 78, 78, 15, { fill: '#fff' }) + rect(0, 92, 180, 18, CYAN) + text('次は 汐留  Next: Shiodome', 90, 105, 10, { fill: '#fff', anchor: 'middle' }));
sign('s_led_s1', 200, 56, [512, 128], led('1', '豊洲', 'Toyosu'));
sign('s_led_s2', 200, 56, [512, 128], led('2', '豊洲', 'Toyosu'));
// inside the train, over the way through to the next car
const inside = (now, ja, en) => rect(0, 0, 240, 44, '#0c0e10') + text(now, 10, 18, 13, { fill: '#62e04a' }) + text(ja, 52, 19, 17, { fill: '#ff8a1e' }) + text(en, 10, 37, 12, { fill: '#ffb060' });
sign('s_in_shimbashi', 240, 44, [512, 128], inside('次は', '新橋（終点）', 'Next: Shimbashi, the last stop'));
sign('s_in_shiodome', 240, 44, [512, 128], inside('次は', '汐留', 'Next: Shiodome'));
sign('s_in_end', 240, 44, [512, 128], inside('汐留', 'お降りください', 'Please get off here: the map ends'));
const pine = (x) => `<path d="M${x} 14 l22 22 h-12 l18 18 h-24 v10 h-8 v-10 h-24 l18 -18 h-12z" fill="#1f9d74"/>`;
sign('lit_pines', 95, 75, [128, 128], rect(0, 0, 95, 75, '#eef1ee') + rect(0, 66, 95, 9, '#1f9d74') + pine(48));
sign('lit_bigclock', 100, 100, [512, 512], rect(0, 0, 100, 100, '#704a3e') + '<circle cx="50" cy="50" r="49" fill="#e9e3d2"/><circle cx="50" cy="50" r="26" fill="#4c5358"/><circle cx="50" cy="50" r="26" fill="none" stroke="#8a6a52" stroke-width="2"/>'
  + Array.from({ length: 12 }, (_, i) => { const a = (i + 1) * Math.PI / 6; return text(i + 1, 50 + 37.5 * Math.sin(a), 55 - 37.5 * Math.cos(a), 14, { anchor: 'middle', weight: 800, fill: '#3c302b', font: 'Arial Rounded MT Bold' }); }).join('')
  + '<path d="M50 50 L29 37.9" stroke="#e2a24a" stroke-width="4" stroke-linecap="round"/><path d="M50 50 L84.6 30" stroke="#e2a24a" stroke-width="2.6" stroke-linecap="round"/><circle cx="50" cy="50" r="4" fill="#e2a24a"/>');
sign('lit_outside', 300, 110, [512, 256], rect(0, 0, 300, 110, '#f3f5f6') + rect(0, 0, 300, 32, CYAN) + text('ゆりかもめ', 12, 23, 18, { fill: '#fff' }) + mark('02', 52, 72, 30) + text('汐留駅', 96, 78, 38) + text('Shiodome Station', 98, 100, 17));
sign('s_tickets', 370, 84, [1024, 256], rect(0, 0, 370, 84, BLUE) + rect(0, 0, 160, 36, '#1673c8') + text('ゆりかもめ', 34, 18, 13, { fill: '#fff' }) + text('YURIKAMOME', 34, 31, 9, { fill: '#fff' }) + mark('02', 248, 18, 13) + text('汐留駅', 268, 20, 15, { fill: '#fff' }) + text('Shiodome Station', 268, 31, 8, { fill: '#fff' })
  + text('チャージ・きっぷうりば', 110, 60, 18, { fill: '#fff' }) + text('Recharge and Tickets', 110, 76, 13, { fill: '#fff' }));
const STOPS = ['新橋 Shimbashi', '汐留 Shiodome', '竹芝 Takeshiba', '日の出 Hinode', '芝浦ふ頭 Shibaura-futo', 'お台場海浜公園 Odaiba-kaihinkoen', '台場 Daiba', '東京国際クルーズターミナル Cruise Terminal', 'テレコムセンター Telecom Center', '青海 Aomi', '東京ビッグサイト Tokyo Big Sight', '有明 Ariake', '有明テニスの森 Ariake-tennis-no-mori', '市場前 Shijo-mae', '新豊洲 Shin-toyosu', '豊洲 Toyosu'];
for (const [name, here] of [['s_line', 1], ['s_line_s', 0]]) sign(name, 370, 120, [1024, 512], rect(0, 0, 370, 120, '#eef3f4') + rect(0, 0, 370, 14, '#33383c') + text('ゆりかもめ路線図  Yurikamome Line', 8, 10.5, 8, { fill: '#fff' }) + rect(20, 92, 326, 5, CYAN)
  + STOPS.map((s, i) => { const x = 23 + i * 21.4; return mark(String(i + 1).padStart(2, '0'), x, 94.5, 7) + `<g transform="translate(${x} 84) rotate(-52)">${text(s.split(' ')[0], 0, 0, 6.2, { weight: i === here ? 800 : 500, fill: i === here ? '#e60012' : INK })}${text(s.split(' ').slice(1).join(' '), 2, 5.4, 3.8, { weight: 500 })}</g>`; }).join('') + text('現在地 You are here', here ? 34 : 4, 112, 6.5, { fill: '#e60012' }));
const machine = (n, title, color) => rect(0, 0, 80, 150, '#8d9296') + rect(0, 0, 80, 26, color) + text(n, 5, 20, 17, { fill: '#fff', weight: 800 }) + text(title, 22, 18, 11, { fill: '#fff' }) + rect(8, 34, 64, 12, '#2b1f66') + rect(10, 54, 46, 34, '#101418') + rect(12, 56, 42, 30, '#254a78') + [0, 1, 2, 3, 4, 5].map((i) => rect(15 + (i % 3) * 13, 60 + (i >> 1 > 1 ? 12 : i > 2 ? 12 : 0), 10, 9, '#9cc4ea')).join('')
  + rect(60, 56, 12, 8, '#1d2023') + rect(60, 70, 12, 14, '#c9ced1') + rect(8, 98, 64, 18, '#c5cacc') + rect(14, 102, 30, 6, '#17191b') + rect(50, 101, 16, 9, '#e8c84b') + rect(8, 124, 64, 16, '#5f6468');
sign('s_machine1', 80, 150, [128, 256], machine('1', 'きっぷ', BLUE));
sign('s_machine2', 80, 150, [128, 256], machine('2', 'きっぷ', BLUE));
sign('s_machine3', 80, 150, [128, 256], machine('3', 'チャージ', '#c21a5b'));
sign('s_ways', 260, 34, [512, 64], rect(0, 0, 260, 34, '#f2d25c') + arrow(14, 17, 20, 270) + text('西口', 30, 17, 13) + text('West Gate', 30, 29, 8) + `<circle cx="104" cy="13" r="5.5" fill="none" stroke="#b6007a" stroke-width="3"/>` + text('都営大江戸線', 114, 18, 11) + text('Oedo Line', 114, 29, 8) + text('東口', 204, 17, 13) + text('East Gate', 200, 29, 8) + arrow(247, 17, 20, 90));
sign('s_go', 40, 40, [64, 64], rect(0, 0, 40, 40, '#1140d8') + arrow(20, 20, 26, 0, '#fff'));
sign('s_ic', 40, 40, [64, 64], rect(0, 0, 40, 40, '#1140d8') + text('IC', 20, 29, 24, { fill: '#fff', anchor: 'middle', weight: 800 }));
sign('s_no', 40, 40, [64, 64], rect(0, 0, 40, 40, '#f5f5f5') + `<circle cx="20" cy="20" r="15" fill="#e60012"/>` + rect(10, 17, 20, 6, '#fff'));
sign('lit_women', 90, 210, [128, 256], rect(0, 0, 90, 210, '#c8202c') + `<circle cx="45" cy="62" r="11" fill="#fff"/><path d="M45 76 66 120H53V146H37V120H24Z" fill="#fff"/>` + text('女 Women', 45, 172, 14, { fill: '#fff', anchor: 'middle' }));
sign('lit_men', 90, 210, [128, 256], rect(0, 0, 90, 210, '#158a86') + `<circle cx="45" cy="62" r="11" fill="#fff"/><path d="M28 76H62V116H55V146H35V116H28Z" fill="#fff"/>` + text('男 Men', 45, 172, 14, { fill: '#fff', anchor: 'middle' }));
const WHEEL = `<circle cx="46" cy="18" r="7"/><path d="M46 28V52H66L76 76M46 38H62" fill="none" stroke="#fff" stroke-width="7"/><path d="M40 44A20 20 0 1 0 66 68" fill="none" stroke="#fff" stroke-width="6"/>`;
sign('lit_wheel', 100, 100, [128, 128], rect(0, 0, 100, 100, '#1f3fa0') + `<g fill="#fff">${WHEEL}</g>`);
sign('lit_access', 90, 210, [128, 256], rect(0, 0, 90, 210, '#3d5a98') + `<g fill="#fff" transform="translate(-4 50)">${WHEEL}</g>` + text('多機能トイレ', 45, 172, 12, { fill: '#fff', anchor: 'middle' }));
sign('s_stop', 36, 36, [64, 64], rect(0, 0, 36, 36, '#e2231a') + text('STOP', 18, 25, 11, { fill: '#fff', anchor: 'middle', weight: 800 }) + rect(13, 5, 10, 8, '#fff'));
sign('lit_hose', 90, 110, [128, 128], rect(0, 0, 90, 110, '#ece9e0') + rect(5, 8, 80, 98, 'none', 'stroke="#b9b5a8" stroke-width="1.5"') + `<circle cx="45" cy="20" r="5.5" fill="#e2231a"/>` + text('ホース格納箱', 45, 40, 10, { fill: '#c8281e', anchor: 'middle' }) + `<circle cx="45" cy="84" r="6.5" fill="#30457c"/><circle cx="45" cy="84" r="4.5" fill="#d05a4a"/>`);
sign('s_auto', 24, 50, [64, 128], rect(0, 0, 24, 50, '#15171a') + `<circle cx="12" cy="14" r="9" fill="#e2231a"/>` + rect(5.5, 12, 13, 4.4, '#fff') + text('自動', 12, 41, 10, { fill: '#7be04a', anchor: 'middle' }));
for (const [n, where] of [[7, -1], [8, -1], [9, 1], [10, 1]]) sign(`s_exit${n}`, 260, 60, [512, 128], rect(0, 0, 260, 60, '#f4cf2e') + rect(0, 38, 260, 22, '#3b3f3b') + text('出入口', 60, 28, 21) + text(n, 140, 32, 32, { weight: 800 }) + text('Exit', 186, 28, 14) + `<circle cx="26" cy="49" r="5.5" fill="none" stroke="#e0208a" stroke-width="3"/>` + text('大江戸線汐留駅  Oedo Line Shiodome Sta.', 38, 53, 10, { fill: '#fff' }));
sign('lit_shutter', 320, 260, [512, 512], rect(0, 0, 320, 260, '#9ba0a2') + Array.from({ length: 33 }, (_, i) => rect(0, i * 8, 320, 2, '#7f8487')).join(''));
// the train's face, below and above its window
sign('s_nose', 250, 144, [256, 128], rect(0, 0, 250, 144, '#e9edf0') + `<path d="M28 0H222L228 42H22Z" fill="#12161b"/><path d="M14 42H236L232 82H18Z" fill="${BLUE}"/>` + rect(30, 50, 40, 12, '#fff8d8') + rect(180, 50, 40, 12, '#fff8d8') + rect(20, 100, 210, 44, '#3a3f44') + text('ゆりかもめ', 125, 72, 15, { fill: '#fff', anchor: 'middle' }));
for (const [name, ja, en] of [['shimbashi', '新橋', 'SHIMBASHI'], ['toyosu', '豊洲', 'TOYOSU']])
  sign(`s_to_${name}`, 220, 28, [512, 64], rect(0, 0, 220, 28, '#0c0f13') + text(ja, 52, 21, 19, { fill: '#ff9a2a' }) + text(en, 100, 20, 13, { fill: '#ff9a2a' }));
for (const [i, [a, b, c, d]] of [['#0d6e8c', '#f2c14e', 'お台場へ', 'Out to Odaiba'], ['#b5403a', '#f7e6c4', '一日乗車券', 'One-day Pass'], ['#355e3b', '#dfe9c8', '秋の散歩', 'Autumn Walks']].entries())
  sign(`lit_poster${i + 1}`, 72, 103, [256, 256], rect(0, 0, 72, 103, b) + rect(0, 60, 72, 43, a) + `<circle cx="${50 - i * 14}" cy="26" r="13" fill="#fff" opacity=".85"/><path d="M0 62Q18 44 36 60T72 56V70H0Z" fill="${a}" opacity=".7"/>` + text(c, 36, 80, 11, { fill: '#fff', anchor: 'middle' }) + text(d, 36, 92, 7, { fill: '#fff', anchor: 'middle' }));

// the neighbourhood map on the wall is drawn from the same data as the level
const osm = JSON.parse(readFileSync(new URL('osm.json', import.meta.url)));
const pts = (l) => l.map(([x, y]) => `${x},${-y}`).join(' ');
sign('s_map', 200, 150, [1024, 1024], `<g transform="translate(100 88) scale(.52)"><rect x="-400" y="-400" width="800" height="800" fill="#eef0ea"/>`
  + osm.roads.map((r) => `<polyline points="${pts(r.line)}" fill="none" stroke="#fff" stroke-width="${/secondary$/.test(r.kind) ? 12 : 6}"/>`).join('')
  + osm.buildings.map((b) => `<polygon points="${pts(b.line)}" fill="${b.height > 60 ? '#e2c9a4' : '#d9d6cc'}"/>`).join('')
  + osm.decks.map((d) => `<polyline points="${pts(d.line)}" fill="none" stroke="#b9d5a0" stroke-width="5"/>`).join('')
  + osm.tracks.map((t) => `<polyline points="${pts(t.line)}" fill="none" stroke="${BLUE}" stroke-width="3"/>`).join('')
  + rect(-5, -27, 10, 54, '#e60012')
  + osm.buildings.filter((b) => b.height > 90 && b.name).map((b) => { const c = [0, 1].map((k) => b.line.reduce((s, p) => s + p[k], 0) / b.line.length); return text(b.name.replace(/ (Building|Headquarters.*)$/, ''), c[0], -c[1], 8, { anchor: 'middle', weight: 600 }); }).join('')
  + `</g>` + rect(0, 0, 200, 12, '#33383c') + text('駅周辺案内図  Area Map', 5, 9, 7, { fill: '#fff' }) + text('© OpenStreetMap contributors', 196, 147, 4.5, { anchor: 'end' }));

for (const [name, { w, h, px, body }] of Object.entries(signs)) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px[0]}" height="${px[1]}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${body}</svg>`;
  execFileSync('rsvg-convert', ['-o', `${here}${name}.png`], { input: svg });
}
console.log(`${Object.keys(signs).length} signs`);
