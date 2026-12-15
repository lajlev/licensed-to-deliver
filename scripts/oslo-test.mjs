// Oslo smoke: pick Oslo in the city select, start a realistic game, check the city data, ride the bike,
// accept and complete one courier order, take screenshots of the key areas, check fps and console errors.
// Usage: node scripts/oslo-test.mjs <url>   (SHOTS_DIR for screenshots, default screenshots/oslo)
import { openGame, stopAtCourierMarker, env } from './test/lib/game.mjs';

const t = await openGame({ shotsDir: env.shots('screenshots/oslo') });
const { page, G, check, press, wait } = t;
await wait(1500);
await t.shot('01-city-select');
await press('ArrowRight'); await wait(300);
await t.shot('01b-city-select-oslo');
await press('Enter'); await wait(600);
await t.shot('02-character');
await press('Enter'); await wait(600);
for (let i = 0; i < 3; i++) await press('ArrowDown', 60);
await press('Enter');
await t.waitForGame();
await t.waitSim(2);

const init = await G(() => {
  const g = window.__game.scene.getScene('Game'), s = g.ctx.state, h = g.world.home;
  return { city: s.cityId, map: g.world.map.city, home: h && { name: h.name, district: h.district, street: h.street }, bike: g.vehicles.some((v) => v.owned && v.type === 'bike'), lms: Object.keys(g.world.map.landmarks).length, routes: g.world.map.busRoutes.length };
});
check('Oslo map and state', init.city === 'oslo' && init.map === 'oslo', init);
check('home is the Grünerløkka basement', !!init.home && /Gr.nerl.kka/.test(init.home.name), init.home);
check('owns the city bike, landmarks and routes present', init.bike && init.lms > 25 && init.routes > 5, init);

// ride the bike
await G(() => { const g = window.__game.scene.getScene('Game'); const v = g.vehicles.find((v) => v.owned); const p = v.exitPoint(); g.player.x = p.x; g.player.y = p.y; });
await wait(300); await press('e', 90); await wait(400);
await page.keyboard.down('w'); await wait(2000);
const ride = await G(() => { const p = window.__game.scene.getScene('Game').player; return { bike: !!p.vehicle?.def.bike, speed: p.vehicle?.speedMps || 0 }; });
await page.keyboard.up('w');
check('ride the bike', ride.bike && ride.speed > 2, ride);

// courier order from the app
const m0 = await G(() => window.__game.scene.getScene('Game').ctx.state.money);
await press('j'); await wait(500); await press('1'); await wait(250);
await press('Enter'); await wait(600);
if (await G(() => window.__game.scene.isActive('JobApp'))) { await press('Escape'); await wait(300); }
const job = await G(() => { const j = window.__game.scene.getScene('Game').ctx.state.job; return j && { title: j.title, reward: j.reward, from: j.stages[0].name, to: j.stages[1]?.name }; });
check('courier order accepted', !!job, job);
if (job) {
  await stopAtCourierMarker(page, 0);
  await stopAtCourierMarker(page, 1);
  const st = await G(() => { const s = window.__game.scene.getScene('Game').ctx.state; return { money: s.money, deliveries: s.stats.deliveries, job: !!s.job }; });
  check('order delivered and paid', st.deliveries === 1 && st.money > m0 && !st.job, { delta: st.money - m0 });
}

// per-city content resolved from the Oslo profile
const prof = await G(() => {
  const g = window.__game.scene.getScene('Game'), w = g.world, c = g.ctx;
  const places = g.systems.police?.places || null;
  return { hubs: c.systems.missions.careers.courier.hubs.length, shop: c.systems.economy.items?.length, shopFirst: c.systems.economy.items?.[0]?.name, contacts: c.systems.missions.contacts?.length, impound: places?.impound?.name, hide: places?.hideouts?.map((h) => h.name) };
});
check('Oslo shop, hubs and contacts (no Aarhus fallbacks)', prof.hubs >= 4 && /Barcode/.test(prof.shopFirst || '') && prof.contacts >= 3, prof);

// screenshots of Oslo areas
const spots = { '10-operaen': 'operaen', '11-radhus-akerbrygge': 'radhus', '12-karljohan-stortinget': 'stortinget', '13-grunerlokka': 'grunerlokka', '14-oslos-barcode': 'barcodefood' };
await G(() => { window.__camZoom = 0.62; });
for (const [name, lm] of Object.entries(spots)) {
  const at = await G((lm) => { const g = window.__game.scene.getScene('Game'); const a = g.world.landmark(lm); const f = g.world.findFreeSpot(a.lx ?? a.x, a.ly ?? a.y); return f; }, lm);
  await t.teleport(at.x, at.y);
  await t.waitSim(5);
  await t.shot(name);
}
const fps = await G(() => Math.round(window.__capacityFps ? window.__capacityFps() : window.__game.loop.actualFps));
check('fps >= 80', fps >= 80, fps);
const code = t.finish();
await t.close();
process.exit(code);
