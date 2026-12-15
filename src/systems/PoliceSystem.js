/**
 * PoliceSystem: crime -> heat (levels 1-5), traffic stops, pursuit, roadblocks, helicopter, escape spots, busting.   OWNER: police specialist
 *
 * TWO SIZES OF HUNT (core/options.js)
 *  - LIGHT (every game, also the realistic default): only SERIOUS traffic offences raise heat (reasons T.lightReasons: fleeStop,
 *    extremeSpeed, hitRun, policeHit), the wanted level is capped at 2 (patrol cars only: no roadblocks, no helicopter).
 *    Ordinary speeding / red lights are still plain bills and never start a hunt (noSpeedingTickets / noRedLightTickets stop even the
 *    serious versions). Other crime events (EV.CRIME, theft...) are ignored there.
 *  - FULL (theft, criminalMissions or mayhem on = heavyPursuit()): every crime adds heat, levels 1-5, roadblocks from level 3,
 *    helicopter from level 4, bigger bust fine.
 *
 * HEAT
 *  - `state.heat` is 0..5.99, level = floor(heat). Crimes add weighted heat (see police/tuning.js `crimeHeat`).
 *    Sources: EV.CRIME { type, severity }, EV.VEHICLE_STOLEN (carjack / parked), ramming traffic or police
 *    (EV.VEHICLE_DAMAGED), destroying vehicles (EV.VEHICLE_DESTROYED), carjacking a police car, mayhem damage, and the serious
 *    traffic offences (traffic stop, hit-and-run, extreme speeding: see below).
 *    If a CRIME carries `severity` the heat is severity * severityScale[type] (default 1; pedestrianHit 0.5,
 *    vehicleHit 0.25 because traffic reports severity 1|2), otherwise crimeHeat[type] (default 0.5).
 *  - streetSmarts via ctx.systems.economy.getEffects(): heatGain multiplies gain, heatDecay multiplies decay rate and
 *    divides the search delay (both fall back to 1).
 *  - Decay only happens while no police unit and no helicopter has line of sight. After `searchDelay` s unseen the
 *    system enters the SEARCHING phase and heat falls; each level drop is followed by a shorter pause (one level
 *    at a time). Being seen or committing a crime aborts the search. Where the player was last seen is the SEARCH ZONE
 *    (getSearchZone(), drawn on the minimap and the M map): unseen units drive there and comb the area, they do not know the live position.
 *
 * TRAFFIC STOP (police/TrafficStop.js): a patrol that sees extreme speeding or a dangerous red light pulls up with lights, HUD "PULL OVER".
 *  Stop near it within 9 s = the normal fine (a bill). Drive away = heat +1.1 (level 1), the patrol joins the chase.
 *  HIT-AND-RUN: injuring a pedestrian/cyclist or smashing a car and leaving the scene (35 m, after 4 s) = heat +1.1 (+2.0 for a fatal accident).
 *
 * PURSUIT
 *  - Cars per level [0,1,2,3,4,6]. Level 1 shadows the player (pull-over style), level 2 splits into followers and interceptors that
 *    aim ahead of the heading, level 3+ rams / PITs. Cars spawn off-screen on the drive graph and chase via world.drive.path() (A*).
 *  - ROADBLOCKS (full game, level 3+: 1/2/3 at levels 3/4/5): 2-4 parked patrol cars across a street 300-600 m ahead of the
 *    heading (a drive-graph walk), police tape, taken down after 70 s. The cars are heavy: ramming through costs damage.
 *  - HELICOPTER (full game, level 4+, police/Helicopter.js): follows the player with a moving searchlight; while the light is on
 *    you (not under a roof) you are SEEN, so heat does not cool.
 *  - ESCAPE: a hideout (real P-hus, data/hideouts.js): stay still and out of sight 4 s and heat falls 0.55/s. A repaint workshop
 *    (fictional): drive in unseen, pay 250 + 120 per level and the heat is cleared. Both are shown on the map while wanted.
 *  - Busted: police within 7 m and player slower than 1.5 m/s for 2 s (or an officer catching a player on foot, ~0.8 s).
 *    The fine is a BILL (economy.bills via trafficRules.issueFine): (3000 + 2000*level) * FINE_SCALE. An own vehicle goes to the
 *    impound lot (police/Impound.js, collect on foot for a fee), a stolen/rented one is returned. Heat is cleared and GameScene
 *    respawns the player at the police HQ (Politigården) on EV.BUSTED. No jail.
 *
 * PUBLIC API (ctx.systems.police)
 *  getHeat()            -> number 0..5.99
 *  getLevel()           -> integer 0..5
 *  maxLevel()           -> 2 (light hunt) or 5 (full game)
 *  addHeat(amount, reason)  raise heat (positive amounts get the streetSmarts reduction; negative lowers it). The light hunt ignores
 *                       reasons that are not serious traffic offences.
 *  clearHeat(reason)    set heat to 0, police stand down (no ESCAPED event)
 *  beginStop(patrolVehicle, { type, label, bill }) -> boolean   start a traffic stop (traffic rules call it)
 *  watchHitRun(x, y, severe)   the player just hurt someone / crashed: leaving the scene starts a hunt
 *  getStop()            -> { state, left, total, hold, reason } | null
 *  getHeli()            -> { x, y, spot: {x,y}, sees } | null
 *  getSearchZone()      -> { x, y, r } | null (heat > 0 and not currently seen)
 *  getPlaces()          -> { hideouts, workshops, impound }  (map markers; shown while wanted / while something is impounded)
 *  getHide()            -> { inside, t (0..1 of the hide wait), dropping }
 *  getImpounded()       -> [{ type, fee, day }]
 *  interactPrompt()     -> string | null   ("[E] Collect your ... from the pound")
 *  isPursuit()          -> true while level >= 1 and police still see / recently saw the player
 *  isSearching()        -> true while police lost the player and heat is decaying
 *  isBusted()           -> true during the short post-bust grace window
 *  getLicence(), isLicenceBanned()   traffic-rules module (police/traffic/; also state.licence)
 *  nearestUnitDistance() -> metres to the nearest active police car / officer (Infinity if none)
 *  Missions "escape the police": start by addHeat(), succeed on POLICE_EV.ESCAPED (or getLevel() === 0).
 *
 * Listens: EV.CRIME, EV.VEHICLE_STOLEN, EV.VEHICLE_DAMAGED, EV.VEHICLE_DESTROYED, EV.PLAYER_DIED, EV.PLAYER_RESPAWNED
 * Traffic rules (all modes): bills via economy.bills + POLICE_EV.TICKET / POLICE_EV.LICENCE, see police/traffic/index.js
 * Emits:   EV.HEAT_CHANGED { heat, level, prevLevel, reason }, EV.BUST_PROGRESS { t }, EV.BUSTED { fine, level, vehicle, vehicleName },
 *          EV.PAGER, EV.BANNER, EV.REQUEST_PAY (repaint / impound fees only),
 *          POLICE_EV.SEARCHING { active, t, level, delay }, POLICE_EV.PURSUIT { active, level, units },
 *          POLICE_EV.ESCAPED { level }, POLICE_EV.STOP, POLICE_EV.IMPOUND, POLICE_EV.ESCAPE_SPOT   (import POLICE_EV from './police/tuning.js')
 * State:   owns `state.heat` and `state.impound`.
 * Debug:   window.__police (installed here): see _installDebug().
 */
