# Licensed to Deliver — Architecture

Top-down open-city courier game. Phaser 3.80.1 + Vite 5. The map is built from OpenStreetMap data for central Aarhus. The default game is a realistic courier life with no crime; crime is opt-in (see **Realistic mode & options** below).

## Run and verify

```bash
npm install
npm run dev            # http://127.0.0.1:5173/
npm run build          # production build in dist/ (npm run preview serves it on :4173)
npm run check          # headless smoke test against the dev server (needs `npm run dev` running)
npm run check -- http://127.0.0.1:4173/   # smoke test the production build
```

`npm run check` (scripts/smoke-test.mjs) clicks through city and character select, enters a car, drives it, opens pause, writes screenshots to `screenshots/` and prints JSON with console errors, FPS and driving state. It exits non-zero on any page error or console error. It needs a Chromium: it finds Playwright's cached browsers in `~/Library/Caches/ms-playwright` or `~/.cache/ms-playwright`, or you can set `CHROME_PATH`.

**Testing.** `npm test` (quick check), `npm run test:changed` (plus the suites covering `git diff HEAD`) and `npm run test:all` (every full suite, before a deploy) run through `scripts/test/run.mjs`: one build, one `vite preview` per worker on ports 4301+, suites in parallel, results in `test-results/latest.json`. Suites and their `covers` globs live in `scripts/test/suites.mjs`.

Test speed mode (`src/core/timescale.js`): `?timescale=N` or `window.__setTimeScale(n)` multiplies simulation time. `GameScene.update` asks `planFrame(deltaMs)` for `n` fixed substeps of at most 0.025 s (at most 10 per frame) and steps the player, vehicles, collisions, audio and every system `n` times; camera, map and effects run once per frame with the total dt. Scale 1 is exactly the old single step of min(delta, 0.05). `this.time.timeScale` follows the effective ratio so `delayedCall`/`addEvent` timers keep pace. Game-logic timestamps and cooldowns (missions, traffic ram cooldown, player hit cooldown, the `time` argument of `update(dt, time)`) use `simNow()`, never `scene.time.now`; HUD/Pager/tween timing stays real-time. `window.__sim = { scale, effective, simSeconds, frames }` lets tests wait for simulated time (`waitSim`, `waitGameMinutes`). If the machine cannot keep up, the effective scale drops but waits on `__sim` stay correct.

**Definition of done for any change:** `npm run build` succeeds, `npm run check` reports `"errors": []`, and your system's feature works in a manual play test.

Debug handle: `window.__game` is the Phaser game. `__game.scene.getScene('Game')` exposes `.player`, `.vehicles`, `.world`, `.systems` and `.ctx`.

## Map pipeline

```bash
npm run fetch-map -- aarhus   # Overpass API -> data/aarhus/osm-raw.json (retries + mirrors, generic User-Agent)
npm run fetch-transport -- aarhus   # Overpass -> data/aarhus/osm-transport.json (bus stops + route relations, signals, taxi, vehicle shops)
npm run build-map -- aarhus   # raw (+ transport) -> public/maps/aarhus.json (about 2.1 MB)
node scripts/fetch-places.mjs aarhus   # optional: suburb/neighbourhood place nodes -> data/aarhus/osm-places.json (district seeds)
```

- `scripts/cities.mjs`: bounding box per city.
- `scripts/landmarks.mjs`: curated real places (ARoS, Dokk1, Rådhus, Domkirken, Den Gamle By, Godsbanen, Aarhus H, Salling, Bruuns Galleri, Aarhus Street Food, Train, Havnebad, Tivoli Friheden, Ceres Park, Latinerkvarteret, Aarhus Ø, the container harbour docks, the hospital, the police HQ, plus streets such as Mejlgade, Jægergårdsgade, Randersvej, Ringgaden, Åboulevarden and Strøget). Each one is matched by OSM name where possible; otherwise it uses approximate coordinates (the build log prints `osm`, `osm-street` or `approx`). It also has a blocklist of non-Danish chains, which are dropped from the POIs.
- Map JSON (all coordinates are integer **world px**, `scale` = 8 px per metre, origin at the north-west corner, y points down):
  - `roads: [kind, widthPx, flags, x0,y0,x1,y1…]`, where kind is an index into `roadKinds` (`major, tertiary, minor, service, pedestrian, footway, cycleway, busway`) and flags is a bit set: 1 bridge, 2 tunnel (`tunnel=yes|covered|culvert`), 4 building passage (`tunnel=building_passage`). Tunnel and passage ways are part of the roads and of the drive/walk/bike graphs (they used to be dropped)
  - `passages: [[widthPx, buildingIdx, x0,y0,x1,y1…]]` and `passageFlags: [int]` (parallel; bit 1 = **deck**): a road/path polyline (just before the facade to just after it) running through one footprint. Detected in `build-map.mjs` ("passages" section): every walkable/drivable way (not footbridges) is sampled every 1.5 m; a run inside one footprint counts when the way is tagged (`tunnel`, `building_passage`, `covered=yes`, `layer<0`, `indoor=yes`, `location=underground`: one sample is enough) or, untagged, spans >= 4 samples that are >= 1.25 m inside the footprint. **Deck** passages are drivable `bridge` roads whose centre line runs >= 12 m over a footprint (the building stands under the bridge: Galleri Oslo / the bus terminal under Nylandsveien, 5 in Oslo): the corridor is open ground but not "covered", and the roof is cut out above it. Aarhus: 484 passages through 282 buildings; Oslo: 822 through 326
  - `courtyards: [[buildingIdx, x0,y0,…]]`: inner rings of building multipolygon relations (Akershus slott, Nasjonalmuseet, ...): open ground inside a footprint (8 in Oslo, 3 in Aarhus). The World carves them out of the solid grid and gives them wall edges; the renderer erases them from the roof; passage detection ignores them
  - `buildings: [cls, x0,y0,…]` (cls 0 normal, 1 church, 2 public/culture, 3 industrial/commercial)
  - `water`, `sea`, `islands: [x0,y0,…]` polygons (the sea is built from coastline ways, closed along the bbox edge), `waterLines: [widthPx, x0,y0,…]`
  - `green: [kind, x0,y0,…]` (park, pitch, forest, cemetery, harbour)
  - `pois: [{ n, k, x, y, lx, ly }]`, where (x, y) is snapped to the nearest drive-graph node and (lx, ly) is the real location. `k` is one of cafe, food, bar, shop, culture, landmark, hotel, hospital, police or sport.
  - `landmarks: { id: { n, k, x, y, lx, ly, src } }`
  - `buildingMeta: [int]` parallel to `buildings`: kind (bits 0-3, see build-map.mjs), levels (bits 4-9), roof shape (bits 10-13); `buildingColours: {idx: rgb}` from roof:colour; `buildingNames`
  - `landmarkBuildings: { id: { sprite, mode: 'fit'|'swatch', label, lm, bi: [building idx], how } }` and `landmarkOverlays: [{ id, sprite, label, x, y, w, h, rot }]` (rooftop art, see public/art/landmarks/README.md)
  - `streets: [name]` (0 = none) and `roadStreet: [idx]` parallel to `roads`; `districts: [[name, x, y, reachBias]]` (weighted nearest seed)
  - `bikeLanes: [type, x0,y0,...]` (0 cycleway, 1 track, 2 lane, 3 shared) and `bike`: graph of cycle infrastructure (components >= 6 nodes)
  - `drive`, `walk`: graphs `{ n: [x0,y0,…], e: [a, b, oneway, widthPx, …] }` (only the largest connected component is kept). `drive.s` is a string with one base-36 char per drive edge: speed limit in km/h divided by 10
  - `busStops`, `busRoutes`, `trafficSignals` (flat `[x,y,node,…]`), `taxiStands`, `vehicleShops`: see **Realistic mode & options**

## Passages and tunnels

Where a road or path runs through a building (gateway, bridging building, covered passage) or a tunnel, the player, traffic and pedestrians can pass. Data: `map.passages` and road flags 2 / 4 (see Map JSON above).

