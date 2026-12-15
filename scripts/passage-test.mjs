// Passages and tunnels: walk, ride and drive through gateways under buildings and through tunnels (Aarhus + Oslo).
// Checks per route: no collision stop, the actor ends on the far side, stays in the corridor, the covering roof / tunnel
// cover fades to see-through while the actor is under it and back to opaque afterwards; the rest of the building stays solid;
// frame cost stays >= 80 fps. Screenshots (outside / under / exit) go to SHOTS_DIR (default screenshots/passages).
// Large structures (Oslo): the user case is Galleri Oslo (bus terminal), where Nylandsveien runs as a bridge deck over the footprint:
// the road must be drivable, the roof cut out above it (roofPx alpha 0, solid roof elsewhere) and AI traffic must pass through.
// `traffic: N` routes (N = minimum traversals; 0 = informational) also count AI cars that traverse the passage (end to end) while the player waits beside it.
// Usage: node scripts/passage-test.mjs <url>
import { openGame, env } from './test/lib/game.mjs';

const SHOTS = env.shots('screenshots/passages');

// Routes: a seed point near the real place, how to travel, and what to look for. `via` 'passage' follows the nearest building passage
// of at least minLen px (map.passages), 'tunnel' follows the nearest tunnel road (roads with flag 2) for up to maxLen px.
const ROUTES = {
  aarhus: [
    { id: 'walk-busgaden', seed: [11977, 17266], via: 'passage', minLen: 120, mode: 'walk', note: 'bus station passage off Busgaden (user case: building spanning a street)' },
    { id: 'bike-hack-kampmanns', seed: [15815, 18984], via: 'passage', minLen: 120, mode: 'bike', note: 'long gateway at Hack Kampmanns Plads' },
    { id: 'car-vaerkmester', seed: [11174, 22668], via: 'passage', minLen: 120, mode: 'smallcar', note: 'Vaerkmestergade, wide drive-through under the Bruuns Galleri complex' },
    { id: 'bike-godsbanen-tunnel', seed: [10360, 22279], via: 'tunnel', maxLen: 700, mode: 'bike', note: 'service tunnel by Godsbanen' },
  ],
  oslo: [
    { id: 'walk-oslo-passage', seed: [17936, 21316], via: 'passage', minLen: 120, mode: 'walk', note: 'long passage through a block' },
    { id: 'car-galleri-deck', seed: [20320, 21360], via: 'passage', deck: true, graph: true, minLen: 140, mode: 'smallcar', traffic: 2, shot: 0.45, note: 'USER CASE: Nylandsveien deck over Galleri Oslo (bus terminal, 3100 px wide footprint): road under/over the building, roof cut out' },
    { id: 'car-galleri-gate', seed: [21717, 21900], via: 'passage', deck: false, minLen: 200, mode: 'smallcar', traffic: 0, shot: 0.5, note: 'wide drive-through under Galleri Oslo (tiled roof, fades)' },
    { id: 'walk-oslo-s', seed: [18850, 21860], via: 'passage', deck: false, minLen: 500, mode: 'walk', shot: 0.6, note: 'Oslo S station hall (210 m footprint, was opaque)' },
    { id: 'car-festningstunnelen', seed: [13008, 26066], via: 'tunnel', maxLen: 600, mode: 'smallcar', note: 'Festningstunnelen (road tunnel under Akershus and the city)' },
  ],
};