import { listen, EV, bus, pager } from '../core/events.js';
import { clamp } from '../core/math.js';
import { PX, DEPTH } from '../config.js';
import { heavyPursuit, maxWantedLevel, opt } from '../core/options.js';
import { simNow } from '../core/timescale.js';
import { POLICE_EV, TUNING as T } from './police/tuning.js';
import { createTrafficRules } from './police/traffic/index.js';
import { steerToward, pathTarget } from './police/chase.js';
import { SirenPool } from './police/Siren.js';
import { OfficerPool } from './police/Officer.js';
import { Helicopter } from './police/Helicopter.js';
import { TrafficStop } from './police/TrafficStop.js';
import { Impound } from './police/Impound.js';
import { resolvePlaces } from './police/Places.js';
import { fmtKr } from '../ui/theme.js';
import { PAINT } from '../data/vehicles.js';

export { POLICE_EV };

export class PoliceSystem {
  constructor(ctx) {
    this.ctx = ctx;
    this.units = []; // police cars: { v, mode: 'chase'|'block'|'leave', ... }
    this.byVehicle = new Map();
    this.sirens = new SirenPool(ctx.scene);
    this.officers = new OfficerPool(ctx.scene, ctx.world);
    this.unseenT = 0;
    this.searching = false;
    this.searchEmitT = 0;
    this.pursuit = false;
    this.bustT = 0;
    this.bustLock = 0;
    this.spawnT = 0.5;
    this.blockT = 0;
    this.pathBudget = 1;
    this.sightT = 0;
    this.pNode = -1;
    this.pNodeLive = -1;
    this.pNodeT = 0;
    this.hitCd = 0;
    this.lastBustEmit = 0;
    this.P = { x: 0, y: 0 };
    this.trafficRules = createTrafficRules(ctx); // fines hook; runs in every game mode
    this.places = resolvePlaces(ctx.world); // hideouts (P-hus), repaint workshops, impound lot
    this.stop = new TrafficStop(this);
    this.impound = new Impound(ctx, this.places);
    this.heli = new Helicopter(ctx.scene);
    this.blocks = []; // roadblocks: { cars: unit[], t, x, y, tape, passed }
    this.pNodeAhead = -1;
    this._seen = false;
    this.lastSeen = { x: 0, y: 0, t: 0 };
    this.covered = false; // inside a hideout (under a roof)
    this.hideT = 0;
    this.hiding = false;
    this.hitRun = null;
    this.mayhemCd = 0;
    this.repaintRefused = new Set();
    this.noBust = false; // debug (window.__police): never bust
    this.noSpawn = false; // debug: no new chasers / roadblocks
    this._installDebug();

    const sc = ctx.scene;
    listen(sc, EV.CRIME, (c) => {
      const k = T.severityScale[c.type]; // traffic reports severity 1|2: scale per type
      this.addHeat(c.severity != null ? c.severity * (k ?? 1) : T.crimeHeat[c.type] ?? T.crimeHeat.default, c.type);
    });
    listen(sc, EV.VEHICLE_STOLEN, (e) => this._onStolen(e));
    listen(sc, EV.VEHICLE_DAMAGED, (e) => this._onDamaged(e));
    listen(sc, EV.VEHICLE_DESTROYED, (e) => this._onDestroyed(e));
    listen(sc, EV.PLAYER_DIED, () => this._reset('died'));
    listen(sc, EV.PLAYER_RESPAWNED, () => { this.bustT = 0; });
  }

  get level() { return Math.floor(this.ctx.state.heat); }

  // ---------------- public API ----------------
  getHeat() { return this.ctx.state.heat; }
  getLevel() { return this.level; }
  isPursuit() { return this.level >= 1 && !this.searching && (this.officers.active.length > 0 || this.units.some((u) => u.mode !== 'leave')); }
  isSearching() { return this.searching; }
  isBusted() { return this.bustLock > 0; }
  /** Driving licence ("klip"): { clips, maxClips, banned, banLeft (s) }. Three clips = temporary ban on cars (bikes allowed). */
  getLicence() { return this.trafficRules.getLicence(); }
  isLicenceBanned() { return this.trafficRules.isBanned(); }

  nearestUnitDistance() {
    const P = this._playerPos();
    let best = Infinity;
    for (const u of this.units) if (u.v.alive) best = Math.min(best, Math.hypot(u.v.x - P.x, u.v.y - P.y));
    for (const o of this.officers.active) best = Math.min(best, Math.hypot(o.x - P.x, o.y - P.y));
    return best / PX;
  }