- **Collision (`World._buildPassages`, `_addBuildingSegs`)**, computed once at load: for each passage the corridor (half width `hw = clamp(w/2, 12, 60) + 8` px around the centre line) is open ground: `F_BUILD` is cleared in the occupancy grid and `F_PASS` set (`world.isCovered(x, y)`; tunnel roads get `F_PASS` too), the facade edges are cut where they cross the corridor, and two virtual side walls (the centre line shifted by +-hw, clipped to the footprint, skipping the inner side of bends and other corridors) keep actors in the corridor. The rest of the footprint stays solid; `pushOut`, `isBuilding`, `lineOfSight` and everything built on them (traffic, pedestrians, police, player) work unchanged, with no per-frame allocation. `world.passages` = `[{ bi, hw, pts }]`, `world.passageBuildings` = Set of footprint indices. Only inside footprints is a tunnel walled: outside buildings an actor can still leave a tunnel sideways onto the ground above it.
- **Rendering (`MapRenderer`)**: footprints in `passageBuildings` are not baked into the chunk textures. Each gets a roof RenderTexture overlay (depth 24: above vehicles and effects, below world labels) and the chunk shows a dark floor plus the road underneath (so the road surface and markings show through the faded roof). Footprints up to 1800 px a side / 2.2e6 px2 are one overlay (`ovl` id `b<idx>`); **larger footprints are split into tiles, one per 1024 px chunk cell the polygon touches (id `T<idx>:<chunk>`, at most 1024 x 1024 plus 2 px overlap, created and destroyed with the chunks like the rest)**, so every covering roof can fade (Galleri Oslo 3100 x 1050 px = 4 tiles, Oslo S, Operahuset, Akershus). Deck passages are cut out of the roof (`_cutDecks`, `rt.erase`), courtyards too (`_cutCourtyards`, also on baked roofs). Tunnel roads (flag 2) are cut into pieces of about 60 m, each with a ground / water / park coloured cover RenderTexture (`t<n>`) with the surface roads and footprints erased from it. Overlays are created when a chunk needing them is baked and destroyed with the last such chunk (about 50 in the Aarhus centre, a few KB each).
- **Fade**: `mapRenderer.update(camera, actor, dt)` (called by GameScene with `player.vehicle || player`) fades the roof of the building whose corridor the actor is in (for a tiled roof: the tiles within 220 px of the actor), or the tunnel piece the actor is in, to alpha 0.4 (exponential, about 0.25 s, real time), and a faint dark screen tint (0.1 under a building, 0.22 in a tunnel). Other vehicles and pedestrians under a roof show through the same way. `mapRenderer.coverState = { covered, tint }` and `mapRenderer.ovl` are handy in tests.
- **World API**: `world.passages[i] = { bi, hw, pts, deck }`; `isCovered` is false on a deck (the road is open air above the building); `world._courtOf` (building idx -> courtyard rings), `_pointInBuilding` is false inside a courtyard.
- **Traffic**: cars and bikes follow the drive/bike graph through the corridors (graph edges are in the corridors; the virtual side walls keep them in). Nothing special in `CarBrain`; the audit and the test count cars that traverse a passage end to end and any AI car with a stuck event in it.
- **Audit**: `node scripts/audit-passages.mjs [oslo|aarhus] [--list N] [--dir folder]` counts, per city, road crossings of footprints without a corridor (`noPassage`), dead ends pointing into a footprint with the same street on the far side (`gapEnds`), drive nodes inside solid footprints (`stuckNodes`), roofs that cannot fade (`opaqueRoofs`), tunnel ends with nothing attached (`portalEnds`) and graph edges routed through corridors. Run it after `build-map`.
- **Tests**: `scripts/passage-test.mjs` (suite `passages`): walks, rides and drives through real passages and tunnels in both cities, asserts no stop, far side reached, never inside a solid building, roof alpha dips and recovers, rest of the footprint solid, fps >= 80; the large-structure cases (`car-galleri-deck` = the Nylandsveien deck over Galleri Oslo, `car-galleri-gate`, `walk-oslo-s`) also check the roof pixels (cut out above a deck, opaque elsewhere) and count AI cars that traverse the passage end to end in 150 simulated seconds; screenshots to `screenshots/passages/`.

## Cities (Aarhus, Oslo)

- `src/data/cities.js`: card, `mapUrl`, `spawn`/`hospital`/`policeStation` landmark ids, `keyart` texture id. Saves are already per city and character (`aarhus-express:v1:<city>:<character>`), so Aarhus saves are untouched.
- Map pipeline takes `--city <id>` (or a bare id) in `fetch-osm`, `fetch-places`, `fetch-transport` and `build-map`. Per-city bbox (and `routeTypes`) in `scripts/cities.mjs`, curated places in `scripts/landmarks.mjs` (Aarhus) or `scripts/landmarks-<id>.mjs` (same exports plus `TAXI_FALLBACK`). Oslo: `routeTypes: ['bus','tram']`, trams are treated as bus routes (names prefixed `Tram`, stops from `railway=tram_stop`, snapped to the drive graph). The raw Oslo download `data/oslo/osm-raw.json` is gitignored. Aarhus output is byte-identical (apart from `generated`) to the pre-Oslo pipeline.
- Per-city content that systems read: `src/data/cityProfile.js` (`CITY` object plus in-place patches of `TEMPLATES`, `COURIER.hubs`, `EVENT_RULES`, `PARKS`, `HIDEOUTS`, `WORKSHOPS`, `IMPOUND`, `SOS`, `RACK_SITES`, `T.CYC_CENTRE`). `GameScene.init` calls `applyCity(cityId)` before any system is built; Aarhus values are the defaults and are restored on each call. Other per-city tables are keyed by city id: `contacts.js`, `home.js` (tiers), `shop.js` (SHOP, DEALERS), `radio.js` (`stationsFor`), `characters.js` (`CITY_CHARACTERS` flavour text; same five archetypes everywhere). Landmark ids in these tables must exist in that city's `map.landmarks` (missing ones are skipped).
- Oslo landmark ids: operaen, munch, deichman, radhus, domkirke, slottet, akershus, stortinget, nationaltheatret, nasjonalmuseet, oslos, astrup, akerbrygge, steenstrom, oslocity, barcodefood, spektrum, vulkan, grunerlokka, kvadraturen, groenland, toyen, police, hospital and street landmarks (karljohan, storgata, thorvald, ...).
- Oslo roof art: `lm_osl_*` in `public/art/landmarks/` (README there), key art `art:keyart:oslo`. Currency stays "kr" and number formatting stays `da-DK` in both cities.

## Module map

```
src/
  main.js                 Phaser config + scene list
  config.js               constants (PX, TEX_RES, DEPTH, fonts, title)
  core/events.js          event bus `bus`, event names `EV`, listen(scene, ev, fn), pager()
  core/state.js           session.state, createInitialState, skillLevel, load/write/deleteSave
  core/options.js         game options (theft, criminalMissions, mayhem): opt(), crimeEnabled(), pursuitEnabled(), OPTION_INFO
  core/math.js            clamp, lerp, angleDiff, weightedPick, MinHeap…
  data/home.js            the basement room (lat/lon of a real Trøjborg building, rent)
  data/cities.js          cities (only Aarhus is available) + spawn/hospital/police landmark ids
  data/characters.js      5 playable characters (append up to 20)
  data/vehicles.js        vehicle types + paint colours
  data/contacts.js        mission contacts per city
  data/shop.js            fun-stuff shop items per city
  world/World.js          occupancy grid, building collision (pushOut; passages through buildings are open), surfaces, LOS, road graphs + A*
  world/HomeMarker.js     world marker at the home door
  world/MapRenderer.js    on-demand baked 1024px chunks (pooled RenderTextures) + 'minimap' texture + see-through roofs / tunnel covers (see Passages and tunnels)
  world/textures.js       programmatic textures (vehicles, characters, pedestrians, particles, arrow)
  world/effects.js        smoke, fire, explosion, splash particles
  entities/Vehicle.js     arcade physics, damage, burn -> explode, sink; collideVehicles()
  entities/Player.js      on foot, enter/exit/steal, driving input, health/death
  entities/WalkingVisual.js  presentation-only distance-driven footsteps, sway, shadow and eased heading
  scenes/BootScene.js     generates textures -> CitySelect
  scenes/CitySelectScene.js
  scenes/CharacterSelectScene.js   picks a character; a save continues, no save goes to NewGameScene
  scenes/NewGameScene.js  toggles-only screen for the game options (all OFF by default), creates the state, starts Game
  scenes/JobAppScene.js   phone job app overlay on J (courier, taxi, bus, Tasks tabs)
  scenes/GameScene.js     world, player, vehicle registry, camera, systems loop, respawn, autosave
  scenes/HUDScene.js      HUD: money, LQ, heat, bust meter, order card, pager, minimap, banners, waypoint arrow
  scenes/OverlayScene.js  pause, shop (B), skills (K), map (M)
  ui/                     Pager.js, theme.js (HUD helpers), taskIcons.js (one icon per task type, used by HUD/minimap/map/app)
  systems/TrafficSystem.js   AI traffic, parked cars, pedestrians (+ systems/traffic/)
  systems/RoadsideSystem.js  roadside incidents, hazard lights and SOS response
  systems/PoliceSystem.js    heat, pursuit, roadblocks, officers, busting (+ systems/police/)
  systems/MissionSystem.js   the ACTIVE task list (up to 4 jobs, one tracked), orders + contact missions + gigs + challenges, owns [Y]/[N]/Tab (+ systems/missions/, systems/missions/tasks/ = TaskBoard: gigs, events, challenges)
  systems/EconomySystem.js   money, shop, LQ, skills (+ systems/economy/)
scripts/  fetch-osm.mjs, build-map.mjs, cities.mjs, landmarks.mjs, smoke-test.mjs
data/aarhus/osm-raw.json   raw Overpass response (kept so the game works offline)
public/maps/aarhus.json    processed map loaded by the game
```

## System contract

Every system is a class with this interface. GameScene constructs it and updates it each frame:

```js
class XSystem {
  constructor(ctx)        // subscribe with listen(ctx.scene, EV.X, fn): auto-removed on scene shutdown
  update(dt, time)        // dt in seconds (capped at 0.05), time in ms
  destroy()               // free sprites/state; called on Game shutdown
}
```

Construction order: economy, police, missions, traffic, roadside. Update order: traffic, roadside, police, missions, economy (then optional gambling).

`ctx` (GameCtx, see GameScene.js):

| field | meaning |
|---|---|
| `scene` | GameScene (Phaser scene for `add`, `time`, `cameras`) |
| `world` | World: `pushOut`, `surfaceAt`, `isBuilding`, `isWater`, `isRoad`, `isCovered` (inside a tunnel or passage corridor), `passages`, `passageBuildings`, `lineOfSight`, `findFreeSpot`, `landmark(id)`, `pois`, `drive`/`walk` graphs |
| `state` | `session.state` |
| `city` | entry from data/cities.js |
| `player` | Player: `px, py, vx, vy, vehicle, capacity, health, maxHealth, dead, respawn(x,y)` |
| `vehicles` | live Vehicle array (read-only; use spawn/remove) |
| `spawnVehicle(type, x, y, { angle, color, owned, tag, driver })` | creates and registers a Vehicle |
| `removeVehicle(v)` | unregisters and destroys a Vehicle |
| `home` | `world.home` or null: `{ id, name, street, district, x, y (door), bx, by (building centre), angle, parkX, parkY }` |
| `options` | `state.options`; read it through `core/options.js` |
| `effects` | Effects (`explosion(x, y)`) |
| `systems` | `{ traffic, roadside, police, missions, economy }` for direct calls that are documented as public |

