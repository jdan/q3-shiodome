// Turns an OpenStreetMap extract into osm.json, in metres on the station's own axes.
//   node yurikamome/osm.mjs extract.json > yurikamome/osm.json
// The extract is https://api.openstreetmap.org/api/0.6/map.json?bbox=139.7572,35.6606,139.7622,35.6652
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
const ways = elements.filter((e) => e.type === 'way').map((e) => ({ id: e.id, tags: e.tags ?? {}, line: e.nodes.filter((n) => nodes.has(n)).map((n) => local(nodes.get(n))) }));
const pick = (test) => ways.filter(test).map(({ tags, line }) => ({ name: tags['name:en'] ?? tags.name ?? tags.highway ?? '', line }));
const under = (t) => t.tunnel || +t.layer < 0;
const buildings = ways.filter(({ tags: t }) => t.building && t.building !== 'roof' && !under(t)).map(({ id, tags: t, line }) => ({
  id, name: t['name:en'] ?? t.name ?? '', height: parseFloat(t.height) || (parseFloat(t['building:levels']) || 4) * 4, line: line.slice(0, -1),
}));
const roads = ways.filter(({ tags: t }) => /^(primary|secondary|tertiary|residential|unclassified|service|trunk|motorway)(_link)?$/.test(t.highway ?? '') && !under(t))
  .map(({ tags: t, line }) => ({ name: t.name ?? '', kind: t.highway, bridge: !!t.bridge, lanes: +t.lanes || 0, line }));
const out = {
  credit: '(c) OpenStreetMap contributors, ODbL',
  platform: ways.find((w) => w.id === 275929293).line.slice(0, -1),
  tracks: pick(({ tags: t }) => t.railway === 'light_rail'),
  decks: pick(({ tags: t }) => t.highway === 'pedestrian' && t.bridge),
  stairs: pick(({ tags: t }) => t.highway === 'steps' && !under(t)),
  subwayRoofs: pick(({ tags: t }) => t.building === 'roof').map((r) => r.line.slice(0, -1)),
  footways: pick(({ tags: t }) => t.highway === 'footway' && !under(t) && !t.bridge),
  roads, buildings,
};
console.log(JSON.stringify(out).replace(/\},\{/g, '},\n{').replace(/,"(\w+)":\[(?=\{)/g, ',\n"$1":[\n'));