  /** Highest wanted level right now: 5 with a crime option (full game), 2 in the light hunt. */
  maxLevel() { return maxWantedLevel(); }
  getStop() { return this.stop.info(); }
  getHeli() { return this.heli.active ? { x: this.heli.x, y: this.heli.y, spot: this.heli.spot, sees: this.heli.sees } : null; }
  getPlaces() { return this.places; }
  getImpounded() { return this.impound.list; }
  interactPrompt() { return this.impound.prompt(); }
  getHide() { return { inside: this.covered, t: Math.min(1, this.hideT / T.hideWait), dropping: this.hiding }; }
  getSearchZone() {
    if (this.level < 1 || this._seen) return null;
    return { x: this.lastSeen.x, y: this.lastSeen.y, r: this._zoneR() };
  }
  /** 0..1 loudness of the nearest patrol with its siren on (SoundEffects plays a subtle wail). */
  sirenLevel() {
    const P = this.P;
    let best = Infinity;
    for (const u of this.units) if (u.mode !== 'leave' && u.mode !== 'block' && u.v.alive) best = Math.min(best, Math.hypot(u.v.x - P.x, u.v.y - P.y));
    return best === Infinity ? 0 : Math.max(0, 1 - best / (60 * PX));
  }
  beginStop(v, offence) { return this.stop.begin(v, offence); }

  /** Raise (or lower with negative) heat. Positive amounts are scaled by the economy heatGain multiplier.
   *  The light hunt (no crime option) accepts only the serious traffic offences (T.lightReasons) and stops at level 2. */
  addHeat(amount, reason) {
    if (!amount) return;
    if (amount > 0) {
      if (this.bustLock > 0 || this.ctx.player.dead) return;
      if (!heavyPursuit() && !T.lightReasons.includes(reason)) return;
      amount *= this._fx('heatGain');
      this.unseenT = 0;
      this._setSearching(false);
    }
    if (amount > 0) { (this.heatLog ||= []).push({ reason, amount: +amount.toFixed(2), t: Math.round(simNow()) }); if (this.heatLog.length > 20) this.heatLog.shift(); }
    this._setHeat(this.ctx.state.heat + amount, reason);
  }

  /** A serious traffic offence was noticed (camera flash, patrol, witness): `kind` = key of T.offenceHeat. Honours the comfort toggles. */
  offence(kind) {
    if (kind === 'extremeSpeed' && opt('noSpeedingTickets')) return;
    if (kind === 'dangerRed' && opt('noRedLightTickets')) return;
    this.addHeat(T.offenceHeat[kind] ?? 1, kind);
  }

  /** The player just injured someone / crashed into a car: staying is fine, leaving the scene starts a hunt. */
  watchHitRun(x, y, severe) {
    if (this.level >= 1 || this.ctx.player.dead) return;
    this.hitRun = { x, y, t: 0, severe: !!severe, away: 0 };
  }

  clearHeat(reason = 'cleared') { this._reset(reason); }

  // ---------------- internals: heat ----------------
  /** Economy multiplier (heatGain / heatDecay); 1 when the economy is unavailable. */
  _fx(key) {
    try {
      const f = this.ctx.systems?.economy?.getEffects?.();
      const v = f && f[key];
      return Number.isFinite(v) && v > 0 ? v : 1;
    } catch (e) { return 1; }
  }

  _setHeat(h, reason) {
    const st = this.ctx.state;
    const prev = this.level;
    st.heat = clamp(h, 0, Math.min(T.maxHeat, this.maxLevel() + 0.99));
    const lvl = this.level;
    if (lvl === prev) return;
    bus.emit(EV.HEAT_CHANGED, { heat: st.heat, level: lvl, prevLevel: prev, reason });
    if (lvl > prev) {
      if (prev === 0) { this.lastSeen.x = this.ctx.player.px; this.lastSeen.y = this.ctx.player.py; this.lastSeen.t = simNow(); this.pNodeT = 0; this.spawnT = 1.2; pager('Police have been alerted. Get out of sight!', 'crime', 'Dispatch'); }
      else if (lvl >= 4 && prev < 4 && heavyPursuit()) pager(`Heat ${lvl}: helicopter in the air!`, 'crime', 'Dispatch');
      else if (lvl >= 3 && prev < 3 && heavyPursuit()) pager(`Heat ${lvl}: roadblocks are going up!`, 'crime', 'Dispatch');
      else pager(`Heat ${lvl}: more units on the way.`, 'crime', 'Dispatch');
      for (const u of this.units) if (u.mode === 'leave' && u.dist < 700) { u.mode = 'chase'; u.path = null; }
    } else if (lvl === 0) {
      pager('The police have lost you.', 'info', 'Dispatch');
    }
  }

  _reset(reason) {
    const st = this.ctx.state;
    const prev = this.level;
    st.heat = 0;
    this.unseenT = 0;
    this.bustT = 0;
    this._setSearching(false);
    this._setPursuit(false);
    this.hitRun = null;
    this.hideT = 0; this.hiding = false;
    this.heli.despawn();
    if (prev !== 0) bus.emit(EV.HEAT_CHANGED, { heat: 0, level: 0, prevLevel: prev, reason });
    for (const u of this.units) if (u.mode !== 'stop') this._leave(u);
    this.blocks.length = 0;
    this.officers.active.forEach((o) => { o.mode = 'leave'; });
    this._emitBust(0);
  }

  _setSearching(active, t = 0) {
    if (active !== this.searching) {
      this.searching = active;
      this.searchEmitT = 0;
      bus.emit(POLICE_EV.SEARCHING, { active, t, level: this.level, delay: this._delay() });
    }
  }

  _setPursuit(active) {
    if (active === this.pursuit) return;
    this.pursuit = active;
    bus.emit(POLICE_EV.PURSUIT, { active, level: this.level, units: this.units.length });
  }

  _delay() { return Math.max(T.searchDelayMin, T.searchDelay / this._fx('heatDecay')); }

  _emitBust(t) {
    if (t === this.lastBustEmit) return;
    this.lastBustEmit = t;
    bus.emit(EV.BUST_PROGRESS, { t });
  }

  // ---------------- internals: crime detection ----------------
  _onStolen({ vehicle, method }) {
    const u = this.byVehicle.get(vehicle);
    if (u) { this._dropUnit(u, false); this.addHeat(T.crimeHeat.policeCarjack, 'policeCarjack'); return; }
    if (vehicle.patrol || vehicle.def?.tex === 'veh-police') { this.addHeat(T.crimeHeat.policeCarjack, 'policeCarjack'); return; }
    this.addHeat(method === 'carjack' ? T.crimeHeat.carjack : T.crimeHeat.parkedTheft, method === 'carjack' ? 'carjack' : 'parkedTheft');
  }