Map knowledge API on `world`: `streetAt(x, y)` (nearest named road within about 25 m or null, cached), `districtAt(x, y)`, `nearestLandmark(x, y, radiusPx)` returning `{ id, name, x, y, dist }` or null, `getBikeGraph()` (same shape as drive/walk), `getBikeLanes()` (`[{ type, pts }]`) and `buildingInfo(i)`. The HUD shows "Street · District" (plus "Near <landmark>" within 60 m) above the minimap, debounced 0.6 s with a cross-fade.

Graph API (`world.drive`, `world.walk`): `count, x[], y[], out[i] = [{to, w}]` (directed; drive respects oneway), `und[i]` (undirected), `nearest(x, y, maxPx)`, `randomNodeInRing(x, y, rMinPx, rMaxPx)`, `path(a, b)` (A* over `und`, returns node indices).

Vehicles are driven only by writing `vehicle.input = { throttle, steer, handbrake }`; `Vehicle.update` does the physics. `vehicle.driver` is `null | 'player' | 'ai' | 'police'`. AI state lives in `vehicle.ai`. `vehicle.state` is `'ok' | 'burning' | 'wreck' | 'sunk' | 'broken'` (`broken` = mechanical failure or zero-health collision with mayhem off). `vehicle.owned`, `vehicle.rentedBy` (`'player'`) and `vehicle.jobVehicle` decide whether the player may use it with theft off (`vehicle.playerUsable`). `vehicle.tag` is free for mission markers.

Units: world px, with `PX = 8` px per metre. Vehicle data is in metres and m/s. `vehicle.speedMps` gives speed in metres per second.

## Event contract (core/events.js)

| event | payload | emitted by | typical listeners |
|---|---|---|---|
| `PLAYER_ENTERED_VEHICLE` | `{ vehicle, stolen, method: carjack\|parked\|own\|abandoned }` | Player | GameScene (camera), missions |
| `PLAYER_EXITED_VEHICLE` | `{ vehicle }` | Player | GameScene |
| `VEHICLE_STOLEN` | `{ vehicle, method: carjack\|parked, driverEjected }` | Player | police (heat), missions (new order) |
| `DRIVER_EJECTED` | `{ vehicle, x, y, police }` | Player | traffic (spawns a fleeing pedestrian), police if `police` |
| `VEHICLE_DAMAGED` | `{ vehicle, amount, impact, other }` | Vehicle | police (player rams police), missions (fragile cargo, taxi tips) |
| `VEHICLE_DESTROYED` | `{ vehicle, x, y, cause: explosion\|sunk }` | Vehicle | GameScene (splash damage, cleanup), effects, police, traffic |
| `VEHICLE_BROKEN` | `{ vehicle, mine }` (mechanical failure or zero-health crash with mayhem off) | Vehicle | RoadsideSystem, traffic |
| `VEHICLE_TOWED` | `{ vehicle, fee, x, y, home }` (player vehicle available again, fee already billed if applicable) | RoadsideSystem | anyone |
| `PLAYER_DAMAGED` | `{ amount, source }` | Player | HUD |
| `PLAYER_DIED` | `{ x, y, cause }` | Player | GameScene (respawn at hospital after 2.5 s), economy (bill), police (reset), missions (fail) |
| `PLAYER_RESPAWNED` | `{ x, y, where: hospital\|police }` | GameScene | anyone |
| `HORN` | `{ x, y }` | Player | traffic |
| `CRIME` | `{ type, severity, x, y }` | anyone | police |
| `HEAT_CHANGED` | `{ heat, level, prevLevel, reason }` | police | HUD |
| `BUST_PROGRESS` | `{ t }` (0..1) | police | HUD |
| `BUSTED` | `{ fine }` | police | GameScene (respawn at police station), missions (fail), HUD |
| `JOB_OFFERED` / `JOB_STARTED` / `JOB_STAGE` / `JOB_COMPLETED` / `JOB_FAILED` | `{ job, contact? , stageIndex?, payout?, reason? }`; fired **per job** (several can be active), `job.kind` is `order`, `mission`, `gig`, `challenge`, `event` or `shift` | missions | HUD, challenges |
| `tasks:*` (`TASKS_EV`, also exported from `core/events.js`) | `changed {}` (active list, tracking or board changed), `tracked {job}`, `gigSpawned {gig}`, `eventStarted {event}`, `eventEnded {event}`, `challengeOffered {challenge}` | missions/tasks | HUD, job app |
| `traffic:honk` (`TRAFFIC_EV.HONK`) | `{ x, y, vehicle }` | traffic | police/anyone |
| `traffic:pedestrianDown` (`PED_DOWN`) | `{ x, y, killed, byPlayer, vehicle }` | traffic | anyone |
| `traffic:carPanic` (`CAR_PANIC`) | `{ vehicle, mode: flee\|angry }` | traffic | anyone |
| `traffic:injury` (`TRAFFIC_EV.INJURY`) | `{ severity: 1\|2, byPlayer, killed, x, y, vehicle }`: a pedestrian or cyclist was knocked down while **mayhem is OFF** (instead of `CRIME pedestrianHit`) | traffic | fines module (penalises `byPlayer`) |
| `police:searching` (`POLICE_EV.SEARCHING`) | `{ active, t, level, delay }` | police | HUD |
| `police:pursuit` (`POLICE_EV.PURSUIT`) | `{ active, level, units }` | police | HUD |
| `police:stop` (`POLICE_EV.STOP`) | `{ active, state: signal\|stopped\|fled\|ended, left, reason }` traffic stop | police | HUD, tests |
| `police:impound` (`POLICE_EV.IMPOUND`) | `{ action: impounded\|collected, type, fee }` | police | tests |
| `police:escapeSpot` (`POLICE_EV.ESCAPE_SPOT`) | `{ kind: hideout\|repaint, place, level, fee? }` | police | tests |
| `police:escaped` (`POLICE_EV.ESCAPED`) | `{ level }` (heat decayed to 0; not on bust/death) | police | missions (hotCar lose-the-police stage) |
| `police:ticket` (`POLICE_EV.TICKET`) | `{ type, fine, clips, label, text, ratingPenalty, x, y, source: camera\|patrol\|auto, bike, speedKmh?, limitKmh? }`: a traffic fine was issued. It is a BILL, not a charge: extra `billId, dueDay, dueLabel, autoPaid` (see "Money: bills, loans, gambling"); nothing is charged until the bill is paid. `noSpeedingTickets` / `noRedLightTickets` suppress the event for those two offences | traffic rules (police/traffic) | HUD (ticket popup), jobs (courier rating, taxi tip) |
| `police:licence` (`POLICE_EV.LICENCE`) | `{ clips, banned, banLeft, maxClips, reason: clip\|ban\|ban-ended\|decay }` | traffic rules | HUD, economy (dealer), Player (refuses cars while banned) |
| `jobs:*` (`JOBS_EV`, also exported from `core/events.js`) | `signedUp {career}`, `shiftStarted {career, shift}`, `shiftEnded {career, ok, reason, pay, shift}`, `fare {job, fare, tip, km, minutes, hardBrakes}`, `fareHail {job, where}`, `busStop {index, name, served, skipped, lateness, onTime, boarded, alighted}`, `offers {offers}`, `levelUp {career, level}`, `rating {rating}` | missions/careers | job app (J), HUD |
| `economy:*` rent | `rentDue {amount, dueDay, stage: reminder\|due}`, `rentPaid {amount, paidUntilDay, auto, late}`, `rentLate {amount, daysLate, stage: late\|warning\|evicted}`, `slept {day, hour, lqGained, healed}`, `moved {tier, name, rent}`, `week {summary}` | economy (HomeService) | HUD, home overlay |
| `economy:*` vehicles | `vehicleBought {type, price, shop}`, `vehicleRented {type, days, price, shop, endsAt}`, `rentalEnded {type, shop}`, `vehicleRepaired {type, cost}`, `insurance {premium, paid}` | economy (VehicleService) | HUD, dealer overlay |
| `economy:*` bills | `billIssued {bill}`, `billReminder {bill, n}` (rykker, +100 kr), `billCollection {bill}` (inkasso, +500 kr), `billPaid {bill, amount, auto, garnished?}`, `garnished {amount, of, remaining}` | economy (Bills) | HUD, tests |
| `economy:*` loans | `loanTaken {loan}`, `loanPayment {loan, amount, n}`, `loanMissed {loan, bill}`, `loanClosed {loan, early}`, `loanAd {text}` | economy (Loans) | tests |
| `gambling:*` | `gambling:play {game: scratch\|slot, stake, prize}`, `gambling:bet {bet}`, `gambling:settled {bet}` (`GAMBLING_EV` in `systems/gambling/GamblingSystem.js`) | GamblingSystem | tests |
| `mission:accepted` (`MISSION_EV.ACCEPTED`) | `{ job }` | missions | HUD |
| `mission:offerCancelled` (`OFFER_CANCELLED`) | `{ job, reason: declined\|left\|busy }` | missions | HUD |
| `mission:target` (`TARGET`) | `{ x, y, name, action, stageIndex, job }` or `{ job: null }`: the **tracked** job's target | missions | HUD/minimap |
| `mission:timer` (`TIMER`) | `{ job, timeLeft, timeLimit }` (about 4x/s, one stream per running job) | missions | HUD |
| `mission:loading` (`LOADING`) | `{ job, t }` | missions | HUD |
| `mission:cargo` (`CARGO`) | `{ job, damage, integrity }` | missions | HUD |
| `mission:hint` (`HINT`) | `{ text }` | missions | HUD |
| `economy:milestone` (`ECON_EV.MILESTONE`) | `{ n, lq, skillPointsGained, skillPoints }` | economy | HUD |
| `economy:buyFailed` (`BUY_FAILED`) | `{ id, reason }` | economy | Overlay |
| `economy:lqDecay` (`LQ_DECAY`) | `{ lq, delta }` | economy | HUD |
| `REQUEST_PAY` | `{ amount, reason }` (negative = charge) | anyone | economy (the only writer of money) |
| `MONEY_CHANGED` | `{ money, delta, reason }` | economy | HUD |
| `LQ_CHANGED`, `SKILL_POINT`, `SKILL_UPGRADED`, `PURCHASED` | see events.js | economy | HUD, overlay |
| `PAGER` | `{ text, from?, kind?: info\|job\|warn\|crime }` | anyone (`pager()`) | HUD feed |
| `PROMPT` | `{ text \| null }` | GameScene | HUD |
| `BANNER` | `{ text, color?, ms? }` | anyone | HUD |
| `OPEN_OVERLAY` | `{ mode: pause\|shop\|skills\|map\|jobs\|home\|dealer }` | anyone/keys | GameScene (pauses Game, launches Overlay) |
| `OVERLAY_CLOSED` | `{}` | Overlay | anyone |
| `GAME_READY` | `{ scene }` | GameScene | anyone |
| `REQUEST_SAVE` / `SAVED` | `{}` | anyone / GameScene | |

