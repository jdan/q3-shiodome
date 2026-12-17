// Turns an OpenStreetMap extract into osm.json, in metres on the station's own axes.
//   node yurikamome/osm.mjs extract.json > yurikamome/osm.json
// The extract is https://api.openstreetmap.org/api/0.6/map.json?bbox=139.7545,35.6595,139.7635,35.6690
// Data (c) OpenStreetMap contributors, ODbL.
//
// +y runs along the platform towards Shimbashi, +x is to the right of that, and 0,0 is the middle of the platform.
import { readFileSync } from 'fs';
const { elements } = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const nodes = new Map(elements.filter((e) => e.type === 'node').map((e) => [e.id, e]));
const stop = nodes.get(31253693), AXIS = [0.594, 0.804];            // platform 2's stop, and the platform's direction
const round = (v) => Math.round(v * 10) / 10;
function local({ lat, lon }) {
  const e = (lon - stop.lon) * 111320 * Math.cos(stop.lat * Math.PI / 180), n = (lat - stop.lat) * 110950;
  return [round(e * AXIS[1] - n * AXIS[0] - 4.1), round(e * AXIS[0] + n * AXIS[1] + 1.2)];
}
const EDGE = 390, inside = (w) => w.line.some(([x, y]) => Math.abs(x) < EDGE && Math.abs(y) < EDGE);
const area = (l) => Math.abs(l.reduce((t, p, i) => { const q = l[(i + 1) % l.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
const ways = elements.filter((e) => e.type === 'way').map((e) => ({ id: e.id, tags: e.tags ?? {}, line: e.nodes.filter((n) => nodes.has(n)).map((n) => local(nodes.get(n))) })).filter((w) => w.line.length && inside(w));
const pick = (test) => ways.filter(test).map(({ tags, line }) => ({ name: tags['name:en'] ?? tags.name ?? tags.highway ?? '', line }));
// some paths between two decks aren't tagged as bridges, though they can only be one
const isDeck = (t) => (t.highway === 'pedestrian' && t.bridge) || (t.highway === 'footway' && +t.layer > 0 && !t.indoor);
const deckEnds = new Set(ways.filter((w) => isDeck(w.tags)).flatMap((w) => w.line.map(String)));
const isLink = ({ tags: t, line }) => t.highway === 'footway' && !t.footway && !t.tunnel && !t.bridge && !(+t.layer < 0) && !t.indoor && line.length > 2 && deckEnds.has(String(line[0])) && deckEnds.has(String(line[line.length - 1]));
const under = (t) => t.tunnel || +t.layer < 0;
const buildings = ways.filter(({ tags: t }) => t.building && !/^(roof|train_station)$/.test(t.building) && !under(t)).filter((w) => area(w.line) > 50).map(({ id, tags: t, line }) => ({
  id, name: t['name:en'] ?? t.name ?? '', height: parseFloat(t.height) || (parseFloat(t['building:levels']) || 4) * 4, line: line.slice(0, -1),
}));
const roads = ways.filter(({ tags: t }) => /^(primary|secondary|tertiary|residential|unclassified|service|trunk|motorway)(_link)?$/.test(t.highway ?? '') && !under(t))
  .map(({ tags: t, line }) => ({ name: t.name ?? '', kind: t.highway, bridge: !!t.bridge, lanes: +t.lanes || 0, line }));
const out = {
  credit: '(c) OpenStreetMap contributors, ODbL',
  platform: ways.find((w) => w.id === 275929293).line.slice(0, -1),
  tracks: pick(({ tags: t }) => t.railway === 'light_rail'),
  decks: pick((w) => isDeck(w.tags) || isLink(w)),
  stairs: pick(({ tags: t }) => t.highway === 'steps' && !under(t)),
  subwayRoofs: pick(({ tags: t }) => t.building === 'roof').map((r) => r.line.slice(0, -1)),
  footways: pick(({ tags: t }) => t.highway === 'footway' && !under(t) && !t.bridge),
  roads, buildings,
};
console.log(JSON.stringify(out).replace(/\},\{/g, '},\n{').replace(/,"(\w+)":\[(?=\{)/g, ',\n"$1":[\n'));
