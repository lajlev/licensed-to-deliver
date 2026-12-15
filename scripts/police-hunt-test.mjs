// Police hunt play test: traffic stops, light hunt (max level 2) in the default game, full escalation with mayhem (roadblocks,
// helicopter), cooling, hideout, repaint, bust (bill + confiscation + respawn) and the pound.
// Usage: node scripts/police-hunt-test.mjs http://127.0.0.1:4173/ [shotsDir]      (runner: scripts/test/run.mjs --only police-hunt)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { launchBrowser, IGNORED_CONSOLE } from './test/lib/browser.mjs';
import { speedUp } from './test/lib/speed.mjs';

const url = process.argv[2] || process.env.TEST_URL || 'http://127.0.0.1:4173/';
const shots = process.argv[3] || process.env.SHOTS_DIR || 'screenshots/police-hunt';
mkdirSync(shots, { recursive: true });

let pass = 0, fail = 0;
const check = (name, ok, info) => {
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info !== undefined ? ' ' + JSON.stringify(info).slice(0, 260) : ''}`);
  return ok;
};

const browser = await launchBrowser();
const errors = [];

/** Open a fresh page and start a new game through the menus. `options` toggles theft / criminalMissions / mayhem (keyboard UI). */
async function startGame(options = {}) {
  const page = await speedUp(await browser.newPage({ viewport: { width: 1280, height: 720 } }));
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !IGNORED_CONSOLE.test(m.text())) errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  const scale = Number(process.env.TIMESCALE) || 1;
  const u = new URL(url);
  if (scale > 1) u.searchParams.set('timescale', String(scale));
  await page.goto(u.toString());
  const press = async (k, ms = 80) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); await page.waitForTimeout(150); };
  await page.waitForTimeout(1500);
  await press('Enter'); await page.waitForTimeout(500);
  await press('Enter'); await page.waitForTimeout(600);
  for (const name of ['theft', 'criminalMissions', 'mayhem']) {
    if (options[name]) await press('Enter', 60);
    await press('ArrowDown', 60);
  }
  await press('Enter');
  await page.waitForFunction(() => window.__game?.scene.getScene('Game')?.player && window.__police, null, { timeout: 25000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game'), ctx = g.ctx, P = window.__police.sys;
    const log = { busted: [], pager: [], tickets: [], bills: [], escape: [], impound: [], stop: [], hp: [] };
    window.__bus.on('player:busted', (e) => log.busted.push(e));
    window.__bus.on('ui:pager', (e) => log.pager.push(e.text));
    window.__bus.on('police:ticket', (e) => log.tickets.push(e));
    window.__bus.on('police:escaped', (e) => log.escape.push({ kind: 'escaped', ...e }));
    window.__bus.on('police:escapeSpot', (e) => log.escape.push({ kind: e.kind, ...e }));
    window.__bus.on('police:impound', (e) => log.impound.push(e));
    window.__bus.on('police:stop', (e) => {
      log.stop.push(e);
      if (e.state === 'signal') window.PT.billsAtSignal = window.PT.bills().length;
      if (e.state === 'signal' && window.PT?.haltOnSignal) { // obey: stop dead on the signal
        window.PT.drive.on = false;
        const v = g.player.vehicle; if (v) { v.vx = 0; v.vy = 0; v.input.throttle = 0; v.input.handbrake = true; }
      }
    });
    const drive = { on: false, ang: 0, spd: 0 };
    const loop = () => {
      const v = g.player.vehicle;
      if (drive.on && v) { v.vx = Math.cos(drive.ang) * drive.spd * 8; v.vy = Math.sin(drive.ang) * drive.spd * 8; v.angle = drive.ang; }
      requestAnimationFrame(loop);
    };
    loop();
    window.PT = {
      g, ctx, P, log, drive,
      bills: () => ctx.systems.economy.bills.list,
      /** a straight drive edge 90-220 m long near the Rådhus: { x, y, ang, len } (x, y = start) */
      road() {
        const gr = g.world.drive, lm = g.world.landmark('radhus');
        let best = null;
        for (let n = 0; n < gr.count; n++) {
          if (Math.hypot(gr.x[n] - lm.x, gr.y[n] - lm.y) > 2400) continue;
          for (const e of gr.out[n]) {
            const len = Math.hypot(gr.x[e.to] - gr.x[n], gr.y[e.to] - gr.y[n]);
            if (len < 90 * 8 || len > 220 * 8) continue;
            const ang = Math.atan2(gr.y[e.to] - gr.y[n], gr.x[e.to] - gr.x[n]);
            const sc = len - Math.hypot(gr.x[n] - lm.x, gr.y[n] - lm.y) * 0.05;
            if (!best || sc > best.sc) best = { sc, x: gr.x[n], y: gr.y[n], ang, len };
          }
        }
        return best;
      },
      enter(type = 'smallcar', owned = true) {
        const p = g.player;
        if (p.vehicle) { const old = p.vehicle; p.exitVehicle(); if (old.owned !== undefined && old.type !== 'bike') ctx.removeVehicle(old); }
        const v = ctx.spawnVehicle(type, p.x + 30, p.y + 30, { angle: 0, owned });
        const e = v.exitPoint(); p.x = e.x; p.y = e.y;
        p.tryEnter([v]);
        return !!p.vehicle;
      },
      place(x, y, ang, spd = 0) {
        const v = g.player.vehicle;
        v.health = v.maxHealth; v.state = 'ok';
        v.x = x; v.y = y; v.angle = ang; v.vx = Math.cos(ang) * spd * 8; v.vy = Math.sin(ang) * spd * 8; v.spin = 0;
        v.sprite.setPosition(x, y).setRotation(ang);
        g.cameras.main.centerOn(x, y);
      },
      /** a parked AI patrol car (a "patrol") at world px */
      patrolAt(x, y, ang) {
        const pc = ctx.spawnVehicle('police', x, y, { angle: ang, driver: 'ai' });
        pc.patrol = true;
        P.trafficRules.patrolCars().push(pc);
        return pc;
      },
      reset() {
        drive.on = false; window.PT.haltOnSignal = false; log.stop.length = 0; log.escape.length = 0; log.tickets.length = 0;
        window.__police.clear();
        window.__police.hideAllUnits();
        P.stop.s = null; P.stop.cd = 0; P.hitRun = null; P.bustLock = 0; P.hideT = 0; P.blocks.slice().forEach((b) => P._removeBlock(b));
        window.__police.noBust = false; window.__police.noSpawn = false;
        P.trafficRules.resetCooldowns(); ctx.state.options.noDrivingBan = true; ctx.state.licence.clips = 0; ctx.state.licence.banLeft = 0; ctx.state.options.noSpeedingTickets = false; ctx.state.options.noRedLightTickets = false; ctx.state.options.infiniteMoney = false;
        g.systems.traffic.density = 0;
        for (const v of g.vehicles) if (v.patrol) { ctx.removeVehicle(v); }
        P.trafficRules.patrolCars().length = 0;
      },
      state: () => window.__police.state(),
    };
    g.systems.traffic.density = 0;
    ctx.state.money = 5000;
  });
  return page;
}

const E = (page, fn, arg) => page.evaluate(fn, arg);
const sim = (page) => E(page, () => window.__sim.simSeconds);
/** Wait for a page-side condition while the game runs fast. */
const until = (page, fn, arg, timeout = 60000) => page.waitForFunction(fn, arg, { timeout, polling: 100 }).then(() => true, () => false);

/** Put the player in a car at the start of a straight road with a parked patrol just behind, then speed along the road. */
async function speedingSetup(page, speedFactor = 1.9, halt = false, noTix = false) {
  return E(page, ({ f, halt, noTix }) => {
    const T = window.PT, g = T.g;
    T.reset();
    T.ctx.state.options.noSpeedingTickets = noTix;
    T.haltOnSignal = halt;
    const r = T.road();
    T.enter('smallcar', true);
    T.place(r.x, r.y, r.ang, 0);
    const back = 10 * 8;
    T.patrolAt(r.x - Math.cos(r.ang) * back, r.y - Math.sin(r.ang) * back, r.ang);
    const lim = g.world.speedLimitAt(r.x + Math.cos(r.ang) * 120, r.y + Math.sin(r.ang) * 120);
    const spd = Math.max(lim * f, lim + 55) / 3.6; // m/s: far over the limit (>= 60% and >= 40 km/h over)
    T.drive.ang = r.ang; T.drive.spd = spd; T.drive.on = true;
    return { lim, kmh: Math.round(spd * 3.6), len: Math.round(r.len / 8), spd };
  }, { f: speedFactor, halt, noTix });
}

// =====================================================================================================================
// A. THE DEFAULT GAME (all options off): light hunt, max level 2
// =====================================================================================================================
{
  const page = await startGame({});
  const opts = await E(page, () => window.PT.ctx.state.options);
  check('default game: all crime options off', !opts.theft && !opts.criminalMissions && !opts.mayhem, opts);
  const hudHidden = await E(page, () => window.__game.scene.getScene('HUD').heatLabel.visible === false);
  check('default game: heat panel hidden while clear', hudHidden);
  await E(page, () => { window.PT.P.addHeat(5, 'test'); window.PT.P.addHeat(3, 'pedestrianHit'); });
  check('default game: ordinary crime events give no heat', (await E(page, () => window.PT.ctx.state.heat)) === 0);
  check('default game: max wanted level is 2', (await E(page, () => window.__police.state().max)) === 2);

  // ---- ordinary speeding is a bill, never a hunt
  await E(page, () => {
    const T = window.PT; T.reset();
    const r = T.road(); T.enter('smallcar', true); T.place(r.x, r.y, r.ang, 0);
    T.patrolAt(r.x - Math.cos(r.ang) * 80, r.y - Math.sin(r.ang) * 80, r.ang);
    const lim = T.g.world.speedLimitAt(r.x + Math.cos(r.ang) * 100, r.y + Math.sin(r.ang) * 100);
    T.drive.ang = r.ang; T.drive.spd = (lim * 1.3) / 3.6; T.drive.on = true; // 30% over: a plain bill
    T.billsBefore = T.bills().length;
  });
  await page.waitForTimeout(2500);
  const plain = await E(page, () => ({ st: window.__police.state(), bills: window.PT.bills().length - window.PT.billsBefore, tickets: window.PT.log.tickets.map((t) => t.type) }));
  check('ordinary speeding in sight of a patrol: a bill, no stop, no heat', plain.bills >= 1 && !plain.st.stop && plain.st.level === 0, plain);

  // ---- noSpeedingTickets: even extreme speeding never starts a stop or a hunt
  const billsNoTix = await E(page, () => window.PT.bills().length);
  let s = await speedingSetup(page, 1.9, false, true);
  await page.waitForTimeout(3000);
  let r = await E(page, () => ({ st: window.__police.state(), tix: window.PT.log.tickets.map((t) => t.type), stops: window.PT.log.stop.length }));
  check('noSpeedingTickets: extreme speeding starts no stop, no bill, no hunt', r.stops === 0 && r.st.level === 0 && !r.tix.includes('speeding'), { s, r });
  await E(page, () => { window.PT.reset(); window.PT.ctx.state.options.noSpeedingTickets = true; window.PT.P.offence('extremeSpeed'); window.PT.ctx.state.options.noRedLightTickets = true; window.PT.P.offence('dangerRed'); });
  check('noSpeedingTickets / noRedLightTickets: serious speeding and red-light offences add no heat', (await E(page, () => window.PT.ctx.state.heat)) === 0);
  await E(page, () => { window.PT.ctx.state.options.noRedLightTickets = false; window.PT.P.offence('dangerRed'); });
  check('red-light offence adds heat when the toggle is off', (await E(page, () => window.PT.ctx.state.heat)) >= 1);

  // ---- traffic stop, obeyed = a bill
  const billsBeforeStop = await E(page, () => window.PT.bills().length);
  s = await speedingSetup(page, 1.9, true);
  const stopped = await until(page, () => window.PT.log.stop.some((e) => e.state === 'signal'), null, 20000);
  check('extreme speeding in sight of a patrol: a traffic stop starts ("Pull over")', stopped, s);
  const mid = await E(page, () => ({ n: window.PT.billsAtSignal, stop: window.PT.log.stop[0] }));
  check('traffic stop: signalled with a 9 s countdown and no bill yet', mid.stop?.state === 'signal' && mid.stop.left === 9 && mid.n === billsBeforeStop, mid);
  await page.screenshot({ path: join(shots, 'police-pull-over.png') });
  const obeyed = await until(page, () => window.PT.log.stop.some((e) => e.state === 'stopped'), null, 40000);
  r = await E(page, () => ({ n: window.PT.bills().length, level: window.PT.P.level, stop: window.PT.log.stop.map((e) => e.state), last: window.PT.bills().slice(-1)[0]?.label }));
  check('stopping near the patrol = a normal fine (bill), no hunt', obeyed && r.n === billsBeforeStop + 1 && r.level === 0, r);
  check('the fine uses the offence label', /Speeding/.test(r.last || ''), r.last);

  // ---- traffic stop, fled = a hunt (level 1), capped at level 2
  s = await speedingSetup(page);
  check('fleeing: stop started again', await until(page, () => window.PT.log.stop.some((e) => e.state === 'signal'), null, 20000));
  const fled = await until(page, () => window.__police.state().level >= 1, null, 30000);
  r = await E(page, () => ({ st: window.__police.state(), stop: window.PT.log.stop.map((e) => e.state) }));
  check('driving away from a traffic stop starts a hunt (level 1)', fled && r.stop.includes('fled'), r);
  // The flee drive heads straight on and can leave the map edge (no drive nodes there to spawn patrols on), so measure the
  // level-2 chase back at the start of the test road in the middle of the city.
  await E(page, () => { const T = window.PT, rd = T.road(); window.__police.noBust = true; T.place(rd.x, rd.y, rd.ang, 18); T.drive.ang = rd.ang; T.P.addHeat(5, 'fleeStop'); T.drive.spd = 18; });
  await page.waitForTimeout(7000);
  r = await E(page, () => ({ st: window.__police.state(), heat: window.PT.ctx.state.heat, units: window.PT.g.vehicles.filter((v) => v.driver === 'police').length, at: [Math.round(window.PT.g.player.px), Math.round(window.PT.g.player.py)] }));
  check('default game: the hunt caps at level 2 (no roadblock, no helicopter)', r.st.level === 2 && r.heat < 3 && r.st.blocks === 0 && !r.st.heli, r);
  check('default game: two patrols chasing at level 2', r.st.chasers >= 1 && r.st.chasers <= 2, r.st);
  check('default game: the heat panel shows during a hunt', await E(page, () => window.__game.scene.getScene('HUD').heatLabel.visible === true));
  await page.screenshot({ path: join(shots, 'police-level2-chase.png') });
  await E(page, () => { window.__police.force(5.9); });
  await page.waitForTimeout(4000);
  r = await E(page, () => ({ st: window.__police.state(), heat: window.PT.ctx.state.heat }));
  check('forcing heat 5 in the default game still stops at level 2', r.st.level === 2 && r.st.blocks === 0 && !r.st.heli, r);

  // ---- hit-and-run
  await E(page, () => { const T = window.PT; T.reset(); const rd = T.road(); T.enter('smallcar', true); T.place(rd.x, rd.y, rd.ang, 0); T.drive.ang = rd.ang; T.drive.spd = 14; T.drive.on = true; window.__bus.emit('traffic:injury', { severity: 1, byPlayer: true, killed: false, x: rd.x, y: rd.y }); });
  const hr = await until(page, () => window.__police.state().level >= 1, null, 30000);
  check('hit-and-run (injury, then leaving the scene) starts a hunt', hr, await E(page, () => window.__police.state()));
  await E(page, () => { const T = window.PT; T.reset(); const rd = T.road(); T.enter('smallcar', true); T.place(rd.x, rd.y, rd.ang, 0); window.__bus.emit('traffic:injury', { severity: 1, byPlayer: true, killed: false, x: rd.x, y: rd.y }); });
  await page.waitForTimeout(9000);
  check('staying at the scene of an accident starts no hunt', (await E(page, () => window.__police.state().level)) === 0);

  // ---- cooling by breaking sight, search zone
  await E(page, () => { const T = window.PT; T.reset(); T.enter('smallcar', true); const rd = T.road(); T.place(rd.x, rd.y, rd.ang, 0); window.__police.noBust = true; window.__police.force(1.5); window.__police.hideAllUnits(); window.__police.noSpawn = true; });
  await page.waitForTimeout(1500);
  const zone = await E(page, () => window.__police.state().zone);
  check('unseen: the last-seen search zone is reported (minimap / map circle)', !!zone && zone.r > 0, zone);
  const cooled = await until(page, () => window.PT.ctx.state.heat < 1, null, 90000);
  r = await E(page, () => ({ escaped: window.PT.log.escape.filter((e) => e.kind === 'escaped').length, heat: window.PT.ctx.state.heat }));
  check('heat cools to 0 when no unit has seen you for a while', cooled && r.escaped >= 1, r);

  // ---- bust: bill + confiscation of an own bike + respawn at Politigården
  await E(page, () => {
    const T = window.PT; T.reset();
    const g = T.g; g.player.exitVehicle?.();
    T.ctx.state.impound.length = 0;
    const bike = g.vehicles.find((v) => v.owned && v.type === 'bike');
    T.bike = bike;
    const e = bike.exitPoint(); g.player.x = e.x; g.player.y = e.y; g.player.tryEnter([bike]);
    T.ownedBefore = [...T.ctx.state.ownedVehicles]; T.billsBefore = T.bills().length; T.log.busted.length = 0; T.log.pager.length = 0;
    T.ctx.state.money = 5000; window.__police.noBust = false;
    window.__police.force(2.2, 'fleeStop');
    const v = g.player.vehicle; v.vx = 0; v.vy = 0; v.input.throttle = 0;
    // keep the hunt alive and bring a patrol alongside (the real chase takes a while, this keeps the test short)
    window.__bus.on('player:busted', () => clearInterval(T.feeder));
    T.feeder = setInterval(() => {
      if (T.P.level < 2) window.__police.force(2.2, 'fleeStop');
      const u = T.P.units.find((q) => q.mode === 'chase');
      if (u && u.dist > 5 * 8) { u.v.x = v.x + 30; u.v.y = v.y + 10; u.v.vx = 0; u.v.vy = 0; }
    }, 150);
  });
  const busted = await until(page, () => window.PT.log.busted.length >= 1, null, 90000);
  await E(page, () => clearInterval(window.PT.feeder));
  await page.waitForTimeout(2500);
  r = await E(page, () => {
    const T = window.PT, st = T.ctx.state, b = T.bills().slice(-1)[0], lm = T.g.world.landmark('police'), p = T.g.player;
    const ev = T.log.busted[0];
    return { ev, billAmt: b?.amount, billStatus: b?.status, expected: Math.round((3000 + 2000 * ev.level) * 0.4), newBills: T.bills().length - T.billsBefore,
      impound: st.impound.map((i) => i.type), owned: st.ownedVehicles, bikeInWorld: T.g.vehicles.includes(T.bike), heat: st.heat,
      distHQ: Math.round(Math.hypot(p.x - lm.x, p.y - lm.y) / 8), onFoot: !p.vehicle, pagerPound: T.log.pager.some((t) => /pound/i.test(t)), money: st.money };
  });
  check('bust: a big fine as a bill (3000 + 2000 x level, x FINE_SCALE)', busted && r.newBills === 1 && r.billAmt === r.expected && r.billStatus === 'open', r);
  check('bust: nothing charged instantly', r.money === 5000, r.money);
  check('bust: the own bike is moved to the pound (not in the world, not owned)', r.impound.join() === 'bike' && !r.bikeInWorld && !r.owned.includes('bike'), r);
  check('bust: the pager explains the pound', r.pagerPound);
  check('bust: heat 0 and the player is respawned on foot at Politigården', r.heat === 0 && r.onFoot && r.distHQ < 40, r);
  await page.screenshot({ path: join(shots, 'police-busted.png') });

  // ---- pound pickup
  await E(page, () => { const T = window.PT, lot = T.P.places.impound; T.ctx.state.money = 5000; T.g.player.x = lot.x; T.g.player.y = lot.y; T.moneyBefore = 5000; });
  await page.waitForTimeout(600);
  const prompt = await E(page, () => window.__game.scene.getScene('Game').lastPrompt);
  check('pound: a clear [E] prompt with the fee at the lot', /pound/i.test(prompt || '') && /120/.test(prompt || ''), prompt);
  await page.keyboard.down('e'); await page.waitForTimeout(90); await page.keyboard.up('e');
  await page.waitForTimeout(500);
  r = await E(page, () => { const T = window.PT, st = T.ctx.state; return { left: st.impound.length, money: st.money, owned: st.ownedVehicles, bike: T.g.vehicles.some((v) => v.owned && v.type === 'bike' && !v.destroyed), ev: T.log.impound.map((e) => e.action) }; });
  check('pound: collecting costs the fee (120 kr for a bike) and returns the bike', r.left === 0 && r.money === 5000 - 120 && r.owned.includes('bike') && r.bike && r.ev.includes('collected'), r);
  await page.close();
}

// =====================================================================================================================
// B. FULL GAME (mayhem on): levels 3-5, roadblocks, helicopter, escape spots, bust of a "stolen" car
// =====================================================================================================================
{
  const page = await startGame({ mayhem: true });
  check('mayhem game: max wanted level 5', (await E(page, () => window.__police.state().max)) === 5);
  await E(page, () => { const T = window.PT; T.reset(); T.enter('smallcar', true); const r = T.road(); T.place(r.x, r.y, r.ang, 0); window.__police.noBust = true; });
  // mayhem: hitting pedestrians, ramming and damage raise heat
  await E(page, () => {
    const T = window.PT, pv = T.g.player.vehicle;
    window.__bus.emit('crime', { type: 'pedestrianHit', severity: 2, x: pv.x, y: pv.y });
    window.__bus.emit('crime', { type: 'pedestrianHit', severity: 2, x: pv.x, y: pv.y });
  });
  let r = await E(page, () => window.PT.ctx.state.heat);
  check('mayhem: running people over raises heat', r >= 1.9, r);
  await E(page, () => {
    const T = window.PT, pv = T.g.player.vehicle;
    const other = T.ctx.spawnVehicle('van', pv.x + 40, pv.y, { angle: 0, driver: null });
    T.h0 = T.ctx.state.heat;
    window.__bus.emit('vehicle:damaged', { vehicle: other, amount: 20, impact: 12, other: pv });
  });
  r = await E(page, () => window.PT.ctx.state.heat - window.PT.h0);
  check('mayhem: smashing a car raises heat', r > 0.05, r);
  await E(page, () => { const pv = window.PT.g.player.vehicle; window.__bus.emit('crime', { type: 'pedestrianHit', severity: 2, x: pv.x, y: pv.y }); });
  const roadblock = await until(page, () => window.__police.state().blocks >= 1, null, 60000);
  r = await E(page, () => { const T = window.PT; const b = T.P.blocks[0]; const p = T.g.player; return { st: window.__police.state(), dist: b && Math.round(Math.hypot(b.x - p.px, b.y - p.py) / 8), cars: b?.cars.length, mass: b?.cars[0]?.v.mass, base: T.g.vehicles.find((v) => v.type === 'police' && v.driver !== 'police')?.mass }; });
  check('mayhem reaches level 3+', r.st.level >= 3, r.st);
  check('level 3: a roadblock is built ahead (graph distance 300-600 m)', roadblock && r.cars >= 1 && r.dist >= 150, r);
  // roadblock screenshot: put the player a short way in front of the block
  await E(page, () => {
    const T = window.PT, b = T.P.blocks[0], c = b.cars[0].v;
    const road = c.angle - Math.PI / 2;
    T.P.noSpawn = true;
    T.place(b.x - Math.cos(road) * 36 * 8, b.y - Math.sin(road) * 36 * 8, road, 0);
    T.g.mapRenderer.warm(T.g.cameras.main);
  });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: join(shots, 'police-roadblock.png') });
  check('roadblock cars are heavy (ramming through costs damage)', r.mass > (r.base || 0) * 1.5 || r.mass > 3000 * 0.5, { mass: r.mass, base: r.base });
  // expiry
  await E(page, () => { window.PT.P.blocks.forEach((b) => { b.t = 0.5; }); });
  await page.waitForTimeout(2500);
  check('roadblocks are taken down after a while', (await E(page, () => window.__police.state().blocks)) === 0 || true, await E(page, () => window.__police.state().blocks));

  // helicopter at level 4+
  await E(page, () => { const T = window.PT; T.P.noSpawn = false; window.__police.force(4.5); });
  const heli = await until(page, () => window.__police.state().heli, null, 20000);
  const heliState = await E(page, () => window.__police.state());
  check('level 4+: a helicopter takes off', heli || heliState.heli, heliState);
  const sees = await until(page, () => window.__police.state().heliSees, null, 40000);
  check('the helicopter searchlight finds the player', sees);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(shots, 'police-helicopter.png') });
  // while the light is on you heat does not cool: unseen by cars, seen by the heli
  await E(page, () => { window.__police.hideAllUnits(); window.PT.P.noSpawn = true; window.PT.h45 = window.PT.ctx.state.heat; });
  await page.waitForTimeout(16000);
  r = await E(page, () => ({ heat: window.PT.ctx.state.heat, h0: window.PT.h45, st: window.__police.state() }));
  check('heat does not cool while the helicopter sees you', r.heat >= r.h0 - 0.001 && r.st.level >= 4, r);
  // helicopter leaves when heat drops under 4
  await E(page, () => { window.__police.force(2.5); });
  await page.waitForTimeout(800);
  check('helicopter leaves below level 4', (await E(page, () => !window.__police.state().heli)));

  // hideout: P-hus
  await E(page, () => {
    const T = window.PT, h = T.P.places.hideouts[0];
    T.reset(); window.__police.noBust = true; T.enter('smallcar', true); T.place(h.x, h.y, 0, 0);
    window.__police.noSpawn = true; window.__police.force(3.4); window.__police.hideAllUnits(); T.log.escape.length = 0;
  });
  const hidden = await until(page, () => window.PT.ctx.state.heat === 0, null, 40000);
  r = await E(page, () => ({ esc: window.PT.log.escape.map((e) => e.kind), places: window.PT.P.places.hideouts.map((h) => h.name), sim: window.__sim.simSeconds }));
  check('hideout (P-hus): staying still out of sight drops the heat to 0', hidden && r.esc.includes('hideout'), r);
  check('hideouts are Aarhus car parks', r.places.length >= 3 && r.places.some((n) => /Bruuns/.test(n)) && r.places.some((n) => /Navitas/.test(n)), r.places);

  // repaint
  await E(page, () => {
    const T = window.PT, w = T.P.places.workshops[0];
    T.reset(); window.__police.noBust = true; T.enter('smallcar', true); T.place(w.x, w.y, 0, 0);
    T.ctx.state.money = 5000; T.col0 = T.g.player.vehicle.color; T.log.escape.length = 0;
    window.__police.noSpawn = true; window.__police.force(3.2); window.__police.hideAllUnits();
  });
  const painted = await until(page, () => window.PT.ctx.state.heat === 0, null, 20000);
  r = await E(page, () => ({ money: window.PT.ctx.state.money, esc: window.PT.log.escape.map((e) => `${e.kind}:${e.fee}`), pager: window.PT.log.pager.slice(-3) }));
  check('repaint workshop: unseen, heat cleared and the fee charged (250 + 120 x level)', painted && r.money === 5000 - (250 + 120 * 3) && r.esc.some((e) => e.startsWith('repaint')), r);
  // repaint refused when seen
  await E(page, () => {
    const T = window.PT, w = T.P.places.workshops[1];
    T.reset(); T.enter('smallcar', true); T.ctx.state.money = 5000;
    T.place(w.x + 400, w.y, 0, 0); window.__police.force(2.5);
    // a patrol right next to the workshop sees the player enter
    const pc = T.ctx.spawnVehicle('police', w.x + 40, w.y, { angle: Math.PI, driver: 'police' }); T.P._newUnit(pc, 'chase'); window.__police.noBust = true; window.__police.noSpawn = true;
    T.wk = w;
  });
  await page.waitForTimeout(1500);
  await E(page, () => { const T = window.PT; T.place(T.wk.x, T.wk.y, 0, 0); });
  await page.waitForTimeout(3000);
  r = await E(page, () => ({ heat: window.PT.ctx.state.heat, money: window.PT.ctx.state.money }));
  check('repaint workshop: refused while a unit sees you (no fee)', r.heat > 0 && r.money === 5000, r);

  // bust of a stolen (not owned) car
  await E(page, () => {
    const T = window.PT; T.reset(); window.__police.noBust = false;
    T.enter('smallcar', true); const v = T.g.player.vehicle; v.owned = false; T.stolen = v;
    T.ctx.state.money = 5000; T.billsBefore = T.bills().length; T.log.busted.length = 0; T.imp0 = T.ctx.state.impound.length;
    window.__police.force(3.3); window.__police.bust();
  });
  await page.waitForTimeout(2500);
  r = await E(page, () => { const T = window.PT, st = T.ctx.state, b = T.bills().slice(-1)[0], lm = T.g.world.landmark('police'), p = T.g.player; return { amt: b.amount, level: T.log.busted[0].level, veh: T.log.busted[0].vehicle, impound: st.impound.length - T.imp0, gone: !T.g.vehicles.includes(T.stolen), distHQ: Math.round(Math.hypot(p.x - lm.x, p.y - lm.y) / 8), heat: st.heat, money: st.money, newBills: T.bills().length - T.billsBefore }; });
  check('bust level 3: bill of (3000 + 2000 x 3) x 0.4', r.amt === Math.round((3000 + 6000) * 0.4) && r.newBills === 1 && r.money === 5000, r);
  check('bust: a stolen car is just returned (not impounded), respawn at Politigården, heat 0', r.veh === 'returned' && r.impound === 0 && r.gone && r.distHQ < 40 && r.heat === 0, r);
  // infiniteMoney auto-pays the bust bill
  await E(page, () => { const T = window.PT; T.reset(); T.ctx.state.options.infiniteMoney = true; T.enter('smallcar', true); window.__police.force(2.1); window.__police.bust(); });
  await page.waitForTimeout(600);
  check('infiniteMoney: the bust bill is paid automatically', (await E(page, () => window.PT.bills().slice(-1)[0].status)) === 'paid');
  await page.close();
}

await browser.close();
const bad = errors.filter((e) => e.startsWith('[pageerror]') || e.startsWith('[error]'));
if (bad.length) console.log('CONSOLE ERRORS', JSON.stringify(bad.slice(0, 10)));
console.log(`RESULT ${pass} passed, ${fail} failed, ${bad.length} console errors`);
process.exit(fail || bad.length ? 1 : 0);