`CRIME` types in use: `pedestrianHit` and `vehicleHit` (traffic, with `severity` 1|2), `mission` (missions, for criminal jobs), plus the police's own sources (carjack, parked theft, ramming, destruction).

The namespaced constants (`TRAFFIC_EV`, `POLICE_EV`, `MISSION_EV`, `ECON_EV`) live next to their systems and are re-exported from `src/core/events.js`, so `import { TRAFFIC_EV } from '../core/events.js'` works. Only `MissionSystem` handles [Y]/[N]; the HUD only displays the hint.

Add new events to `EV` with a payload comment and add a row to this table in the same change.

## State shape (core/state.js) and owners

```js
session.state = {
  version, cityId, characterId,
  options: { theft, criminalMissions, mayhem, infiniteMoney, noDrivingBan, noSpeedingTickets, noRedLightTickets, gambling }, // lead only; old saves load the new ones as false; set once at new-game time, saved (core/options.js)
  optionsLegacy,                                      // true for an old save loaded as all-ON (continue screen tag)
  vehicleSpeedMultiplier,                             // Overlay pause menu (saved immediately): 1, 1.25 or 1.5; old saves default to 1
  home: { id, rentPerWeek, paidUntilDay, tier, lateSince, evicted, remindedFor }, // HomeService; 1200 kr/week, first week prepaid; lateSince = day rent became overdue (arrears, one week max), evicted locks sleep, remindedFor = day of the last reminder
  jobs: { courier, taxi, bus, tow },                       // careers (missions/careers/shared.js defaults): courier { xp, rating, scores, decisions, done, failed, declined, earned, lastTicket }, taxi { signed, xp, shifts, fares, earned, best }, bus { signed, xp, shifts, stops, earned, punctual }, tow { shifts, tows, earned }
  licence: { clips, banLeft, decayT },                // traffic rules: clips on the licence, seconds of driving ban left, clean-driving timer
  money, lq, skillPoints, milestonesReached,         // EconomySystem
  skills: { driving, stamina, charm, streetSmarts, navigation }, // EconomySystem
  purchases: { [itemId]: count }, ownedVehicles: [], // EconomySystem; no-theft games start with ['bike'], spawned at the home door each session
  heat,                                               // PoliceSystem (transient, 0..5.99)
  impound: [],                                        // PoliceSystem: own vehicles confiscated after a bust [{ type, color, fee, day }] (saved)
  job, contactCooldowns: { [contactId]: ms },         // MissionSystem (job = the TRACKED job, transient; stale clocks reset on load)
  tasks: { tracked, active: [job], events: [event], cd: { [kind]: gameMinute } }, // MissionSystem/TaskBoard (saved): persisted active jobs (orders, gigs, challenges, event tasks), running city events, event cooldowns
  missions: { levels: { [template]: completedCount } }, // MissionSystem (saved)
  economy: { clock, cooldowns, week, lastWeek, insured, rentals: [{ uid, type, endsAt, shop }], rentalSeq, lastWakeDay, bills: [{ id, kind: fine\|loan, label, amount, fees, paidPart, issuedDay, dueDay, reminders, status: open\|collection\|paid, source, collectionDay }], billSeq, loans: [{ id, principal, fee, debt, pmt, n, takenDay, nextDay, paid, missed, status: active\|closed, early }], loanSeq, loanAdDay }, // EconomySystem (clock = in-game minutes, new game starts Monday 08:00; week = running income/cost summary; saved)
  gambling: { bets: [{ id, market: match\|event, kind, pick, label, stake, odds, placedMin, endMin, status: open\|won\|lost, payout, note }], betSeq, stats: { staked, won, plays } }, // GamblingSystem (only used with the gambling option)
  player: { x, y, health },                           // GameScene (written on save)
  stats: { deliveries, missions, gigs, stolen, busted, knockouts, earned, playSeconds }, // each module increments its own counters
  savedAt,
}
```

- Read effective skills with `skillLevel(state, key)` (purchased level plus character bonus). Skill effects: driving gives speed/grip/steer (already applied in Player), stamina gives run speed and max health (applied in Player), charm gives payouts, streetSmarts gives heat gain/decay, navigation gives time limits.
- Vehicle physics uses `vehicleSpeedMultiplier` for top speed and forward acceleration when the driver is the player and the vehicle data has `motorised: true`. Steering eases at higher speeds. Speed enforcement reads actual vehicle speed, and roadside wear uses simulated driving time.
- Saves: localStorage key `aarhus-express:v1:<city>:<character>`, wrapped in try/catch. GameScene autosaves every 30 s, on `REQUEST_SAVE`, and on shutdown. `job` (the tracked pointer) and `heat` are never saved; the persisted jobs live in `tasks.active`.

## File ownership

One owner per file. To change a file you do not own, ask its owner (or the lead), or emit or listen to events instead. New files go inside your own folder. **Lead-only shared files** (`src/core/state.js`, `src/core/events.js`, `src/core/options.js`, `src/scenes/GameScene.js`, `src/entities/Player.js`, `src/entities/Vehicle.js`, `src/main.js`) are never edited by specialists: send the lead a change request (what and why, with the exact lines) instead.

| file(s) | owner |
|---|---|
| `package.json`, `vite.config.js`, `index.html`, `src/main.js`, `src/config.js` | lead (lead-only) |
| `src/core/*` (events, state, options, math) | lead (lead-only; new events and state fields through the lead) |
| `src/entities/*`, `src/scenes/GameScene.js` | lead (lead-only) |
| `src/world/*`, `scripts/*`, `public/maps/*`, `data/*` (map pipeline and World API) | lead |
| `src/scenes/BootScene.js`, `CitySelectScene.js`, `CharacterSelectScene.js`, `NewGameScene.js` | lead |
| `src/data/cities.js`, `src/data/characters.js`, `src/audio/**`, `src/data/radio.js` | lead |
| **JOBS:** `src/systems/MissionSystem.js`, `src/systems/missions/**`, `src/data/contacts.js`, `src/data/missions.js`, **new** `src/scenes/JobAppScene.js` (phone job board on J; registered as a stub in main.js), **new** bus art in `public/art/vehicles/` and its registration lines in `src/world/textures.js` (lead applies the textures.js lines on request) | JOBS specialist |
| **TRAFFIC RULES & POLICE:** `src/systems/PoliceSystem.js`, `src/systems/police/**` (including `police/traffic/`, the fines hook), `src/systems/TrafficSystem.js`, `src/systems/traffic/**` (AI obeys traffic lights and speed limits), `src/scenes/HUDScene.js` (speed-limit sign, fines feed, heat widget) | TRAFFIC RULES & POLICE specialist |
| **HOME & VEHICLES:** `src/systems/EconomySystem.js`, `src/systems/economy/**` (including new `economy/vehicles/**`), `src/data/shop.js`, `src/data/home.js`, `src/data/vehicles.js` prices (not physics), `src/scenes/OverlayScene.js` (dealer/rental overlay and home overlay) | HOME & VEHICLES specialist |
| `src/ui/**` | shared: HUD/Overlay owners may add to it; `theme.js` stays stable |
| **MONEY:** `src/systems/economy/Bills.js`, `Loans.js`, `src/data/finance.js`, `src/systems/gambling/**`, `src/scenes/GamblingScene.js`, the Bills/Loans/Bets tabs of `JobAppScene.js` | economy specialist |
| `ARCHITECTURE.md`, `README.md`, `AGENTS.md` | lead (specialists send their additions to the lead) |

Overlaps to be careful about: `src/data/vehicles.js` physics values belong to the traffic specialist, prices to HOME & VEHICLES (split by field, ask first); `HUDScene.js` is TRAFFIC RULES & POLICE, other specialists ask them for HUD changes (events are the contract); `world/textures.js` registration lines are applied by the lead.

Art is wired in: runtime files live in `public/art/` (manifest.json, vehicles, characters, portraits, tiles, ui, keyart) and the originals in `art-source/`. Programmatic textures in `world/textures.js` remain the fallback. Texture keys: `veh-<type>`, `veh-wreck`, `char-<id>`, `ped-0..5`, `dot`, `soft`, `arrow`, `minimap`.

## Conventions

- ES modules, 2-space indent, single quotes, semicolons, named exports (no default exports).
- No globals other than `window.__game`. Talk to other systems through `bus`/`EV`. Call another system directly only through the methods listed as public in its header comment.
- Always subscribe with `listen(scene, ev, fn)` so listeners are removed on scene restart.
- World units are px; convert metres with `PX`. Keep per-frame allocations low in hot loops.
- Sprites made from generated textures use `setScale(1 / TEX_RES)`. Use `DEPTH.*` for layering.
- Everything is original: no names, logos, music or UI styling copied from existing games. Real Aarhus places are fine as locations, but criminal parties must be fictional. Prefer Danish/local names and avoid international chains.
- Wrap every localStorage access in try/catch (see state.js).
- Keep `npm run build` and `npm run check` clean.

## Controls

