// Passages and tunnels: walk, ride and drive through gateways under buildings and through tunnels (Aarhus + Oslo).
// Checks per route: no collision stop, the actor ends on the far side, stays in the corridor, the covering roof / tunnel
// cover fades to see-through while the actor is under it and back to opaque afterwards; the rest of the building stays solid;
// frame cost stays >= 80 fps. Screenshots (outside / under / exit) go to SHOTS_DIR (default screenshots/passages).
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
    { id: 'car-festningstunnelen', seed: [13008, 26066], via: 'tunnel', maxLen: 600, mode: 'smallcar', note: 'Festningstunnelen (road tunnel under Akershus and the city)' },
  ],
};

// Runs inside the page: build the route, put the actor on it, steer along it with keys until the end, record what happened.
const RUN = async ({ spec, shots }) => {
  const g = window.__game.scene.getScene('Game'), { world, player, mapRenderer } = g, map = world.map;
  const sleepSim = (sec) => new Promise((res) => { const t0 = window.__sim.simSeconds; const tick = () => (window.__sim.simSeconds - t0 >= sec ? res() : setTimeout(tick, 15)); tick(); });
  // ---- route polyline
  let pts = [], info = {};
  if (spec.via === 'passage') {
    let best = null, bd = Infinity;
    world.passages.forEach((o, i) => {
      const p = o.pts; let L = 0;
      for (let k = 0; k + 3 < p.length; k += 2) L += Math.hypot(p[k + 2] - p[k], p[k + 3] - p[k + 1]);
      if (L < spec.minLen) return;
      const d = Math.hypot((p[0] + p[p.length - 2]) / 2 - spec.seed[0], (p[1] + p[p.length - 1]) / 2 - spec.seed[1]);
      if (d < bd) { bd = d; best = { o, i, L }; }
    });
    const p = best.o.pts;
    for (let k = 0; k < p.length; k += 2) pts.push([p[k], p[k + 1]]);
    // extend 70 px beyond both ends along the end tangents
    const ext = (a, b) => { const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1; return [a[0] + (dx / l) * 70, a[1] + (dy / l) * 70]; };
    pts.unshift(ext(pts[0], pts[1])); pts.push(ext(pts[pts.length - 1], pts[pts.length - 2]));
    info = { passage: best.i, building: best.o.bi, hw: best.o.hw, lengthM: Math.round(best.L / 8), dist: Math.round(bd) };
    // the rest of the footprint stays solid: sample the polygon interior away from every passage of this building
    const b = map.buildings[best.o.bi], ps = world.passages.filter((q) => q.bi === best.o.bi);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let k = 1; k < b.length; k += 2) { x0 = Math.min(x0, b[k]); x1 = Math.max(x1, b[k]); y0 = Math.min(y0, b[k + 1]); y1 = Math.max(y1, b[k + 1]); }
    let inside = 0, solid = 0;
    for (let y = y0; y < y1; y += 8) for (let x = x0; x < x1; x += 8) {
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
  if (player.vehicle) player.exitVehicle();
  const a0 = Math.atan2(pts[1][1] - pts[0][1], pts[1][0] - pts[0][0]);
  player.x = pts[0][0]; player.y = pts[0][1];
  let vehicle = null;
  if (spec.mode !== 'walk') {
    vehicle = g.spawnVehicle(spec.mode, pts[0][0], pts[0][1], { angle: a0, owned: true });
    player.tryEnter([vehicle]);
  }
  const actor = () => player.vehicle || player;
  await sleepSim(1.5); // let chunks bake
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
  // step out to open ground nearby (the route may end inside a long tunnel) and wait for the fade back in
  let spot = null;
  for (let r = 100; r <= 500 && !spot; r += 50) for (let k = 0; k < 16 && !spot; k++) {
    const x = a1.x + Math.cos((k * Math.PI) / 8) * r, y = a1.y + Math.sin((k * Math.PI) / 8) * r;
    if (!world.isCovered(x, y) && !world.isBuilding(x, y) && !world.isWater(x, y) && world.isRoad(x, y)) spot = { x, y };
  }
  if (spot) { const o = actor(); o.x = spot.x; o.y = spot.y; if (player.vehicle) { o.vx = 0; o.vy = 0; } }
  await new Promise((r) => setTimeout(r, 900)); // the fade runs in real time (visual), whatever the test speed-up
  const alphaAfter = Math.min(...ovIds().map((o) => o.alpha), 1);
  const fps = window.__capacityFps();
  const simTaken = window.__sim.simSeconds - sim0;
  player.update = origUpdate;
  return { info, total: Math.round(total), reached, sEnd: Math.round(sEnd), latEnd: Math.round(latEnd), maxLat: Math.round(log.maxLat), inBuilding: log.inBuilding, stepOut: !!spot, stall: +log.maxAlongStall.toFixed(2), stallAt: log.stallAt, simTaken: +simTaken.toFixed(1), coveredShare: +(log.covered / Math.max(1, log.steps)).toFixed(2), minAlpha: +log.minAlpha.toFixed(2), minAlphaKinds: log.minAlphaKinds, maxTint: +log.maxTint.toFixed(2), alphaAfter: +alphaAfter.toFixed(2), fps, vehicleHp: vehicle ? vehicle.hp ?? null : null, mid: shotMid, start: pts[0], end: pts[pts.length - 1] };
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
    check(`${prefix}: reaches the far side`, res.reached && res.sEnd > res.total - 6, { sEnd: res.sEnd, total: res.total });
    check(`${prefix}: no collision stop`, res.stall < 3, { stall: res.stall });
    check(`${prefix}: never inside solid building`, res.inBuilding === 0, { steps: res.inBuilding });
    if (walk) check(`${prefix}: stays in the corridor`, res.maxLat < Math.max(res.info.hw || 0, 20) * 1.6 + 16, { maxLat: res.maxLat, hw: res.info.hw });
    check(`${prefix}: roof / cover turns see-through under it, opaque after`, res.minAlpha <= 0.5 && res.alphaAfter >= 0.95, { minAlpha: res.minAlpha, alphaAfter: res.alphaAfter, kinds: res.minAlphaKinds });
    check(`${prefix}: player counted as covered`, res.coveredShare > 0.15, { share: res.coveredShare });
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