  _onDamaged({ vehicle, other, impact }) {
    const pv = this.ctx.player.vehicle;
    if (!pv) return;
    const uA = this.byVehicle.get(vehicle), uB = other ? this.byVehicle.get(other) : null;
    const unit = uA || uB;
    // MAYHEM: smashing other people's cars is a crime the police hunt (full game only; scaled by the impact)
    if (!unit && opt('mayhem') && other === pv && vehicle !== pv && impact > 3 && this.mayhemCd <= 0) {
      this.mayhemCd = 0.8;
      this.addHeat(T.mayhemDamageHeat * Math.min(3, impact / 5), 'mayhemDamage');
    }
    if (unit && (vehicle === pv || other === pv)) {
      if (unit.backT <= 0 && impact > 2) unit.backT = 0.8;
      if (this.hitCd <= 0 && pv.input.throttle > 0.3) { this.hitCd = T.rammingCooldown; this.addHeat(T.crimeHeat.policeHit, 'policeHit'); }
    }
  }

  _onDestroyed({ vehicle, x, y }) {
    if (vehicle.driver === 'player') return;
    const near = Math.hypot(this.ctx.player.px - x, this.ctx.player.py - y) < 40 * PX;
    const u = this.byVehicle.get(vehicle);
    if (u) { this._dropUnit(u, false); if (near) this.addHeat(T.crimeHeat.policeDestroyed, 'policeDestroyed'); return; }
    if (vehicle.driver === 'ai' && near) this.addHeat(T.crimeHeat.vehicleDestroyed, 'vehicleDestroyed');
  }

  // ---------------- internals: units ----------------
  _playerPos() { const p = this.ctx.player; this.P.x = p.px; this.P.y = p.py; return this.P; }

  _inView(x, y, pad = 60) {
    const w = this.ctx.scene.cameras.main.worldView;
    return x > w.x - pad && x < w.right + pad && y > w.y - pad && y < w.bottom + pad;
  }

  _newUnit(v, mode) {
    const u = { v, mode, path: null, pi: 0, repathT: 0, los: false, losT: Math.random() * 0.3, dist: 9999, side: Math.random() < 0.5 ? -1 : 1,
      backT: 0, reverseT: 0, reverseSteer: 1, stuckT: 0, stuckCount: 0, leaveT: 0, officer: null, lights: null, block: null, wanderT: 0 };
    v.driver = 'police';
    v.tag = 'police';
    v.ai = u;
    this.byVehicle.set(v, u);
    this.units.push(u);
    this.sirens.attach(u);
    return u;
  }

  /** Remove a unit from our list; destroy the vehicle only when `remove` is true. */
  _dropUnit(u, remove) {
    const i = this.units.indexOf(u);
    if (i >= 0) this.units.splice(i, 1);
    this.byVehicle.delete(u.v);
    this.sirens.detach(u);
    if (u.officer) { u.officer.home = null; u.officer = null; }
    if (remove && !u.v.destroyed) this.ctx.removeVehicle(u.v);
    else if (u.v.driver === 'police') { u.v.driver = null; u.v.ai = null; }
  }

  _leave(u) {
    if (u.mode === 'leave') return;
    u.mode = 'leave';
    u.leaveT = 0;
    u.path = null;
    const g = this.ctx.world.drive, v = u.v;
    const a = g.nearest(v.x, v.y, 300), b = g.randomNodeInRing(v.x, v.y, 1200, 2400);
    if (a >= 0 && b >= 0) { u.path = g.path(a, b, 2500); u.pi = 0; }
  }

  _spawnChaser() {
    const w = this.ctx.world, g = w.drive, P = this.P;
    for (let t = 0; t < 10; t++) {
      const n = g.randomNodeInRing(P.x, P.y, T.spawnRingMin, T.spawnRingMax);
      if (n < 0) continue;
      const x = g.x[n], y = g.y[n];
      if (this._inView(x, y, 120) || w.isBuilding(x, y)) continue;
      const nb = g.und[n][0];
      const ang = nb ? Math.atan2(g.y[nb.to] - y, g.x[nb.to] - x) : 0;
      const v = this.ctx.spawnVehicle('police', x, y, { angle: ang, driver: 'police' });
      this._newUnit(v, 'chase');
      return true;
    }
    return false;
  }