// Runs inside the page: build the route, put the actor on it, steer along it with keys until the end, record what happened.
const RUN = async ({ spec, shots }) => {
  const g = window.__game.scene.getScene('Game'), { world, player, mapRenderer } = g, map = world.map;
  const sleepSim = (sec) => new Promise((res) => { const t0 = window.__sim.simSeconds; const tick = () => (window.__sim.simSeconds - t0 >= sec ? res() : setTimeout(tick, 15)); tick(); });
  // ---- route polyline
  let pts = [], info = {}, passObj = null;
  if (spec.via === 'passage') {
    let best = null, bd = Infinity;
    world.passages.forEach((o, i) => {
      const p = o.pts; let L = 0;
      for (let k = 0; k + 3 < p.length; k += 2) L += Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]);
      if (L < spec.minLen) return;
      if (spec.deck !== undefined && !!o.deck !== spec.deck) return;
      const d = Math.hypot((p[0] + p[p.length - 2]) / 2 - spec.seed[0], (p[1] + p[p.length - 1]) / 2 - spec.seed[1]);
      if (d < bd) { bd = d; best = { o, i, L }; }
    });
    const p = best.o.pts; passObj = best.o;
    for (let k = 0; k < p.length; k += 2) pts.push([p[k], p[k + 1]]);
    // extend 70 px beyond both ends along the end tangents
    const ext = (a, b, n = 70) => { const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1; return [a[0] + (dx / l) * n, a[1] + (dy / l) * n]; };
    if (spec.graph) {
      // follow the real road: drive-graph path from 260 px before to 260 px after the passage (A*)
      const dg = world.drive, e0 = ext(pts[0], pts[1], 260), e1 = ext(pts[pts.length - 1], pts[pts.length - 2], 260);
      const na = dg.nearest(e0[0], e0[1], 400), nb = dg.nearest(e1[0], e1[1], 400);
      const path = na >= 0 && nb >= 0 ? dg.path(na, nb) : null;
      if (path && path.length > 1) { pts = path.map((i) => [dg.x[i], dg.y[i]]); info.graphNodes = path.length; }
    }
    if (!info.graphNodes) { pts.unshift(ext(pts[0], pts[1])); pts.push(ext(pts[pts.length - 1], pts[pts.length - 2])); }
    const graphNodes = info.graphNodes;
    info = { passage: best.i, building: best.o.bi, hw: best.o.hw, lengthM: Math.round(best.L / 8), dist: Math.round(bd), deck: !!best.o.deck, graphNodes, pStart: [Math.round(p[0]), Math.round(p[1])], pEnd: [Math.round(p[p.length - 2]), Math.round(p[p.length - 1])] };
    // the rest of the footprint stays solid: sample the polygon interior away from every passage of this building
    const b = map.buildings[best.o.bi], ps = world.passages.filter((q) => q.bi === best.o.bi);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let k = 1; k < b.length; k += 2) { x0 = Math.min(x0, b[k]); x1 = Math.max(x1, b[k]); y0 = Math.min(y0, b[k + 1]); y1 = Math.max(y1, b[k + 1]); }
    let inside = 0, solid = 0;
    const stp = (x1 - x0) * (y1 - y0) > 4e6 ? 24 : 8;
    for (let y = y0; y < y1; y += stp) for (let x = x0; x < x1; x += stp) {
      if (!world._pointInBuilding(best.o.bi, x, y)) continue;
      if (ps.some((q) => world._distToPassage(q, x, y) < q.hw + 12)) continue;
      inside++; if (world.isBuilding(x, y)) solid++;
    }
    info.solidShare = inside ? +(solid / inside).toFixed(3) : 1; info.solidSamples = inside;
  } else {
    let best = -1, bi = -1, bd = Infinity;
    map.roads.forEach((f, ri) => {
      if (!(f[2] & 2)) return;
      for (let k = 3; k < f.length; k += 2) { const d = Math.hypot(f[k] - spec.seed[0], f[k + 1] - spec.seed[1]); if (d < bd) { bd = d; best = ri; bi = k; } }
    });
    const f = map.roads[best];
    let len = 0; pts = [[f[bi], f[bi + 1]]];
    for (let k = bi + 2; k + 1 < f.length && len < spec.maxLen; k += 2) { len += Math.hypot(f[k] - f[k - 2], f[k + 1] - f[k - 1]); pts.push([f[k], f[k + 1]]); }
    info = { road: best, hw: f[1] / 2, lengthM: Math.round(len / 8), dist: Math.round(bd), kind: map.roadKinds[f[0]] };
  }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  const at = (s) => { // point at arc length s
    s = Math.max(0, Math.min(total, s));
    let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const t = (s - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
    return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t];
  };
  const along = (x, y) => { // arc length of the closest route point + lateral distance
    let bs = 0, bl = Infinity;
    for (let i = 1; i < pts.length; i++) {
      const ax = pts[i - 1][0], ay = pts[i - 1][1], dx = pts[i][0] - ax, dy = pts[i][1] - ay, l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      const d = Math.hypot(ax + dx * t - x, ay + dy * t - y);
      if (d < bl) { bl = d; bs = cum[i - 1] + t * Math.sqrt(l2); }
    }
    return [bs, bl];
  };
  // ---- put the actor at the start
  // The drive is flat out through city streets: speed cameras / patrols clip the licence and a ban makes tryEnter refuse
  // ("Licence suspended"), so the next route would start with the player on foot and never move. Keep the licence clean.
  g.ctx.state.options.noDrivingBan = true; g.ctx.state.licence.clips = 0; g.ctx.state.licence.banLeft = 0;
  for (const v of window.__passVeh || []) g.removeVehicle(v); // test cars of earlier routes / attempts: not obstacles
  window.__passVeh = [];
  if (player.vehicle) player.exitVehicle();
  const a0 = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]);
  player.x = pts[0][0]; player.y = pts[0][1];
  let vehicle = null;
  if (spec.mode !== 'walk') {
    vehicle = g.spawnVehicle(spec.mode, pts[0][0], pts[0][1], { angle: a0, owned: true });
    player.tryEnter([vehicle]);
    window.__passVeh.push(vehicle);
  }
  const actor = () => player.vehicle || player;
  const init = { entered: player.vehicle === vehicle, vx: vehicle && Math.round(vehicle.x), vy: vehicle && Math.round(vehicle.y), bld: world.isBuilding(pts[0][0], pts[0][1]), dead: player.dead, hp: player.health };
  await sleepSim(1.5); // let chunks bake
  init.after = { entered: player.vehicle === vehicle, px: Math.round(player.x), py: Math.round(player.y), vx: vehicle && Math.round(vehicle.x), vy: vehicle && Math.round(vehicle.y), vst: vehicle && vehicle.state, dead: player.dead, inVeh: !!player.vehicle };
  const ovIds = () => [...mapRenderer.ovl.values()];
  const keys = player.keys;
  const setKeys = (u, d, l, r) => { keys.up.isDown = u; keys.up2.isDown = u; keys.down.isDown = d; keys.down2.isDown = d; keys.left.isDown = l; keys.left2.isDown = l; keys.right.isDown = r; keys.right2.isDown = r; };
  const speedTarget = spec.mode === 'walk' ? 10 : 1e9;
  // ---- controller: runs before every physics substep
  const origUpdate = player.update.bind(player);
  const log = { minAlpha: 1, minTint: 0, maxTint: 0, covered: 0, inBuilding: 0, steps: 0, maxLat: 0, maxAlongStall: 0, done: false, minAlphaKinds: {}, samples: [] };
  let lastS = 0, stallT = 0, simT = 0, shotUnder = false;
  player.update = (dt, veh) => {
    const a = actor();
    const [s, lat] = along(a.x, a.y);
    const [tx, ty] = at(s + (spec.mode === 'walk' ? 24 : 60));
    if (!log.done) {
      if (spec.mode === 'walk') {
        const ang = Math.atan2(ty - a.y, tx - a.x), oct = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
        const c = Math.cos(oct), sn = Math.sin(oct);
        setKeys(sn < -0.3, sn > 0.3, c < -0.3, c > 0.3);
      } else {
        let err = Math.atan2(ty - a.y, tx - a.x) - a.angle;
        err = Math.atan2(Math.sin(err), Math.cos(err));
        setKeys(Math.abs(err) < 1.2, false, err < -0.04, err > 0.04);
      }
    } else setKeys(false, false, false, false);
    origUpdate(dt, veh);
    simT += dt;
    log.steps++;
    log.maxLat = Math.max(log.maxLat, lat);
    if (s - lastS > 3) { lastS = s; stallT = 0; } else if (!log.done) { stallT += dt; if (stallT > log.maxAlongStall) { log.maxAlongStall = stallT; log.stallAt = [Math.round(a.x), Math.round(a.y), Math.round(s)]; } }
    if (world.isBuilding(a.x, a.y)) log.inBuilding++;
    if (world.isCovered(a.x, a.y)) log.covered++;
    for (const o of mapRenderer.ovl.values()) { if (o.alpha < log.minAlpha) log.minAlpha = o.alpha; if (o.alpha < 0.99) log.minAlphaKinds[o.kind] = Math.min(log.minAlphaKinds[o.kind] ?? 1, o.alpha); }
    log.maxTint = Math.max(log.maxTint, mapRenderer.coverState?.tint || 0);
    if (s > total - 4) log.done = true;
  };
  const start = performance.now();
  const sim0 = window.__sim.simSeconds;
  const limit = (total / (spec.mode === 'walk' ? 8 : spec.mode === 'bike' ? 30 : 60)) * 3 + 8; // simulated seconds
  let shotMid = null;
  while (!log.done && window.__sim.simSeconds - sim0 < limit) {
    await sleepSim(0.25);
    const a = actor(), [s] = along(a.x, a.y);
    if (!shotUnder && world.isCovered(a.x, a.y) && s > total * 0.4 && mapRenderer.coverState?.tint >= 0.05 && Math.min(...ovIds().map((o) => o.alpha), 1) < 0.5) { shotUnder = true; shotMid = { x: a.x, y: a.y }; await window.__shot('under'); }
    if (!shotUnder && s > total * 0.6) { shotUnder = true; shotMid = { x: a.x, y: a.y }; await window.__shot('under'); }
  }
  const a1 = actor(), [sEnd, latEnd] = along(a1.x, a1.y);
  setKeys(false, false, false, false);
  player.update = origUpdate;
  const reached = log.done;
  // ---- roof pixel check (deck passages: the roof is cut out above the road; elsewhere the roof is solid)
  const pixel = (o, x, y) => new Promise((res) => { try { o.rt.snapshotPixel(Math.round(x - o.x0), Math.round(y - o.y0), (c) => res(c && (c.alpha ?? c.a))); } catch (e) { res(-1); } });
  let roofPx = null;
  if (passObj) {
    const bi = passObj.bi, p = passObj.pts, mid = [(p[0] + p[p.length - 2]) / 2, (p[1] + p[p.length - 1]) / 2];
    const cut = [p[0] + (p[p.length - 2] - p[0]) * 0.5, p[1] + (p[p.length - 1] - p[1]) * 0.5];
    // make sure the overlays around the passage are baked: stand there for a moment
    const o0 = actor(); o0.x = cut[0]; o0.y = cut[1]; if (player.vehicle) { o0.vx = 0; o0.vy = 0; }
    await sleepSim(1.5);
    const ovAt = (x, y) => [...mapRenderer.ovl.values()].find((o) => (o.kind === 'b' || o.kind === 'T') && o.n === bi && x >= o.x0 && x < o.x1 && y >= o.y0 && y < o.y1);
    // a solid-roof sample: inside the building, > 150 px from every passage of it, covered by a baked overlay
    let solid = null;
    const b = map.buildings[bi], ps = world.passages.filter((q) => q.bi === bi);
    for (const o of mapRenderer.ovl.values()) {
      if ((o.kind !== 'b' && o.kind !== 'T') || o.n !== bi || solid) continue;
      for (let y = o.y0 + 20; y < o.y1 && !solid; y += 40) for (let x = o.x0 + 20; x < o.x1; x += 40) {
        if (world._pointInBuilding(bi, x, y) && !ps.some((q) => world._distToPassage(q, x, y) < 150)) { solid = [x, y]; break; }
      }
    }
    const oc = ovAt(cut[0], cut[1]);
    roofPx = { cutAlpha: oc ? await pixel(oc, cut[0], cut[1]) : -2, solidAlpha: solid ? await pixel(ovAt(solid[0], solid[1]), solid[0], solid[1]) : -2, deck: !!passObj.deck };
  }
  // ---- AI traffic: count AI cars that drive through the passage end to end while the player waits beside it
  let traffic = null;
  if (spec.traffic !== undefined && passObj) {
    // the test car must not stay parked in the road: the roof check above left it in the middle of the deck (the lane Nylandsveien
    // traffic uses), so AI cars queued behind it and the 120 s window counted 0 to 4 traversals depending on how they got round it
    if (vehicle) g.removeVehicle(vehicle); else if (player.vehicle) player.exitVehicle();
    const p = passObj.pts, A = [p[0], p[1]], B = [p[p.length - 2], p[p.length - 1]], hw = passObj.hw, Lab = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / Lab, uy = (B[1] - A[1]) / Lab;
    player.x = A[0] + (B[0] - A[0]) * 0.5 + 90; player.y = A[1] + (B[1] - A[1]) * 0.5; // beside the middle, not inside the building
    for (let r = 0; r < 12 && world.isBuilding(player.x, player.y); r++) { player.x = A[0] - 60 * r * Math.sign(B[0] - A[0] || 1); player.y = A[1]; }
    let trav = 0, stuck = 0, inside = new Set(), maxStall = 0;
    const seen = new Set(), stuckIds = new Set(), stuckInfo = [];
    const orig2 = player.update.bind(player);
    player.update = (dt, veh) => {
      orig2(dt, veh);
      for (const v of g.vehicles) {
        if (v.driver !== 'ai' || v === vehicle || /bike/.test(v.type)) continue; // AI cyclists wobble in narrow footway corridors: not counted
        const ax = v.x - A[0], ay = v.y - A[1], sa = (ax * ux + ay * uy), lat = Math.abs(ax * uy - ay * ux);
        if (lat < hw + 60) { if (sa < -30) { if (v.__z === 2) { trav++; seen.add(v); } v.__z = 1; } else if (sa > Lab + 30) { if (v.__z === 1) { trav++; seen.add(v); } v.__z = 2; } }
        if (v.ai && v.ai.stuckCount > 0 && world._distToPassage(passObj, v.x, v.y) < hw + 20 && !stuckIds.has(v)) { stuckIds.add(v); stuck++; stuckInfo.push({ t: +(window.__sim.simSeconds).toFixed(0), x: Math.round(v.x), y: Math.round(v.y), type: v.type, sc: v.ai.stuckCount, bl: Math.round(v.ai.blockT), rv: Math.round(v.ai.reverseT), blk: v.ai.blocker ?? null, spd: Math.round(v.forwardSpeed / 8), hp: v.hp }); }
        if (v.ai && v.ai.dead && world._distToPassage(passObj, v.x, v.y) < hw + 20 && !stuckIds.has(v)) { stuckIds.add(v); stuck++; }
      }
    };
    const t0 = window.__sim.simSeconds;
    await sleepSim(spec.trafficSec || 120);
    player.update = origUpdate;
    traffic = { simSeconds: +(window.__sim.simSeconds - t0).toFixed(0), traversals: trav, uniqueCars: seen.size, stuckCars: stuck, aiCars: g.vehicles.filter((v) => v.driver === 'ai').length, stuckInfo };
    for (const v of g.vehicles) delete v.__z;
  }
  // step out to open ground nearby (the route may end inside a long tunnel) and wait for the fade back in
  let spot = null;
  for (let r = 100; r <= 500 && !spot; r += 50) for (let k = 0; k < 16 && !spot; k++) {
    const x = a1.x + Math.cos((k * Math.PI) / 8) * r, y = a1.y + Math.sin((k * Math.PI) / 8) * r;
    if (!world.isCovered(x, y) && !world.isBuilding(x, y) && !world.isWater(x, y) && world.isRoad(x, y)) spot = { x, y };
  }
  if (spot) { const o = actor(); o.x = spot.x; o.y = spot.y; if (player.vehicle) { o.vx = 0; o.vy = 0; } }
  await new Promise((r) => setTimeout(r, 900)); // the fade runs in real time (visual), whatever the test speed-up
  const alphaAfter = Math.min(...ovIds().map((o) => o.alpha), 1);
  // frame cost at x1 (a frame at test speed x10 runs 10 simulation substeps and is not what a player sees), no test hooks, the player standing in the open
  const sc0 = window.__sim.scale;
  window.__setTimeScale?.(1); window.__resetFrameWork?.();
  await new Promise((r) => setTimeout(r, 2500));
  const fps = window.__capacityFps();
  window.__setTimeScale?.(sc0);
  const simTaken = window.__sim.simSeconds - sim0;
  player.update = origUpdate;
  return { init, entered: spec.mode === 'walk' || init.entered, info, total: Math.round(total), reached, sEnd: Math.round(sEnd), latEnd: Math.round(latEnd), maxLat: Math.round(log.maxLat), inBuilding: log.inBuilding, stepOut: !!spot, stall: +log.maxAlongStall.toFixed(2), stallAt: log.stallAt, simTaken: +simTaken.toFixed(1), coveredShare: +(log.covered / Math.max(1, log.steps)).toFixed(2), minAlpha: +log.minAlpha.toFixed(2), minAlphaKinds: log.minAlphaKinds, maxTint: +log.maxTint.toFixed(2), alphaAfter: +alphaAfter.toFixed(2), fps, roofPx, traffic, vehicleHp: vehicle ? vehicle.hp ?? null : null, mid: shotMid, start: pts[0], end: pts[pts.length - 1] };
};