`ui/MobileControls.js` installs a touch-only DOM control surface from `main.js`, with safe-area layout in `ui/mobile-controls.css`. It routes touch through the existing keyboard bindings (including key codes for Phaser and `code` for app menus), so gameplay permissions, actions and money rules have one owner. Multi-pointer holds are released on cancellation, focus loss, visibility changes, resizing and scene transitions; paused scene keys are cleared to avoid stuck movement. The canvas retains its 1280×720 logical size, fitted into the full available viewport. Translucent controls overlay the fitted canvas rather than reserving space: arrows, Use, Run/Brake and Menu remain visible; secondary actions live in a dismissible menu. The overlay passes touches through outside its controls when the menu is closed. Opening the menu clears held inputs. No save fields or bus events are added. `scripts/mobile-controls-test.mjs` covers touch-only menu startup, simultaneous driving inputs, release paths, full-canvas mobile layouts, compact menu reachability/dismissal and desktop detection.

| key | action |
|---|---|
| W/A/S/D or arrows | walk, or accelerate/steer/brake-reverse |
| Shift | run |
| Space | handbrake (drift) |
| E | enter or exit a vehicle; with theft on it also steals (the driver is ejected); with theft off only owned, rented or job vehicles work ("Not your vehicle") |
| H | horn |
| Esc / P | pause (controls help, Q = save and quit) |
| B / K / M / J | shop / skills / map overlays / the phone job app (courier, taxi, bus, Tasks, **Bills**, **Loans** and, with the gambling option, **Bets** tabs; 1-7 or Left/Right switch tabs; Bills: Enter pays, A pays all; Loans: Enter takes or settles; Bets: +/- stake, Enter bets) |
| E at a gambling pin | scratch cards (kiosks, supermarkets) or a slot machine (bars in Latinerkvarteret and Jægergårdsgade); only with the gambling option |
| Tab | cycle the **tracked** task (arrow, HUD card and minimap line follow it) |
| E at a gig pin | see the gig's offer (Y accepts, N refuses); works on foot and while riding |
| Up/Down/Enter/X (map M) | select a task pin, accept or track it, abandon the selected active task; click works too |
| Up/Down, Enter, X (job app, Tasks tab) | choose, track an active task or accept a nearby one, abandon the selected active task |
| E at the home door / on a vehicle-shop pad | home overlay (sleep, pay rent, garage, move) / dealer overlay (buy, rent, repair) |
| D (in the job app) | decline the selected courier order |
| Y / N | accept / refuse a job offer (MissionSystem only; orders auto-accept after 8 s) |

Note: **T** (next radio station) is unrelated to Tab (track task).

### Walking presentation

Player and pooled pedestrians share `WalkingVisual`; it changes rendering only, not collision positions or speeds. Walking/running stride follows distance travelled, stops against walls, and resets on spawn/teleport. Extra shapes are hidden in vehicles, off-screen and for fallen pedestrians. Scene shutdown owns player shapes; the pedestrian pool explicitly destroys its helpers. Run `node scripts/walking-visual-test.mjs` for cadence, idle, heading-wrap, teleport and lifecycle checks.

### Audio (GameScene-owned)

- `src/audio/GameAudio.js`: `scene.audio` owns audio integration; constructed after systems and updated after vehicle physics. Public HUD API: `unlock()`, `toggleMute()`, `changeVolume(delta)`, `toggleRadio()`, `nextStation()`, `getStatus()`. GameScene calls `update(dt)` and `destroy()`; scene pause/resume and browser focus/visibility listeners gate output and are removed at shutdown.
- `src/audio/SoundEffects.js`: lazy, gesture-unlocked Web Audio synthesis. Subscribes through `listen` to existing HORN, VEHICLE_DAMAGED and VEHICLE_DESTROYED events; reads player movement for footsteps/engine. Bounded transient voices, one reusable engine, no downloaded sound assets.
- `src/audio/RadioPlayer.js`: optional native HTMLAudioElement streaming, separate from Web Audio. No request before explicit opt-in and car eligibility. Disconnects on exit/pause/mute/zero volume/shutdown; failed/autoplay-blocked streams latch until toggle/tune or a new trip. No proxy/recording. A 15-second connection/buffering timeout bounds stalled requests.
- `src/data/radio.js`: station names, candidate HTTPS stream endpoints and official player links. Runtime availability and public-release permissions remain external dependencies.
- Audio preferences use `aarhus-express:audio:v1` localStorage (guarded); only `volume` and `muted` persist. No changes to session/save state or events.
- Controls: **R** radio toggle, **T** next station, **V** master mute; HUD click targets for those controls, volume −/+ and external official-player fallback. Keyboard bindings belong to GameScene; HUD owns presentation. Radio supports all drivable vehicles, including bicycles and scooters (`inCar` is the legacy status field for riding any vehicle); engine sounds exclude `def.cyclist`.
- Ownership: `src/audio/**`, `src/data/radio.js` and audio regression scripts belong to lead/foundation. Test with `node scripts/radio-test.mjs`, `node scripts/sound-effects-test.mjs`, `node scripts/game-audio-test.mjs`.

## Realistic mode & options

The default game is a **realistic courier life with no crime**. Crime is opt-in and chosen once when a new game starts (`NewGameScene`, after character select; a save with that character continues instead).

### `src/core/options.js` (lead-only)

`state.options = { theft, criminalMissions, mayhem, infiniteMoney, noDrivingBan, noSpeedingTickets, noRedLightTickets, gambling }` (all false by default; saves written before a key existed load it as false), saved per save, never changed after new-game time. The first three are the **crime options**; `infiniteMoney` and `noDrivingBan` are **comfort/cheat options** (`group: 'comfort'` in `OPTION_INFO`, shown below the Start button in NewGameScene under "COMFORT / CHEATS"). Comfort options do not count as crime: `isRealistic()` looks at the crime options only, so "Realistic courier: no crime" still shows with cheats on (the continue-screen tags list them as "Cheat: ..."). Keyboard order in NewGameScene: crime toggles, Start, then the cheats (Down x3 + Enter still starts a default game).

| export | meaning |
|---|---|
| `opt(name)` | one option of the live session |
| `crimeEnabled()` | `theft \|\| criminalMissions` |
| `pursuitEnabled()` | always true: police hunts exist in every game (the realistic game has the light version) |
| `heavyPursuit()` | `theft \|\| criminalMissions \|\| mayhem`: the full escalation (levels 3-5, roadblocks, helicopter, every crime adds heat) |
| `maxWantedLevel()` | 5 with `heavyPursuit()`, otherwise 2 |
| `isRealistic(options?)`, `optionTags(state)` | all crime options off; small tag strings for the continue screen |
| `CRIME_IDS`, `COMFORT_IDS` | option ids per group |
| `playerMayUse(v)` | theft on, or `v.owned`, `v.rentedBy === 'player'`, `v.jobVehicle`, or the target car of a criminal mission (`tag === 'mission'` with criminalMissions on) |
| `contactEnabled(c)` | legal contacts always, criminal ones only with criminalMissions |
| `OPTION_INFO`, `OPTION_IDS` | New game option text and IDs |

**Comfort options.** `infiniteMoney`: `EconomySystem.pay()` keeps the balance at 1,000,000,000 (`fmtKr` and the HUD show "kr ∞" for balances of 900 M or more); negative payments (purchases, rent, rental, insurance, bill payments, hospital) skip the deduction but still emit `MONEY_CHANGED` and the pager lines and count in the weekly spending summary; income still adds up and counts in `stats.earned`. `noDrivingBan`: `Licence.addClips` keeps counting clips (shown, decaying as usual) and fines apply, but `banned` is always false and no `ban` licence event fires, so `Player.tryEnter` and the dealer never refuse cars.

**More options.** `noSpeedingTickets` and `noRedLightTickets` (group `comfort`, shown in the COMFORT / CHEATS group of the new-game screen): the offence is detected as before but never fined: no bill, no clips, no `police:ticket`; a small "no ticket (option)" pager hint shows once per offence cooldown. `gambling` (its own group `gambling`, heading GAMBLING): GameScene builds `ctx.systems.gambling` only when it is on (null otherwise) and the J app gets the Bets tab. The new-game keyboard order is unchanged: crime toggles, START, then the grouped toggles, so Down x3 + Enter still starts a default game. Bills and quick loans are NOT options.

**Legacy saves** (no `state.options`) load with all three crime options ON (and both comfort options off) and `state.optionsLegacy = true` (continue screen tag "Classic: all options on"). Brand-new games never have `optionsLegacy`.

### Gating rules (what each option does)

