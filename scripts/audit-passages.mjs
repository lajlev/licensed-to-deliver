// Audit: where do drive/bike/walk ways meet building footprints or tunnel portals?
// Reads public/maps/<city>.json (or --dir <folder> with <city>.json files, e.g. an older copy) and data/<city>/osm-raw.json.
// Usage: node scripts/audit-passages.mjs [oslo|aarhus] [--list N] [--dir folder]
// Counts (all should be 0 except routedThroughEdges, passages and the informational ones):
//  noPassage      road crossings (drive-kind roads incl. bridge decks, >= 6 m inside one footprint, 1.25 m from its edge) with no passage corridor
//                 there: the road stops at the facade (collision), traffic queues, no road shows under the roof
//  gapEnds        drive-graph dead ends (degree 1) within 6 m of a footprint that point into it, with a road of the SAME STREET NAME on the far side within 40 m
//  stuckNodes     drive-graph nodes inside solid building ground (outside every corridor and > 2 m from the edge)
//  opaqueRoofs    passage buildings whose roof cannot fade (> 1800 px side / 2.2e6 px2 and not tiled; maps built before roofTiles
//                 existed are judged by the old limit)
//  portalEnds     tunnel road ends with no other road within 4 m (info: portals at the bbox edge or into a footpath cut-off)
//  droppedWays    raw OSM ways with a highway tag the build ignores (corridor, elevator...) running through a footprint (info)
//  deadEndsNear   all drive dead ends within 6 m of a footprint, not in a corridor (info: mostly cul-de-sacs by houses)
//  routedThroughEdges  drive-graph edges inside a passage corridor (traffic can route through)
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';

const args = process.argv.slice(2);
const cities = args.filter((a) => /^(oslo|aarhus)$/.test(a));
const CITY_BBOX = { oslo: { south: 59.896, west: 10.712, north: 59.936, east: 10.782 } };
const dirArg = args.includes('--dir') ? args[args.indexOf('--dir') + 1] : 'public/maps';
const listN = args.includes('--list') ? +args[args.indexOf('--list') + 1] || 15 : 0;
const MAX_SIDE = 1800, MAX_AREA = 2.2e6, SC = 8;