async function runCity(city, routes) {
  const t = await openGame({ shotsDir: SHOTS });
  const { page, G, check, press, wait } = t;
  await wait(1500);
  if (city === 'oslo') { await press('ArrowRight'); await wait(300); }
  await press('Enter'); await wait(600);
  await press('Enter'); await wait(600);
  for (let i = 0; i < 3; i++) await press('ArrowDown', 60);
  await press('Enter');
  await t.waitForGame();
  await t.waitSim(2);
  await G(() => { window.__camZoom = 0.9; });
  // screenshot hook usable from inside the page run (name prefix set per route)
  let prefix = '';
  await page.exposeFunction('__shotNode', async (name) => { await t.shot(`${prefix}-${name}`); });
  await G(() => { window.__shot = (n) => window.__shotNode(n); });
  const map = await G(() => { const w = window.__game.scene.getScene('Game').world; return { city: w.map.city, passages: w.passages.length, covered: w.passageBuildings.size, tunnels: w.map.roads.filter((f) => f[2] & 2).length }; });
  check(`${city}: map has passages and tunnels`, map.city === city && map.passages > 100 && map.tunnels > 10, map);
  for (const spec of routes) {
    prefix = `${city}-${spec.id}`;
    await G((z) => { window.__camZoom = z; }, spec.shot || 0.9);
    let res = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      // before shot: where the route starts (outside)
      res = await page.evaluate(RUN, { spec, shots: SHOTS });
      if (res.reached && res.stall < 3) break;
      console.log(`  (retry ${spec.id}: reached=${res.reached} stall=${res.stall})`);
      await wait(500);
    }
    console.log(`  ${spec.id}: ${spec.note}\n    ${JSON.stringify(res)}`);
    const walk = spec.mode === 'walk';
    check(`${prefix}: player is in the vehicle at the start`, res.entered, res.init);
    check(`${prefix}: reaches the far side`, res.reached && res.sEnd > res.total - 6, { sEnd: res.sEnd, total: res.total });
    check(`${prefix}: no collision stop`, res.stall < 3, { stall: res.stall });
    check(`${prefix}: never inside solid building`, res.inBuilding === 0, { steps: res.inBuilding });
    if (walk) check(`${prefix}: stays in the corridor`, res.maxLat < Math.max(res.info.hw || 0, 20) * 1.6 + 16, { maxLat: res.maxLat, hw: res.info.hw });
    if (res.info.deck) {
      // bridge road over a footprint: not 'covered' (no fade needed), the road is visible because the roof is cut out above it
      check(`${prefix}: road visible (roof cut out above the deck, solid elsewhere)`, res.roofPx && res.roofPx.cutAlpha === 0 && res.roofPx.solidAlpha >= 250, res.roofPx);
    } else {
      check(`${prefix}: roof / cover turns see-through under it, opaque after`, res.minAlpha <= 0.5 && res.alphaAfter >= 0.95, { minAlpha: res.minAlpha, alphaAfter: res.alphaAfter, kinds: res.minAlphaKinds });
      check(`${prefix}: player counted as covered`, res.coveredShare > 0.15, { share: res.coveredShare });
      if (res.roofPx) check(`${prefix}: roof is solid (opaque) when nobody is under it`, res.roofPx.solidAlpha >= 250, res.roofPx);
    }
    if (spec.traffic !== undefined) {
      if (spec.traffic > 0) check(`${prefix}: AI traffic passes through (>= ${spec.traffic} end-to-end in ${res.traffic?.simSeconds}s)`, res.traffic && res.traffic.traversals >= spec.traffic, res.traffic);
      else console.log(`  (info) ${prefix}: AI traversals in ${res.traffic?.simSeconds}s: ${res.traffic?.traversals} (side ramp, no minimum)`);
      check(`${prefix}: no AI car stuck at the passage`, res.traffic && res.traffic.stuckCars === 0, res.traffic);
    }
    if (spec.via === 'passage') check(`${prefix}: rest of the building stays solid`, res.info.solidShare >= 0.95, { share: res.info.solidShare, n: res.info.solidSamples });
    if (spec.via === 'tunnel') check(`${prefix}: tunnel tint fades in`, res.maxTint > 0.1, { maxTint: res.maxTint });
    check(`${prefix}: fps >= 80`, res.fps >= 80, { fps: res.fps });
    // before / entrance / exit shots (outside the cover, full roof)
    await G(([x, y]) => { const p = window.__game.scene.getScene('Game').player; const o = p.vehicle || p; o.x = x; o.y = y; if (p.vehicle) { p.vehicle.vx = 0; p.vehicle.vy = 0; } }, res.start);
    await t.waitSim(2);
    await t.shot(`${prefix}-entrance`);
    if (await G(() => !!window.__game.scene.getScene('Game').player.vehicle)) await G(() => { const p = window.__game.scene.getScene('Game').player; p.exitVehicle(); });
  }
  const errs = t.errors.length;
  const code = t.finish();
  await t.close();
  return { code, errs };
}

let rc = 0;
for (const [city, all] of Object.entries(ROUTES)) {
  const routes = process.env.ONLY ? all.filter((r) => process.env.ONLY.split(',').includes(r.id)) : all;
  if (!routes.length) continue;
  const r = await runCity(city, routes);
  rc = rc || r.code;
}
process.exit(rc);