- **Player/Vehicle:** with theft off, E enters only vehicles for which `playerMayUse` is true. Anything else gives the prompt "Not your vehicle" and a pager line on E. No driver is ejected and `VEHICLE_STOLEN` is never emitted. Entering owned, rented or job vehicles is method `own`, not a theft. Vehicles supplied by a legal job set `jobVehicle: true` (the moving-help van does).
- **MissionSystem:** steal-triggered delivery orders exist only with theft on. Criminal contacts (Ravn, Sille: `legal: false`) are removed from `MissionSystem.contacts`, the minimap and the map overlay unless criminalMissions is on. Legal contacts stay. Job vehicles for criminal templates are not `jobVehicle`: with criminalMissions on, their target car may be taken (that is the job).
- **PoliceSystem (police hunt):** two sizes. **Light hunt (every game, also the realistic default):** only serious traffic offences add heat (`TUNING.lightReasons`: `fleeStop`, `extremeSpeed`, `dangerRed`, `hitRun`, `policeHit`), the level is capped at 2, no roadblocks, no helicopter; `EV.CRIME`, theft and `addHeat(5, 'test')` are ignored. **Full hunt (`heavyPursuit()`):** every crime adds heat, levels 1-5. The HUD heat panel is hidden in the realistic game until a stop or hunt starts. `update()` always runs `this.trafficRules.update` (the fines hook in `src/systems/police/traffic/`, bills via `economy.bills`, `issueFine(type, o)` is its public method).
  - **Traffic stop** (`police/TrafficStop.js`): extreme speeding (>= 60% and >= 40 km/h over) or a red light at >= 55 km/h in sight of an AI patrol: the patrol pulls up (`police:stop` signal, HUD "PULL OVER", 9 s). Stopping within 14 m for 1 s issues the normal bill; driving away (70 m, or time out) gives heat +1.1. A camera flash on extreme speeding bills AND adds heat +1.0. Hit-and-run (`police.watchHitRun`, from injuries and hard rams): leave the scene (35 m after 4 s) = heat +1.1, fatal +2.0. `noSpeedingTickets` / `noRedLightTickets` disable these.
  - **Escalation:** cars per level `[0,1,2,3,4,6]`; level 2 splits into followers and interceptors aiming ahead; level 3+ roadblocks (1/2/3 at levels 3/4/5; a drive-graph walk 300-600 m ahead of the heading, 2-4 heavy parked patrol cars plus police tape, taken down after 70 s); level 4+ helicopter (`police/Helicopter.js`, procedural art) with a moving searchlight; while the light is on you the heat does not cool. Mayhem adds heat for smashing cars.
  - **Escape:** units have no live knowledge once nobody sees the player: they comb the last-seen zone (`getSearchZone()`, drawn by `ui/policeLayer.js` on the minimap and the M map). Heat cools after 8 s unseen. Hideouts (real car parks: Bruuns Galleri, Salling, Navitas, Dokk1, `data/hideouts.js`): still and unseen for 4 s inside, then heat -0.55/s. Repaint workshops (fictional): unseen and slow inside, fee 250 + 120 x level via `REQUEST_PAY 'repaint'`, heat cleared.
  - **Bust:** a bill of `(3000 + 2000 x level) x FINE_SCALE` (via `trafficRules.issueFine`, never `REQUEST_PAY`; `infiniteMoney` auto-pays), the driven vehicle is confiscated: an OWN vehicle goes to the pound (`police/Impound.js`, `state.impound`, collect on foot with E at "Politiets Bilpund" for 120 kr (bike) / 400 kr via `REQUEST_PAY 'impound'`), a stolen/rented one is returned. The player respawns at the police station landmark (Politigården, Ridderstræde) with heat 0. No jail.
  - Debug handle: `window.__police` (`force(heat)`, `clear()`, `state()`, `hideAllUnits()`, `bust()`, `noBust`, `noSpawn`, `sys`).
- **Mayhem off:** at zero health a vehicle breaks down and emits `VEHICLE_BROKEN`. RoadsideSystem handles the player's owned, rented and company vehicles. Unclaimed collision breakdowns clear after 30 seconds. Pedestrian and cyclist collisions emit `traffic:injury { severity, byPlayer, killed, x, y, vehicle }` for the fines module. Mayhem on retains burning, explosions and crime events after damaging collisions. Mechanical failures and SOS shifts are available in both modes.
- Mayhem now brings police heat (hitting pedestrians, ramming and smashing cars), up to level 5.

### Home and start

- `src/data/home.js` picks a real four-storey apartment block in Trøjborg by lat/lon (HOME & VEHICLES specialist may change it). `world.resolveHome(cfg)` snaps it to the nearest building polygon and finds the door on the street side. Result: `world.home` = `ctx.home` = `{ id, name, street, district, x, y, bx, by, angle, parkX, parkY }` (door and parking spot in world px, `angle` = door direction towards the street).
- `state.home = { id, rentPerWeek: 1200, paidUntilDay: 7 }`. Rent, sleep and the home overlay are built (see **Realistic mode: systems** below). The owned-vehicle parking spot (`parkX/parkY`) is 4.5 m to the side of the door so that E at the door (home overlay) never grabs the bike.
- **Theft off** (realistic start): the player spawns at the home door and every id in `state.ownedVehicles` is spawned owned along the pavement (new games start with `['bike']`). **Theft on** (classic start and legacy saves): spawn at the Rådhus with the starter hatchback; the home still exists and is drawn.

### Map data for the specialists (public/maps/aarhus.json, World API)

Built by `scripts/fetch-transport.mjs` (Overpass, separate from the main extract; relations fetched without geometry) and `scripts/build-map.mjs`. The main map data is byte-identical to before (landmarks, streets, bike graph, roads, buildings unchanged). Aarhus counts: 169 bus stops (clustered from 2644 OSM elements), 45 bus routes from route relations (`derived: false`; if relations are unavailable the build derives routes from stops grouped along named main roads, `derived: true`), 267 traffic signals, 12 taxi stands (OSM) plus an Aarhus H fallback only when none is within 120 m, 40 vehicle shops (26 bicycle, 7 rental, 7 bike rental; OSM has no `shop=car` or `shop=motorcycle` in this bbox), speed limits on all 7194 drive edges (`maxspeed`; default 50 urban, 80 for motorway/trunk and ring roads, 30 for service and living streets; Aarhus has 20, 30, 40, 50 and 60 km/h edges). Size cost is about 40 KB.

| World method | returns |
|---|---|
| `getBusStops()` | `[{ name, x, y (snapped drive node), lx, ly (real position), node, routes: [routeIdx] }]` |
| `getBusRoutes()` | `[{ id, ref, name, from, to, stops: [stopIdx], derived }]`, stops in travel order |
| `getTrafficSignals()` | `[{ x, y, node }]`, one per drive-graph node |
| `edgeSpeedLimit(edge)` | km/h of drive edge index `edge` (`drive.e[edge*4..]`) |
| `speedLimitAt(x, y)` | km/h of the nearest drive edge within 30 m (cached, cheap per frame), else 50 |
| `getTaxiStands()` | `[{ name, x, y, node, src: 'osm'\|'fallback' }]` |
| `getVehicleShops()` | `[{ name, kind: bicycle\|car\|motorcycle\|rental\|bikeRental, x, y, lx, ly, node }]` |
| `resolveHome(cfg)` / `home` | see Home above |

### Where each upcoming specialist plugs in

- **JOBS:** `MissionSystem` public API plus `JobAppScene` (J). Work in realistic games comes only from legal contacts and the job board. Use `jobVehicle: true` for vehicles a job supplies (bus, taxi) via `ctx.spawnVehicle(type, x, y, { jobVehicle: true })`. Bus stops and routes come from the World API.
- **TRAFFIC RULES & POLICE:** `police/traffic/index.js` hook, `world.speedLimitAt`, `getTrafficSignals`, `TRAFFIC_EV.INJURY`, `VEHICLE_BROKEN/TOWED`. HUD (`HUDScene`) already hides the heat widget when `!pursuitEnabled()`: put the speed-limit sign and fines feed there.
- **HOME & VEHICLES:** `state.home`, `world.home`, `getVehicleShops()`, `Vehicle` `owned`/`rentedBy`. Spawn bought or rented vehicles with `ctx.spawnVehicle(type, x, y, { owned: true })` or `{ rentedBy: 'player' }`. RoadsideSystem owns recovery and issues SOS bills through EconomySystem.


## Realistic mode: systems (jobs, rules, home, vehicles)

### Careers (`ctx.systems.missions.careers`, `src/systems/missions/careers/`)
Used by `scenes/JobAppScene.js` (key **J**, including Bybud courier, Midtby Taxa taxi, bus, SOS and Tasks). Courier: `courier.offers`, `courier.rating` (1..5), `accept(id)`, `decline(id)`, `pickupMetres(offer)`. Taxi: `taxi.signUp()`, `startShift()`, `endShift()`, `shift`. Bus: `bus.signUp()`, `routes()`, `startShift(routeIdx)`, `endShift()`, `shift`, `aheadBehind()`. Common: `levelInfo(career)`, `shiftActive()`, `summary()`, `abortShift(reason)` (ends the running shift, or the shift using the vehicle when given a second argument). Shift vehicles are `jobVehicle: true`. Taxi and bus pay through `REQUEST_PAY`; courier offers become ordinary MissionSystem orders.

Courier pickups: regular orders start by looking within 800 m on a bike or on foot, and 1,600 m in a car. Bybud prioritizes a nearby bike run during startup and whenever a slot opens without one nearby. These orders use one cargo unit and cover 180–650 m from pickup to drop-off. The initial pickup search is 40–450 m and widens 15% per retry. Busy food areas such as Latinerkvarteret, Mejlgade and Aarhus Street Food keep their extra pickup weight.

Courier pay: 24 kr per pickup, 85 kr/km for the first 2 km, then 125 kr/km for the remaining distance. The quote uses the road graph route, with 1.4× straight-line distance when the graph cannot supply a route. Rating, level, cargo and event multipliers apply to the quote. Existing completion adjustments, skill effects, tips and the `REQUEST_PAY` garnishment path apply on delivery. Accepted orders keep their quoted reward and distance through save and reload.
Fines and jobs: every `police:ticket` with `ratingPenalty > 0` pushes one bad score into the courier rating (penalty 15 is about -0.3 stars; `state.jobs.courier.lastTicket` is shown in the app) and a ticket while a taxi passenger is aboard removes the tip of that fare.

### Tasks: active list, gigs, events, challenges (`MissionSystem`, `systems/missions/tasks/`, `data/tasks.js`)

**Active list (MissionSystem).** `missions.jobs` holds up to 4 accepted jobs (`TASKS.maxActive`), each with its own state machine, stage, timer and per-job load progress (`job._loadT`). One is **tracked** (`missions.trackedId`); `state.job` / `missions.job` is the tracked job, `targetPoint()` returns its target, and the waypoint arrow, minimap line and HUD order card follow it. Tab cycles tracking (`cycleTrack`), `track(id)` sets it, a new order or gig becomes tracked when accepted (challenges and the "head to event" task do not take tracking unless nothing is tracked), and when the tracked job ends the next one with a target takes over. API: `addJob(job, { track })`, `canAccept(descOrJob)`, `abandon(jobOrId)`, `progress(job)` (count stages), `failJob`, `completeJob`, `taskList()` (cached rows for the HUD and the app), `slotsUsed()`, `capacityUsed()`, `abandonPenalty(job)`. Existing events still fire per job; `startJob`, `shiftStage`, `finishShift` keep working for the careers. `careers.*` use `missions.jobOfCareer('taxi'|'courier'|'bus')` instead of `missions.job`.