  /** Walk the drive graph ahead of the player's heading for 300-600 m and park a line of patrol cars across the last street. */
  _spawnRoadblock() {
    const w = this.ctx.world, g = w.drive, P = this.P, pl = this.ctx.player;
    if (this.pNodeLive < 0) return false;
    const spd = Math.hypot(pl.vx, pl.vy);
    for (let attempt = 0; attempt < 5; attempt++) {
      const ha = spd > 3 * PX ? Math.atan2(pl.vy, pl.vx) + (Math.random() - 0.5) * 0.5 : Math.random() * Math.PI * 2;
      const hx = Math.cos(ha), hy = Math.sin(ha);
      const want = (T.roadblockAhead[0] + Math.random() * (T.roadblockAhead[1] - T.roadblockAhead[0])) * PX;
      let cur = this.pNodeLive, prev = -1, dist = 0, edge = null;
      for (let step = 0; step < 240 && dist < want; step++) {
        let best = null, bs = -9;
        for (const e of g.und[cur]) {
          if (e.to === prev) continue;
          const dx = g.x[e.to] - g.x[cur], dy = g.y[e.to] - g.y[cur], l = Math.hypot(dx, dy) || 1;
          const sc = (dx * hx + dy * hy) / l + Math.min(0.25, e.w / 400) + Math.random() * 0.15; // wide streets are the "key streets"
          if (sc > bs) { bs = sc; best = { to: e.to, w: e.w, l, dx, dy }; }
        }
        if (!best || bs < -0.3) break;
        edge = { a: cur, w: best.w, dx: best.dx, dy: best.dy, l: best.l };
        dist += best.l; prev = cur; cur = best.to;
      }
      if (!edge || dist < T.roadblockAhead[0] * PX * 0.8) continue;
      const x = g.x[edge.a] + edge.dx / 2, y = g.y[edge.a] + edge.dy / 2;
      if (this._inView(x, y, 100) || w.isBuilding(x, y) || Math.hypot(x - P.x, y - P.y) < 1500) continue;
      const road = Math.atan2(edge.dy, edge.dx);
      const px = -Math.sin(road), py = Math.cos(road);
      const width = Math.max(edge.w, 40);
      const n = clamp(Math.round(width / (4.2 * PX)), 2, 4), step = width / n;
      const cars = [];
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2) * step;
        const cx = x + px * off, cy = y + py * off;
        if (w.isBuilding(cx, cy)) continue;
        const v = this.ctx.spawnVehicle('police', cx, cy, { angle: road + Math.PI / 2 + (i % 2 ? 0.12 : -0.12), driver: 'police' });
        v.mass *= T.roadblockMass;
        const u = this._newUnit(v, 'block');
        u.v.input.handbrake = true;
        cars.push(u);
      }
      if (!cars.length) continue;
      const tape = this.ctx.scene.add.graphics().setDepth(DEPTH.vehicle - 1);
      const len = width + 10 * PX, seg = 2 * PX;
      for (let k = 0; k * seg < len; k++) {
        const o0 = -len / 2 + k * seg;
        tape.lineStyle(3, k % 2 ? 0xffffff : 0xe23b2e, 0.95).lineBetween(x + px * o0 + Math.cos(road) * 3 * PX, y + py * o0 + Math.sin(road) * 3 * PX, x + px * (o0 + seg) + Math.cos(road) * 3 * PX, y + py * (o0 + seg) + Math.sin(road) * 3 * PX);
      }
      const blk = { cars, t: T.roadblockLife, x, y, tape, near: false };
      cars.forEach((u) => { u.block = blk; });
      this.blocks.push(blk);
      return true;
    }
    return false;
  }

  _removeBlock(b) {
    const i = this.blocks.indexOf(b);
    if (i >= 0) this.blocks.splice(i, 1);
    for (const u of b.cars) {
      if (!this.units.includes(u) || u.mode !== 'block') continue;
      u.block = null;
      if (this._inView(u.v.x, u.v.y, 60)) this._leave(u); else this._dropUnit(u, true);
    }
    b.tape?.destroy();
    b.tape = null;
  }

  _updateBlocks(dt) {
    const P = this.P, want = heavyPursuit() ? T.roadblocksPerLevel[this.level] : 0;
    for (let i = this.blocks.length - 1; i >= 0; i--) {
      const b = this.blocks[i];
      b.t -= dt;
      const d = Math.hypot(b.x - P.x, b.y - P.y);
      if (d < 500) b.near = true;
      const alive = b.cars.some((u) => this.units.includes(u) && u.mode === 'block');
      if (b.t <= 0 || !alive || this.level < 3 || (b.near && d > 1700)) this._removeBlock(b);
    }
    while (this.blocks.length > want) this._removeBlock(this.blocks[0]);
  }

  _countMode(mode) { let n = 0; for (const u of this.units) if (u.mode === mode) n++; return n; }

  _manageSpawns(dt) {
    if (this.noSpawn) return;
    const lvl = this.level, P = this.P;
    const wantCars = T.carsPerLevel[lvl];
    this.spawnT -= dt;
    if (this.spawnT > 0) return;
    this.spawnT = T.spawnInterval;
    const chasers = this._countMode('chase');
    if (lvl >= 1 && chasers < wantCars && !this.bustLock) { this._spawnChaser(); return; }
    if (chasers > wantCars) { // stand surplus units down, farthest first
      let far = null;
      for (const u of this.units) if (u.mode === 'chase' && (!far || u.dist > far.dist)) far = u;
      if (far) this._leave(far);
    }
    const wantBlocks = heavyPursuit() ? T.roadblocksPerLevel[lvl] : 0;
    if (this.blocks.length < wantBlocks && !this.bustLock) this._spawnRoadblock();
  }

  _repath(u) {
    const g = this.ctx.world.drive, v = u.v;
    const a = g.nearest(v.x, v.y, 300);
    let target = this.pNode;
    if (u.mode === 'stop') target = this.pNodeLive;
    else if (this._seen && u.side > 0 && this.level >= 2 && this.pNodeAhead >= 0) target = this.pNodeAhead; // interceptors aim ahead of the heading
    else if (!this._seen && Math.hypot(v.x - this.lastSeen.x, v.y - this.lastSeen.y) < this._zoneR() * 0.6) { // in the search zone: comb it
      const n = g.randomNodeInRing(this.lastSeen.x, this.lastSeen.y, 8 * PX, this._zoneR());
      if (n >= 0) target = n;
    }
    u.path = a >= 0 && target >= 0 ? g.path(a, target, 2500) : null;
    u.pi = 0;
    u.repathT = 1.2 + Math.random() * 0.6;
  }

  _driveUnit(u, dt) {
    const v = u.v, pl = this.ctx.player, pv = pl.vehicle, P = this.P, w = this.ctx.world, lvl = this.level;
    const inp = v.input;
    const dx = P.x - v.x, dy = P.y - v.y;
    u.dist = Math.hypot(dx, dy);
    u.losT -= dt;
    if (u.losT <= 0) { u.losT = 0.25 + Math.random() * 0.1; u.los = w.lineOfSight(v.x, v.y, P.x, P.y, 16); }

    if (u.mode === 'block') {
      inp.throttle = 0; inp.steer = 0; inp.handbrake = true;
      if (u.dist < 90 && sp(pl) > 2 * PX) { u.mode = 'chase'; u.block = null; }
      return;
    }
    if (u.mode === 'leave') {
      u.leaveT += dt;
      v.mods.speed = 0.8;
      const tgt = pathTarget(u, w.drive);
      if (tgt) steerToward(v, tgt.x, tgt.y, 0.6); else steerToward(v, v.x - dx, v.y - dy, 0.6);
      return;
    }
    v.mods.speed = u.mode === 'stop' ? 1 : 1 + 0.05 * lvl + clamp((u.dist - 320) / 1500, 0, 0.25);
    v.mods.accel = 1.1;
    if (u.reverseT > 0) { u.reverseT -= dt; inp.throttle = -1; inp.steer = u.reverseSteer; inp.handbrake = false; return; }
    if (u.backT > 0) { u.backT -= dt; inp.throttle = -0.8; inp.steer = u.side * 0.5; inp.handbrake = false; return; }
    if (!pv && u.dist < 24 * PX && u.los) { // player on foot nearby: park up and send an officer
      inp.throttle = 0; inp.steer = 0; inp.handbrake = true;
      if (!u.officer && this.officers.active.length < T.maxOfficers) {
        const e = v.exitPoint();
        u.officer = this.officers.spawn(e.x, e.y, u);
      }
      return;
    }
    let tx, ty, cap = 1;
    const direct = u.los && u.dist < 300 && (!this.covered || u.dist < T.hideSight || u.mode === 'stop');
    if (direct) {
      tx = P.x + pl.vx * 0.35; ty = P.y + pl.vy * 0.35;
      if (pv && lvl >= 3 && u.dist < 16 * PX) { // PIT: aim at the player's rear quarter
        const c = Math.cos(pv.angle), s = Math.sin(pv.angle);
        tx = pv.x - c * pv.len * 0.45 - s * u.side * pv.wid * 0.5;
        ty = pv.y - s * pv.len * 0.45 + c * u.side * pv.wid * 0.5;
      }
    } else {
      u.repathT -= dt;
      if ((u.repathT <= 0 || !u.path) && this.pathBudget > 0) { this.pathBudget--; this._repath(u); }
      const tgt = pathTarget(u, w.drive);
      const home = u.mode === 'stop' || this._seen ? P : this.lastSeen; // unseen units go where the player was last seen
      if (tgt) { tx = tgt.x; ty = tgt.y; } else { tx = home.x; ty = home.y; }
    }
    steerToward(v, tx, ty, cap);
    if (u.mode === 'stop' && pv && direct && u.dist < 11 * PX) { // traffic stop: tuck in behind the player and match speed, stay put when they stop
      const want = pv.speedMps * 0.9;
      inp.throttle = u.dist < 5 * PX ? -0.5 : v.speedMps < want ? 0.6 : -0.3;
      inp.handbrake = false;
    } else if (lvl <= 1 && u.mode === 'chase' && pv && direct && u.dist < 14 * PX) { // level 1: shadow the player, pull-over style
      const want = Math.max(3, pv.speedMps * 0.95);
      inp.throttle = v.speedMps < want ? 0.7 : -0.2;
      inp.handbrake = false;
    }
    if (v.speedMps < 1 && u.dist > 9 * PX) u.stuckT += dt; else u.stuckT = Math.max(0, u.stuckT - dt);
    if (u.stuckT > 1.3) {
      u.stuckT = 0; u.stuckCount++; u.reverseT = 0.9; u.reverseSteer = Math.random() < 0.5 ? -1 : 1; u.path = null;
    }
  }

  _updateUnits(dt, time) {
    this.pathBudget = 1;
    const P = this.P;
    this.pNodeT -= dt;
    if (this.pNodeT <= 0) {
      this.pNodeT = 0.4;
      const g = this.ctx.world.drive, pl = this.ctx.player;
      this.pNodeLive = g.nearest(P.x, P.y, 600);
      const tg = this._seen ? P : this.lastSeen; // chasers go for the live position only while someone sees the player
      this.pNode = this._seen ? this.pNodeLive : g.nearest(tg.x, tg.y, 600);
      this.pNodeAhead = this._seen && this.level >= 2 ? g.nearest(P.x + pl.vx * 1.8, P.y + pl.vy * 1.8, 500) : -1;
    }
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i], v = u.v;
      if (v.destroyed || v.state === 'wreck' || v.state === 'sunk' || v.driver === 'player') { this._dropUnit(u, false); continue; }
      this._driveUnit(u, dt);
      const view = this._inView(v.x, v.y, 80);
      this.sirens.update(u, time, u.mode !== 'leave' || this.level > 0, view);
      // recycle
      if (u.mode === 'leave' && ((u.leaveT > 4 && !view && u.dist > 600) || u.leaveT > 25)) this._dropUnit(u, true);
      else if (u.mode === 'chase' && !view && (u.dist > T.despawnDist || u.stuckCount >= 4)) this._dropUnit(u, true);
      else if (u.mode === 'stop' && !this.stop.active) this._leave(u);
    }
  }

  _updateOfficers(dt) {
    const pl = this.ctx.player, P = this.P, onFoot = !pl.vehicle;
    const stand = this.level < 1 || this.bustLock > 0 || pl.dead;
    for (const o of this.officers.active) o.mode = onFoot && !stand ? 'chase' : 'leave';
    this.officers.update(dt, P.x, P.y, (5 + 0.35 * this.level) * PX, true);
    for (let i = this.officers.active.length - 1; i >= 0; i--) {
      const o = this.officers.active[i];
      const homeGone = !o.home || o.home.v.destroyed || o.home.v.state === 'wreck';
      if (o.mode === 'leave' && (homeGone || Math.hypot(o.home.v.x - o.x, o.home.v.y - o.y) < 2.5 * PX || o.leaveT > 8)) {
        if (o.home) o.home.officer = null;
        this.officers.release(o);
      }
    }
  }

  // ---------------- internals: sight, decay, escape spots, bust ----------------
  _zoneR() { return Math.min(T.searchZoneMaxR, T.searchZoneR + this.unseenT * 3 * PX); }

  _seenByPolice() {
    const P = this.P, w = this.ctx.world;
    const range = this.covered ? T.hideSight : T.sightRange; // under a P-hus roof only a unit right next to you can see you
    for (const u of this.units) {
      if (u.mode === 'leave' || !u.v.alive) continue;
      if (u.dist < range && u.los) return true;
    }
    for (const o of this.officers.active) {
      if (o.mode !== 'leave' && Math.hypot(o.x - P.x, o.y - P.y) < range && w.lineOfSight(o.x, o.y, P.x, P.y, 16)) return true;
    }
    return false;
  }

  _updateHeat(dt) {
    const st = this.ctx.state, P = this.P;
    if (st.heat <= 0) { this.unseenT = 0; this._seen = false; this._setSearching(false); this._setPursuit(false); return; }
    this.sightT -= dt;
    if (this.sightT <= 0) {
      this.sightT = 0.2;
      this._seen = this._seenByPolice() || this.heli.sees;
    }
    if (this._seen) { this.lastSeen.x = P.x; this.lastSeen.y = P.y; this.lastSeen.t = simNow(); this.unseenT = 0; this._setSearching(false); this._setPursuit(this.level >= 1); return; }
    this.unseenT += dt;
    const delay = this._delay();
    if (this.unseenT < delay) { this._setPursuit(this.level >= 1); return; }
    this._setPursuit(false);
    const prevLevel = this.level;
    this._setSearching(true);
    const rate = T.decayPerSec * this._fx('heatDecay');
    let h = st.heat - rate * dt;
    if (h <= 0) {
      this._setHeat(0, 'decay');
      this.unseenT = 0;
      this._setSearching(false);
      if (prevLevel >= 1) bus.emit(POLICE_EV.ESCAPED, { level: prevLevel });
      return;
    }
    if (prevLevel >= 1 && Math.floor(h) < prevLevel) { // one level at a time, then pause again
      this._setHeat(prevLevel - 1 + 0.999, 'decay');
      if (prevLevel === 1) bus.emit(POLICE_EV.ESCAPED, { level: 1 }); // the level just fell to 0: the police lost you
      this.unseenT = delay * (1 - T.levelPause);
      this._setSearching(false);
      return;
    }
    this._setHeat(h, 'decay');
    this.searchEmitT -= dt;
    if (this.searchEmitT <= 0) {
      this.searchEmitT = 0.25;
      bus.emit(POLICE_EV.SEARCHING, { active: true, t: 1 - (st.heat - Math.floor(st.heat)), level: this.level, delay });
    }
  }

  /** Hideouts (stay still out of sight inside a P-hus: heat drops fast) and repaint workshops (unseen + fee: heat cleared). */
  _updateEscapeSpots(dt) {
    const pl = this.ctx.player, P = this.P, pv = pl.vehicle, st = this.ctx.state;
    let inHide = null;
    for (const h of this.places.hideouts) if (Math.hypot(P.x - h.x, P.y - h.y) < h.r) { inHide = h; break; }
    this.covered = !!inHide && !pl.dead;
    this.hiding = false;
    const spd = pv ? pv.speedMps : Math.hypot(pl.vx, pl.vy) / PX;
    if (inHide && st.heat > 0 && !pl.dead) {
      let close = false;
      for (const u of this.units) if (u.mode !== 'leave' && u.v.alive && u.dist < T.hideSight) { close = true; break; }
      if (spd < T.hideSlow && !close && !this._seen) this.hideT += dt; else this.hideT = Math.max(0, this.hideT - 2 * dt);
      if (this.hideT >= T.hideWait) {
        this.hiding = true;
        const lvl = this.level;
        this._setSearching(true);
        const h = st.heat - T.hideDrop * dt * this._fx('heatDecay');
        if (h <= 0) {
          this._setHeat(0, 'hideout');
          this.hideT = 0; this.hiding = false;
          pager(`You lie low in ${inHide.name}. The police lost you.`, 'info', 'Dispatch');
          bus.emit(POLICE_EV.ESCAPED, { level: lvl });
          bus.emit(POLICE_EV.ESCAPE_SPOT, { kind: 'hideout', place: inHide.id, level: lvl });
        } else this._setHeat(h, 'hideout');
      }
    } else this.hideT = 0;
    // repaint
    for (const wk of this.places.workshops) {
      const inside = Math.hypot(P.x - wk.x, P.y - wk.y) < wk.r;
      if (!inside) { this.repaintRefused.delete(wk.id); continue; }
      if (st.heat <= 0 || !pv || pl.dead || spd > T.repaintSlow || this.repaintRefused.has(wk.id)) { this.repaintT = 0; continue; }
      this.repaintT = (this.repaintT || 0) + dt;
      if (this.repaintT < 0.8) continue; // the shop needs a moment to look outside: a patrol on your tail sees you roll in
      if (this._seen) { this.repaintRefused.add(wk.id); pager(`${wk.name}: a patrol is watching. Shake them off first.`, 'warn', 'Verksted'); continue; }
      const fee = T.repaintBase + T.repaintLevel * this.level;
      if (!this.ctx.systems.economy.canAfford(fee)) { this.repaintRefused.add(wk.id); pager(`${wk.name}: a respray costs ${fmtKr(fee)}.`, 'warn', 'Verksted'); continue; }
      const lvl = this.level;
      bus.emit(EV.REQUEST_PAY, { amount: -fee, reason: 'repaint' });
      pv.color = PAINT[Math.floor(Math.random() * PAINT.length)];
      if (pv.def.tint) pv.sprite.setTint(pv.color);
      this.clearHeat('repaint');
      pager(`${wk.name}: new paint, new look (${fmtKr(fee)}). The police lost you.`, 'info', 'Verksted');
      bus.emit(POLICE_EV.ESCAPE_SPOT, { kind: 'repaint', place: wk.id, level: lvl, fee });
      break;
    }
  }

  /** Hit-and-run: stay near the scene and nothing happens; leave it and the hunt starts. */
  _updateHitRun(dt) {
    const h = this.hitRun;
    if (!h) return;
    const pl = this.ctx.player, P = this.P;
    if (this.level >= 1 || pl.dead) { this.hitRun = null; return; }
    h.t += dt;
    const d = Math.hypot(P.x - h.x, P.y - h.y);
    const spd = pl.vehicle ? pl.vehicle.speedMps : Math.hypot(pl.vx, pl.vy) / PX;
    if (d < 15 * PX && spd < 2) h.stay = (h.stay || 0) + dt; else h.stay = Math.max(0, (h.stay || 0) - dt);
    if (h.stay > 1.5) { this.hitRun = null; return; } // you stopped and stayed: no hit-and-run
    if (h.t >= T.hitRunWait && d > T.hitRunDist) {
      this.hitRun = null;
      pager(h.severe ? 'Hit-and-run with a fatal accident! All units!' : 'Hit-and-run reported. A patrol is after you.', 'crime', 'Dispatch');
      this.addHeat(h.severe ? T.offenceHeat.hitRunSevere : T.offenceHeat.hitRun, 'hitRun');
    } else if (h.t > 40) this.hitRun = null;
  }

  _updateHeli(dt, time) {
    const want = heavyPursuit() && this.level >= T.heliLevel && this.bustLock <= 0 && !this.ctx.player.dead;
    if (want && !this.heli.active) this.heli.spawn(this.P.x, this.P.y);
    else if (!want && this.heli.active) this.heli.despawn();
    this.heli.update(dt, time, this.P, this.covered, this.lastSeen);
  }

  _updateBust(dt) {
    const pl = this.ctx.player, P = this.P, pv = pl.vehicle;
    if (this.level < 1 || this.bustLock > 0 || pl.dead || this.noBust) {
      if (this.bustT > 0) { this.bustT = 0; this._emitBust(0); }
      return;
    }
    const spd = pv ? pv.speedMps : Math.hypot(pl.vx, pl.vy) / PX;
    let near = false, caught = false, touching = false;
    for (const u of this.units) {
      if (u.mode === 'leave' || u.mode === 'stop' || !u.v.alive) continue;
      if (u.dist < T.bustRange) near = true;
      if (u.dist < 5 * PX) touching = true; // a car shoving the player around still counts as stopped
    }
    for (const o of this.officers.active) {
      if (o.mode === 'leave') continue;
      const d = Math.hypot(o.x - P.x, o.y - P.y);
      if (d < T.bustRange) near = true;
      if (d < T.officerCatchRange) caught = true;
    }
    if (caught && !pv) this.bustT += (T.officerCatchRate / T.bustTime) * dt;
    else if (near && spd < (touching && pv && pv.input.throttle < 0.1 ? 99 : T.bustSlow)) this.bustT += dt / T.bustTime;
    else this.bustT = Math.max(0, this.bustT - 1.5 * dt);
    const t = clamp(this.bustT, 0, 1);
    this._emitBust(Math.round(t * 50) / 50);
    if (t >= 1) this._bust();
  }

  /** Caught: a big fine as a BILL, the vehicle is confiscated, GameScene respawns the player at the police HQ (EV.BUSTED). No jail. */
  _bust() {
    const lvl = this.level;
    const ticket = this.trafficRules.issueFine('busted', { fine: T.bustFineBase + T.bustFineLevel * lvl, label: `Arrested by the police (heat ${lvl})`, rating: 10, source: 'patrol' });
    const fine = ticket.fine;
    const pv = this.ctx.player.vehicle;
    let vehicle = null, vehicleName = null;
    if (pv && !pv.fotovogn) {
      vehicleName = pv.def.name.toLowerCase();
      if (pv.owned) { this.impound.add(pv); vehicle = 'impounded'; } else vehicle = 'returned';
      this.ctx.removeVehicle(pv);
    }
    bus.emit(EV.BUSTED, { fine, level: lvl, vehicle, vehicleName });
    const note = vehicle === 'impounded' ? ` Your ${vehicleName} is at the pound: collect it for ${fmtKr(this.impound.feeFor(this.impound.list[this.impound.list.length - 1].type))}.`
      : vehicle === 'returned' ? ` The ${vehicleName} is returned to its owner.` : '';
    pager(`Busted! Bill ${fmtKr(fine)}.${note} You are released at Politigården.`, 'warn', 'Politiet');
    this._reset('busted');
    this.bustLock = T.bustLock;
  }

  // ---------------- frame update ----------------
  update(dt, time) {
    this.trafficRules.update(dt, time);
    this._playerPos();
    if (this.bustLock > 0) this.bustLock -= dt;
    if (this.hitCd > 0) this.hitCd -= dt;
    if (this.mayhemCd > 0) this.mayhemCd -= dt;
    this._updateHitRun(dt);
    this._updateEscapeSpots(dt);
    if (!this.ctx.player.dead) this._updateHeat(dt);
    this._manageSpawns(dt);
    this._updateUnits(dt, time);
    this.stop.update(dt);
    this._updateBlocks(dt);
    this._updateHeli(dt, time);
    this._updateOfficers(dt);
    this._updateBust(dt);
  }

  /** Test / debug handles: window.__police = { force(heat), clear(), state(), ... }. Same pattern as window.__game / __bus. */
  _installDebug() {
    if (typeof window === 'undefined') return;
    const self = this;
    window.__police = {
      sys: self,
      /** set the heat directly, bypassing the light-hunt reason filter (does not change the level cap) */
      force(heat, reason = 'debug') { self.bustLock = 0; self._setHeat(heat, reason); self.unseenT = 0; return self.level; },
      clear() { self.clearHeat('debug'); },
      state() {
        return {
          heat: self.ctx.state.heat, log: (self.heatLog || []).slice(), level: self.level, max: self.maxLevel(), units: self.units.length, chasers: self._countMode('chase'),
          blocks: self.blocks.length, heli: self.heli.active, heliSees: self.heli.sees, seen: self._seen, searching: self.searching,
          stop: self.stop.info(), zone: self.getSearchZone(), hiding: self.hiding, covered: self.covered, impounded: self.impound.list.length,
        };
      },
      places: () => self.places,
      /** pretend the police do not see the player (drops units, unseen immediately) */
      hideAllUnits() { for (const u of [...self.units]) self._dropUnit(u, true); self._seen = false; self.sightT = 1; },
      spawnBlock: () => self._spawnRoadblock(),
      bust() { self._bust(); },
      set noBust(v) { self.noBust = !!v; },
      set noSpawn(v) { self.noSpawn = !!v; },
    };
  }

  destroy() {
    try {
      this.trafficRules.destroy(); this.officers.destroy(); this.sirens.destroy(); this.heli.destroy(); this.impound.destroy();
      for (const b of this.blocks) b.tape?.destroy();
      if (typeof window !== 'undefined' && window.__police?.sys === this) delete window.__police;
    } catch (e) { /* scene already shut down */ }
    this.units = [];
    this.blocks = [];
    this.byVehicle.clear();
  }
}

function sp(pl) { return Math.hypot(pl.vx, pl.vy); }