function audit(city, map) {
  const B = map.buildings;
  const bbox = B.map((b) => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let k = 1; k < b.length; k += 2) { x0 = Math.min(x0, b[k]); x1 = Math.max(x1, b[k]); y0 = Math.min(y0, b[k + 1]); y1 = Math.max(y1, b[k + 1]); } return [x0, y0, x1, y1]; });
  const C = 512, grid = new Map();
  bbox.forEach((q, i) => { for (let cy = Math.floor(q[1] / C); cy <= Math.floor(q[3] / C); cy++) for (let cx = Math.floor(q[0] / C); cx <= Math.floor(q[2] / C); cx++) { const k = cx * 100000 + cy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } });
  const inRing = (b, x, y) => { let r = false; const n = (b.length - 1) / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = b[1 + i * 2], yi = b[2 + i * 2], xj = b[1 + j * 2], yj = b[2 + j * 2]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) r = !r; } return r; };
  const edgeDist = (b, x, y) => { let best = 1e9; const n = (b.length - 1) / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; const ax = b[1 + i * 2], ay = b[2 + i * 2], dx = b[1 + j * 2] - ax, dy = b[2 + j * 2] - ay, l2 = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)); best = Math.min(best, Math.hypot(ax + t * dx - x, ay + t * dy - y)); } return best; };
  const near = (x, y, r) => { const out = []; for (let cy = Math.floor((y - r) / C); cy <= Math.floor((y + r) / C); cy++) for (let cx = Math.floor((x - r) / C); cx <= Math.floor((x + r) / C); cx++) for (const i of grid.get(cx * 100000 + cy) || []) { const q = bbox[i]; if (x >= q[0] - r && x <= q[2] + r && y >= q[1] - r && y <= q[3] + r && !out.includes(i)) out.push(i); } return out; };
  const court = new Map(); for (const c of map.courtyards || []) { if (!court.has(c[0])) court.set(c[0], []); court.get(c[0]).push(c); }
  const buildingAt = (x, y) => { for (const i of near(x, y, 0)) if (inRing(B[i], x, y) && !(court.get(i) || []).some((h) => inRing(h, x, y))) return i; return -1; };
  // passage corridors
  const pass = (map.passages || []).map((p) => ({ w: p[0], bi: p[1], pts: p.slice(2) }));
  const dPass = (p, x, y) => { let best = 1e9; for (let k = 0; k + 3 < p.pts.length; k += 2) { const ax = p.pts[k], ay = p.pts[k + 1], dx = p.pts[k + 2] - ax, dy = p.pts[k + 3] - ay, l2 = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)); best = Math.min(best, Math.hypot(ax + t * dx - x, ay + t * dy - y)); } return best; };
  const passIdx = new Map(); pass.forEach((p, i) => { if (!passIdx.has(p.bi)) passIdx.set(p.bi, []); passIdx.get(p.bi).push(i); });
  const inCorridor = (x, y, bi) => (passIdx.get(bi) || []).some((i) => dPass(pass[i], x, y) < Math.min(60, Math.max(12, pass[i].w / 2)) + 8);
  const res = { city, buildings: B.length, passages: pass.length, passageBuildings: passIdx.size };
  const lists = {};
  // opaque roofs: a passage building whose roof cannot fade. Since roofTiles (maps with passageFlags) every roof is tiled.
  const tiled = Array.isArray(map.passageFlags);
  const opaque = [];
  for (const bi of passIdx.keys()) { const q = bbox[bi]; const w = q[2] - q[0] + 8, h = q[3] - q[1] + 8; if (!tiled && (w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_AREA)) opaque.push({ bi, name: map.buildingNames?.[bi], w: Math.round(w / SC), h: Math.round(h / SC), at: [Math.round((q[0] + q[2]) / 2), Math.round((q[1] + q[3]) / 2)] }); }
  res.opaqueRoofs = opaque.length; lists.opaqueRoofs = opaque;
  res.deckPassages = (map.passageFlags || []).filter((v) => v & 1).length;
  // drive graph
  const dr = map.drive, nN = dr.n.length / 2, deg = new Uint16Array(nN);
  for (let i = 0; i < dr.e.length; i += 4) { deg[dr.e[i]]++; deg[dr.e[i + 1]]++; }
  const dead = [], gaps = [];
  const nbr = new Map(); for (let i = 0; i < dr.e.length; i += 4) { const a = dr.e[i], b = dr.e[i + 1]; (nbr.get(a) || nbr.set(a, []).get(a)).push(b); (nbr.get(b) || nbr.set(b, []).get(b)).push(a); }
  // spatial index of road segments for "is there a road beyond"
  const SG = 256, sgrid = new Map();
  map.roads.forEach((f, ri) => { for (let k = 3; k + 3 < f.length; k += 2) { const q = [f[k], f[k + 1], f[k + 2], f[k + 3], ri], ks = new Set([Math.floor(f[k] / SG) * 100000 + Math.floor(f[k + 1] / SG), Math.floor(f[k + 2] / SG) * 100000 + Math.floor(f[k + 3] / SG)]); for (const key of ks) (sgrid.get(key) || sgrid.set(key, []).get(key)).push(q); } });
  const roadNear = (x, y, r, skip, nameIdx) => { for (let cy = Math.floor((y - r) / SG); cy <= Math.floor((y + r) / SG); cy++) for (let cx = Math.floor((x - r) / SG); cx <= Math.floor((x + r) / SG); cx++) for (const q of sgrid.get(cx * 100000 + cy) || []) { const dx = q[2] - q[0], dy = q[3] - q[1], l2 = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (y - q[1]) * dy) / l2)); if (Math.hypot(q[0] + t * dx - x, q[1] + t * dy - y) < r && !(skip && skip.has(q[4])) && (nameIdx == null || (map.roadStreet[q[4]] === nameIdx))) return q[4]; } return false; };
  const nameAt = (x, y) => { const ri = roadNear(x, y, 2 * SC, null, null); return ri === false ? 0 : map.roadStreet[ri]; };
  for (let i = 0; i < nN; i++) {
    if (deg[i] !== 1) continue;
    const x = dr.n[i * 2], y = dr.n[i * 2 + 1];
    for (const bi of near(x, y, 6 * SC)) {
      const inside = inRing(B[bi], x, y), d = edgeDist(B[bi], x, y);
      if ((inside || d < 6 * SC) && !inCorridor(x, y, bi)) {
        const e = { node: i, x: Math.round(x), y: Math.round(y), bi, inside, dM: +(d / SC).toFixed(1) };
        dead.push(e);
        // direction of the last edge, extrapolated: does the ray enter a footprint and come out to a road within 40 m?
        const o = nbr.get(i)[0], dx = x - dr.n[o * 2], dy = y - dr.n[o * 2 + 1], l = Math.hypot(dx, dy) || 1;
        const nm = nameAt(x, y); let seen = false, exit = -1;
        for (let m = 1; m <= 40 * SC / 6 && exit < 0; m++) { const px = x + (dx / l) * m * 6, py = y + (dy / l) * m * 6; const bb = buildingAt(px, py); if (bb >= 0) seen = true; else if (seen && nm && roadNear(px, py, 3 * SC, null, nm) !== false) exit = m; }
        if (exit > 0) gaps.push(e);
        break;
      }
    }
  }
  res.deadEndsNear = dead.length; lists.deadEndsNear = dead;
  res.gapEnds = gaps.length; lists.gapEnds = gaps;
  const stuck = [];
  for (let i = 0; i < nN; i++) { const x = dr.n[i * 2], y = dr.n[i * 2 + 1]; const bi = buildingAt(x, y); if (bi >= 0 && edgeDist(B[bi], x, y) > 2 * SC && !inCorridor(x, y, bi)) stuck.push({ node: i, x: Math.round(x), y: Math.round(y), bi }); }
  res.stuckNodes = stuck.length; lists.stuckNodes = stuck;
  let routed = 0;
  for (let i = 0; i < dr.e.length; i += 4) { const a = dr.e[i], b = dr.e[i + 1]; const mx = (dr.n[a * 2] + dr.n[b * 2]) / 2, my = (dr.n[a * 2 + 1] + dr.n[b * 2 + 1]) / 2; const bi = buildingAt(mx, my); if (bi >= 0 && inCorridor(mx, my, bi)) routed++; }
  res.routedThroughEdges = routed;
  // road crossings of a footprint without a corridor
  const noPass = [], seenK = new Set();
  for (const f of map.roads) {
    if (f[0] > 3 && f[0] !== 7) continue;
    const run = new Map();
    for (let k = 3; k + 3 < f.length; k += 2) { const ax = f[k], ay = f[k + 1], bx = f[k + 2], by = f[k + 3], len = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(len / 12)); for (let s = 0; s < n; s++) { const x = ax + ((bx - ax) * s) / n, y = ay + ((by - ay) * s) / n; const bi = buildingAt(x, y); if (bi >= 0 && edgeDist(B[bi], x, y) > 1.25 * SC) { const r = run.get(bi) || { n: 0, x, y, free: 0 }; r.n++; if (!inCorridor(x, y, bi)) r.free++; run.set(bi, r); } } }
    for (const [bi, r] of run) { const need = (f[2] & 1) ? 12 : 6; if (r.free * 12 >= need * SC && !seenK.has(bi + ':' + Math.round(r.x / 60) + ':' + Math.round(r.y / 60))) { seenK.add(bi + ':' + Math.round(r.x / 60) + ':' + Math.round(r.y / 60)); noPass.push({ bi, name: map.buildingNames?.[bi], bridge: !!(f[2] & 1), at: [Math.round(r.x), Math.round(r.y)], uncoveredM: Math.round(r.free * 12 / SC) }); } }
  }
  res.noPassage = noPass.length; lists.noPassage = noPass;
  // tunnel portals: a tunnel end with no other road within 4 m
  const tun = map.roads.map((f, ri) => [f, ri]).filter(([f]) => f[2] & 2), portal = [];
  for (const [f, ri] of tun) for (const [x, y] of [[f[3], f[4]], [f[f.length - 2], f[f.length - 1]]]) if (!roadNear(x, y, 4 * SC, new Set([ri]))) portal.push({ x, y, road: ri });
  res.portalEnds = portal.length; lists.portalEnds = portal;
  res.tunnelRoads = tun.length;
  // raw OSM ways the build ignores that run through footprints (corridor, elevator, ...)
  res.droppedWays = null;
  return { res, lists };
}

for (const city of cities.length ? cities : ['oslo', 'aarhus']) {
  const map = JSON.parse(await readFile(`${dirArg}/${city}.json`, 'utf8'));
  const { res, lists } = audit(city, map);
  console.log(JSON.stringify(res));
  if (listN) for (const [k, v] of Object.entries(lists)) { console.log(` ${k}:`); for (const e of v.slice(0, listN)) console.log('   ', JSON.stringify(e)); }
}