Rules:
- **Slots:** 4 total. A taxi shift that is waiting for fares holds one slot (a fare or bus shift is one job). The list shows a row per job (plus a pseudo row for an idle taxi shift).
- **Shifts are exclusive:** a taxi, bus or tow shift cannot start while orders or gigs are active ("Finish or abandon your orders and gigs before a shift"), and while a shift runs no order or gig can be accepted ("You are on a shift"). Taxi fares of the running shift are fine. Challenges and the event "head there" task are passive and always allowed while a slot is free.
- **Capacity is shared:** a pickup needs `vehicle capacity - cargo already loaded for other jobs >= its size` (on foot capacity is 1, a van 6 or 8, a cargo bike 2). The HUD hint says how much room is free.
- **Failure is per task:** a timer expiry or abandon fails only that job. Death and busting fail every job except challenges and event tasks.
- **Abandon penalties (shown in the app):** courier order = a failed delivery in the rating; gig = none, or -1 LQ once you hold their things; contact mission = 45 s cooldown; taxi fare = failed fare; shift = the shift penalty.
- **Persistence:** jobs with `persist: true` (courier orders, gigs, challenges, event tasks) are written to `state.tasks.active` every second and on every change, and restored on load with their stage, timer and tracked flag. Contact missions, taxi, bus and tow shifts and steal orders hold vehicle references and are **intentionally not saved**. Available gigs/offers are regenerated; running city events and their cooldowns are saved.
- **New stage actions:** `visit` (reach the marker), `wait` (stay for `loadTime` s), `hold` (survive: the timer ends in success), `count` (progress from events). `job.fixed` pays `reward * (0.9 + 0.2 * time fraction)` through Charm with no tip, plus `job.lq`.

**TaskBoard (`missions.board`)** owns what can be accepted: `gigs`, `challenges`, `events`, and `entries()` (one list sorted by distance: gigs, courier offers, taxi stands (and a live hail), the nearest bus lines' first stops, events, challenges) and `pins()` (positions for the minimap, full map and world pins). `acceptEntry(entry)` accepts any of them. Debug/test hooks: `forceGig(tpl)`, `spawnGig(opts)`, `forceChallenge(tpl)`, `startEvent(kind)`.

**Street gigs** (`tasks/gigs.js`, 12 templates: groceries for a neighbour, forgotten laptop to Aarhus Universitet, jump-start, dog walk through a park (3 waypoints), flyer run (4 corners), sofa (capacity 2), prescription from a local apotek, library books to Dokk1, birthday cake, flat tyre, flowers, tourist from Aarhus H, parcel from a kiosk). Places are real Aarhus POIs and landmarks, people and dogs are fictional, each template falls back to another when the area has no matching place. Walk or ride up (9 m) and press **E** for the offer card, **Y** accepts.
- Spawn: the board keeps **4-6 gigs within 600 m** of the player and **at least one within 250 m** (about 30 s of riding at 7.5 m/s), checks every 1.5 s, refills 1 per check (2-3 when fewer than 4 are near, a burst of up to 6 at start), hard cap 9, gigs live 170-300 s and are dropped when left more than 1.5 km behind. With an event within 1.4 km, 40% of spawns go inside its area.
- Pay: 40-200 kr (jump-start 40-62, groceries 45-75, flyers 60-95, dog walk 70-110, laptop 85-125, tourist 90-135, sofa 130-200) and sometimes +1 LQ, times (1 + event boost). Countdown starts at accept: about `distance / 4.2 m/s x 1.55 + 45 s + 12 s per stage`.
- Pager pings for new gigs within 420 m are throttled to one per 40 s.

**City events** (`data/tasks.js` `EVENT_RULES`, scheduled on the economy clock; 1 real s = 1 game minute; weekday 0 = Monday, the game starts Monday 08:00; checked every 3 s with a per-check chance):

| event | when | where | length | boost | taxi surge |
|---|---|---|---|---|---|
| Rain | any time, about 1 per 30 real min, 5 h cooldown | citywide | 2-4 h | +30% | x1.25; grip x0.82 on all vehicles |
| Concert | Wed-Sun 20:30-22:30 | Train or Musikhuset (260 m) | about 3 h | +50% | x1.5 |
| AGF match | Sat-Sun 12:30-15:00 | Ceres Park (420 m) | about 3.5 h | +40% | x1.4 |
| Bar rush | Thu-Sat 21:00-23:30 (Friday +60%, others +45%) | Latinerkvarteret or Jaegergaardsgade (380 m) | about 4 h | +45-60% | x1.45-1.6 |
| Julemarked | December (game day 0 is 1 Dec 2025, so the first 24 game days) 11:30-16:00 | Store Torv by the Domkirke (300 m) | about 5 h | +35% | x1.3 |

An event announces itself with a pager line and a HUD banner "EVENT: ...", a glowing disc on the world, minimap and full map, and a chip in the HUD task stack with the time left. Inside the area (rain: everywhere) courier offers (`o.event`, reward x (1 + pay), up to 2 extra offers per event, offers 40% faster), gigs and taxi fares (hails are pulled to the area, meter x surge, title "Taxa x1.5") pay more. "Head there" (accept an event in the list) adds a small passive task with a 25 kr arrival bonus.

**Quick challenges** (`tasks/challenges.js`): one is offered every 150-260 s (first after 40 s, max 2 on offer, offer lives 150 s) by pager and in the Tasks tab: reach a landmark in N s (about 60-100 kr, +1 LQ), ride the Ringgaden (5 checkpoints, 150 kr, +2 LQ), no red lights for 10 min (100 kr, +2 LQ; only `redLight` tickets fail it), 5 deliveries with no fine (140 kr; any fine fails it), 3 deliveries in Frederiksbjerg (120 kr). They count `job:completed` (orders) and `police:ticket`.

**UI.** HUD: a compact stack under the money panel (icon by type, short name, distance or progress, countdown orange under 60 s and red under 15 s, tracked row highlighted, event chips below). Accepted courier rows also show delivery distance and quoted pay. Minimap: pins by type, event discs, dim rings for other active targets, a line to the tracked target. Job app **Tasks** tab: active rows (Enter tracks, X abandons, penalty shown) then a Nearby list sorted by distance (Enter accepts). Courier offers show the distance to pickup, delivery distance and quoted pay. Full map **M**: all pins, event areas, legend, Up/Down selects, Enter accepts or tracks, X abandons, details panel, mouse clicks.

**Balance of tasks.** A 500 m courier order quotes about 72 kr and a 1 km order about 118 kr at the starting rating. Gigs pay 40-200 kr for 1-5 minutes of work, and challenges pay 60-150 kr plus LQ. Events lift earnings by about a third while they last. A bike red-light fine costs 400 kr.

### Traffic rules and police (`src/systems/police/traffic/`, `TrafficSystem.signals/limits`)
- Signals API: `traffic.signals.approach(from,to)`, `stateOf(ap)` (0 green, 1 amber, 2 red), `redAge(ap)`, `nearby(x,y,r,out)`. Limits API: `traffic.limits.get(a,b)` km/h; AI cruises at the posted limit x 0.82..1.02 and stops at red.
- Fines (`police/traffic/config.js` `RULES`): red light 2,000 kr (bike 1,000), speeding 1,000-4,000, ramming 1,500, pavement 800, wrong way 1,500 (bike 500), injury 8,000, kill 25,000, driving while banned 3,000, **all multiplied by `RULES.FINE_SCALE` (0.4)**. Clips: 3 clips on the licence is a 240 s ban on cars (bikes stay allowed; `Player.tryEnter` refuses non-bike vehicles while `police.isLicenceBanned()`); one clip decays per 600 s clean.
- Speed cameras are parked "fotovogn" vans (`v.fotovogn`, mass 90 so they do not slide; never enterable and not stealable) and one AI patrol car (`v.patrol`). Players can never use either with theft off (`playerMayUse`). With theft on, stealing a patrol car adds `policeCarjack` heat.
- HUD shows the posted speed-limit sign, a ticket popup, the clip count and the ban timer.

### Home and rent (`economy/HomeService.js`)
One real second is one in-game minute (a day is 24 real minutes, a week 2.8 hours). Rent 1,200 kr falls due Monday 00:00 (first week prepaid); reminder the day before; auto-debited when affordable, otherwise one week of arrears, then late (days 0-1), warning (2-3), evicted (day 4+: no sleep, -3 LQ per day) until paid. Sleep skips to 07:00, heals, +2 LQ. E at the door opens the home overlay (sleep, pay rent, garage, housing upgrades to Frederiksbjerg 2,400 kr/week and Aarhus Ø).

### Vehicles (`economy/vehicles/VehicleService.js`)
E on a shop pad opens the dealer overlay: buy one per type, rent for 1–3 days, or repair for 12 kr per missing health point (half price while insured). Owned motor vehicles have weekly insurance. Owned purchases respawn at home in realistic mode and can be retrieved from the home garage in classic mode. In both game modes **J → Rent** books nearby pickup for 4, 12 or 24 game hours. Up/Down chooses a vehicle, +/− changes duration and Enter books. The tab, duration, vehicle rows and booking button also respond to taps. The catalog comes from positive `rentPerDay` entries in `data/vehicles.js` for vehicles the player can enter. Prices are prorated and rounded up to whole kroner. A licence suspension still blocks rentals that require a driving licence.

`economy.fleet.getDeliveryOffers(hours)` quotes the catalog and `rentNearby(type, hours)` books through the same payment, extension and expiry logic as the dealer. A new booking places the vehicle in clear space within 50 m of the player, or reports that pickup space is unavailable. A live rental of the same type is extended in place. Bookings save immediately in the existing `state.economy.rentals` format, and active rentals respawn at the home door on load. At `endsAt` the rental returns automatically, even if the player is still driving. The existing `economy:vehicleRented` payload reports app durations as fractions of a day.

Vehicles are `owned`, `rentedBy: 'player'` or `jobVehicle`. See **Roadside assistance** for disabled vehicles and recovery.

The road and parked traffic mixes include `electriccar`, `stationcar`, `van`, `scooter`, and `motorbike`. The same IDs are sold and rented at dealers. `van` and `scooter` keep their save IDs. Both motorized two-wheelers accelerate faster and weigh less than everyday cars. `motorcycle` marks the motorbike's two-wheel sprite and wreck silhouette, while the existing driving-licence rules apply to it.

### Roadside assistance (`RoadsideSystem`, `careers/tow.js`, `data/roadside.js`)

- **Traffic.** Every 55–95 simulated seconds, dispatch looks for a suitable AI car to stop off-camera at a clear roadside spot. Traffic releases it from its AI/recycling pool so it can be reserved by a shift. Cars flash amber at all four corners. Up to three incidents can be active. Unclaimed vehicles clear after 210 seconds. If a shift has no nearby ambient incident, dispatch finds a clear kerb 100–420 m from the depot and supplies a customer.
- **Recovery.** After 18–30 accumulated minutes driving an owned or rented motor vehicle above 2 m/s in a session, mechanical failure disables it. Collision breakdowns still depend on the Mayhem option. `J → SOS` dispatches a truck for a registered disabled vehicle. Owned recoveries issue a single 300 kr `kind: 'tow'` bill on dispatch and save it immediately. After six seconds the vehicle is repaired at home (depot fallback). The service reinstates a rental nearby for free under the original expiry. The existing rental return can still occur during a call. The player's owned pedal cycles recover automatically for free after collision damage. The company handles its own shift vehicles.
- **Finding the vehicle.** Recovery places a rental replacement on a kerb spot 10-30 m from the player (`_nearSpot`: not covered, building, water or occupied; open-ground ring fallback). Owned vehicles go to the home parking spot or the depot. Every recovery calls `track(vehicle, label)`; **F** (`findMine()`) tracks the nearest owned or rented vehicle and cycles. `guidePoint()` feeds a blue `vehicle` task icon: world pulse and icon above the car, HUD minimap pin and edge arrow, full-map pin. It clears when the player gets in, after 300 s, or when the vehicle is destroyed. The pager names the street (`world.streetAt`) and distance.
- **Shift.** The fictional SOS depot uses the real container harbour landmark in Aarhus Havn. Start in the SOS or Tasks tab or from its map pin. The supplied flatbed is a non-stealable job vehicle. Each shift reserves a normal MissionSystem task slot and follows the truck, breakdown and depot through the HUD, J Tasks and M map. Stop within 9 m of the breakdown, below 1 m/s, for 1.5 s to load. Stop within 14 m of the depot the same way to unload. The car rides on the flatbed outside collision handling. Three deliveries complete a shift; each pays 240 kr through `REQUEST_PAY` and uses the usual garnishment. Abandoning keeps completed pay. The active shift is transient; totals `state.jobs.tow = { shifts, tows, earned }` persist and default for old saves.
- **API.** `systems.roadside.requests()` lists disabled player vehicles with fee and dispatch state; `call(vehicle)` requests recovery. The tow career uses `claim(origin)`, `load(vehicle, truck)`, `release(vehicle)` and `deliver(vehicle)`. The app and TaskBoard call `careers.tow.startShift()` and the app calls `endShift()`. The existing shift events carry `career: 'tow'`. Live vehicle damage and incidents follow the existing transient vehicle lifecycle on reload; dispatched bills survive through the normal bill save.

### Money: bills, loans, gambling (`economy/Bills.js`, `economy/Loans.js`, `data/finance.js`, `systems/gambling/**`, `scenes/GamblingScene.js`)
**Bills.** A traffic fine is not charged at once: `police/traffic/index.js issue()` calls `economy.bills.issue({kind:'fine', label, amount})` and emits `police:ticket` with `billId`/`dueLabel`. HUD popup: "BILL kr 400 · due Thu"; a small "BILLS kr X" line sits next to the money (orange when late, red in inkasso). Timeline (game days, `BILLS` in `data/finance.js`): due in 7 days; each missed due date is a reminder ("rykker": +100 kr fee, due again in 3 days); after 3 reminders the next missed due date goes to debt collection ("inkasso", +500 kr fee, collector "Krav & Klem Inkasso"). While any bill is in collection the collector garnishes 30% of every job payout (positive `REQUEST_PAY` whose reason does not start with `loan`, `gamble`, `bet` or `refund`), oldest debt first (`economy:garnished`). Pay in full in the J app Bills tab (Enter, A = all you can afford); the tab also lists active loans. `infiniteMoney` auto-pays a bill the moment it is issued. Not bills: the busted fine, hospital bill and rent (rent keeps its own auto-debit / arrears flow), which stay instant.
**Quick loans (kviklån).** "Kvikke Kasper" (invented, satirical; always available, no option, money only: no LQ effect). 1,000-10,000 kr in 1,000 steps, paid out instantly. Setup fee 149 kr + 6% is added to the debt, 30% interest per week compounding, 4 equal weekly instalments (annuity), max 2 active loans. Example: 5,000 kr -> debt 5,449 -> 4 x 2,516 = 10,064 kr, APR (ÅOP, effective annual) about 674 million percent, shown honestly with the schedule in the Loans tab. The instalment auto-debits at midnight every 7 days; if the money is missing the instalment becomes a collection bill at once (+500 kr fee) and the schedule goes on. Settle early (Enter on your loan) pays the remaining balance, no penalty. Loan money never counts as earnings or income and is never garnished. Pager ads ("Kvikke Kasper", Danish): at most ONE per in-game day, hourly chance 5% (14% when money < 300 kr, 20% when a bill is overdue).
**Gambling** (option `gambling`; invented names, no brands; money only; stakes use category `gambling`, wins are not earnings and are never garnished). Venues come from real OSM POIs: scratch cards at kiosks and supermarkets (name matches kiosk, nærbutik, kolonial, SuperBrugsen, Letkøb, Netto, Føtex, Kvickly, Meny, købmand, 365discount; bakeries and co-ops excluded; no foreign chains), slot machines in bars within 300 m of Latinerkvarteret and Jægergårdsgade. World pins (green card, magenta machine) with E within 3.5 m opens `GamblingScene`. Maths in `gambling/games.js` (seedable `rng`, analytic RTP in the tables):
- Scratch "Skrab & Vind" (20 / 50 / 100 kr): 6 cells, three equal symbols win; prizes 1x 14%, 2x 5%, 3x 3%, 5x 1.6%, 10x 0.4%, 20x 0.15%, 50x 0.04%. **RTP 50%** (analytic). The result is decided at purchase; closing the card early still pays.
- Slot "Fyrtårnet" (stakes 10-200): 3 reels x 3 rows, middle payline; three equal symbols pay 2/4/8/20/50/100x (Cykel, Kaffe, Bus, Bølge, Stjerne, Krone), two Krone pay 1x. **RTP 70%**. 40% of LOSING spins are dressed as a near miss (two equal symbols, the third reel teases the missing one one row off). Symbols are drawn from primitives.
- Betting ("Bookie Bjarne", Bets tab): AGF match win/draw/lose at x1.85 / x3.20 / x2.60 (true chances 45/25/30%, RTP 78-83%), settled with a random result when the next `match` city event ends (`tasks:eventEnded`); "an event (rain, concert, bar rush, match, Christmas market) starts within 6 h (rain 12 h)" with odds 0.78 / p where p is computed from the real schedule in `data/tasks.js` EVENT_RULES (`eventStartProb`), settled by `tasks:eventStarted`, lost at the deadline; only offered when 3% <= p <= 60%. Stakes 20-500, max 8 open bets, bets persist in `state.gambling`.
RTP verification: `node scripts/money-test.mjs <url>` simulates 10,000 and 200,000 plays with a seeded RNG (scratch 50.3%, slot 69.8% at 200k).

### Balance (realistic but fun)
Sampled 75 starter offers across 25 road nodes with the city bike. The time estimates use a 5.5 m/s riding average and include the ride to pickup.

| order | average pickup route | average delivery route | average quote | estimated time |
|---|---:|---:|---:|---:|
| Bike run | 484 m | 410 m | 65 kr | 168 s |
| Regular | 858 m | 909 m | 112 kr | 326 s |

The mixed sample works out to roughly 300 kr in quoted pay per game day at 60% working time, before completion adjustments or tips.

Decisions:
- `RULES.FINE_SCALE = 0.4`: a bike red light costs 400 kr (about 0.7-1.1 days of courier income), a car red light 800 kr (1.5-2 days at 60% duty, about 1.5 non-stop), speeding 400-1,600 kr, injury 3,200 kr. A fine always stings but money floors at 0 (no debt) and the bike plus the job app always earn again, so there is no soft-lock. Realistic raw amounts stay visible in the config for the full-scale mode (`FINE_SCALE 1`).
- Fines are bills now: nothing is paid at the offence, so a fine no longer drains a tiny balance. The real pressure is 7 days to pay, then 100 kr per reminder (3x) and 500 kr + 30% garnish of job pay in inkasso, so ignoring a 400 kr bike fine costs about 1,200 kr by day 16 and slows income. Pay from the Bills tab while it is cheap.
- Quick loans are deliberately a trap: 5,000 kr costs 10,064 kr in 4 weeks (about 5 days of steady courier income per 1,000 kr borrowed), and a missed instalment adds 500 kr and garnishing. Gambling returns 50% (scratch), 70% (slots) and about 78-83% (bets): the house always wins in the long run.
- Starting money in realistic games is the character value plus 250 kr (450-650 kr): about one early fine of buffer, low enough to need work. The first week of rent is prepaid.
- At the sampled starter rate, 1,200 kr weekly rent takes about four game days of part-time courier work. A 200 kr e-bike rental costs about two regular orders of gross pay. Buying the 9,000 kr e-bike is a longer-term goal.
