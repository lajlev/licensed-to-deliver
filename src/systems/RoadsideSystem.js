// Owns roadside incidents and player recovery. Tow shifts reserve the same
// incident vehicles through claim()/release()/deliver().
import { DEPTH, PX } from '../config.js';
import { bus, EV, listen, pager } from '../core/events.js';
import { SOS } from '../data/roadside.js';
import { drawTaskIcon, taskColor } from '../ui/taskIcons.js';

const between = ([min, max]) => min + Math.random() * (max - min);
const GUIDE_SECONDS = 300; // a "your vehicle" marker lasts five minutes unless the player gets in first
const fmtM = (m) => (m < 950 ? `${Math.max(5, Math.round(m / 5) * 5)} m` : `${(m / 1000).toFixed(1)} km`);

export class RoadsideSystem {
  constructor(ctx) {
    this.ctx = ctx;
    this.incidents = new Map();
    this.disabled = new Set();
    this.recoveries = new Map();
    this.npcIn = between(SOS.npcInterval);
    this.drivingLeft = between(SOS.drivingInterval);
    const anchor = ctx.world.landmark(SOS.depot);
    this.depot = anchor && { x: anchor.x, y: anchor.y, name: SOS.depotName };
    this.lights = ctx.scene.add.graphics().setDepth(DEPTH.effects - 1);
    this.guide = null; // { vehicle, label, left }: the "your vehicle" pin, arrow and world marker
    this.marker = ctx.scene.add.graphics().setDepth(DEPTH.effects + 1);
    this._onF = (event) => { if (!event.repeat) this.findMine(); };
    ctx.scene.input.keyboard?.on('keydown-F', this._onF);
    listen(ctx.scene, EV.VEHICLE_BROKEN, (event) => this.onBroken(event));
  }

  /** Point the guide arrow, minimap, map pin and world marker at a vehicle until the player gets in (or time runs out). */
  track(vehicle, label, seconds = GUIDE_SECONDS) { this.guide = { vehicle, label, left: seconds }; }

  /** { x, y, name, vehicle } of the tracked vehicle, or null. Read by HUD (minimap, arrow) and the full map. */
  guidePoint() {
    const g = this.guide;
    return g && !g.vehicle.destroyed ? { x: g.vehicle.x, y: g.vehicle.y, name: g.label, vehicle: g.vehicle } : null;
  }

  _where(x, y) {
    const w = this.ctx.world, street = w.streetAt?.(x, y, 60 * PX);
    return street ? `on ${street}` : `in ${w.districtAt?.(x, y) || 'the city'}`;
  }

  /** F: track the nearest owned or rented vehicle (press again to cycle, then clear). */
  findMine() {
    const p = this.player;
    const mine = this.ctx.vehicles.filter((v) => !v.destroyed && (v.owned || v.rentedBy === 'player') && !v.jobVehicle && !v.towCarrier && p.vehicle !== v)
      .sort((a, b) => Math.hypot(a.x - p.px, a.y - p.py) - Math.hypot(b.x - p.px, b.y - p.py));
    if (!mine.length) { pager('You have no vehicle to find.', 'info', SOS.name); return; }
    const at = this.guide ? mine.indexOf(this.guide.vehicle) : -1;
    if (at === mine.length - 1) { this.guide = null; pager('Stopped tracking your vehicle.', 'info', SOS.name); return; }
    const v = mine[at + 1];
    this.track(v, v.def.name);
    pager(`${v.def.name}: ${this._where(v.x, v.y)}, ${fmtM(Math.hypot(v.x - p.px, v.y - p.py) / PX)} away (blue pin). F again for the next one.`, 'info', SOS.name);
  }

  /** A kerb spot 10-30 m from (x, y): in the open (no roof, building, water or vehicle), preferring about 20 m away. */
  _nearSpot(v, x, y) {
    const { world, vehicles } = this.ctx;
    const half = v.len * 0.5;
    const clear = (s, a) => {
      const c = Math.cos(a), sn = Math.sin(a);
      return [-half, 0, half].every((d) => {
        const px = s.x + c * d, py = s.y + sn * d;
        return !world.isBuilding(px, py) && !world.isWater(px, py) && !world.isCovered?.(px, py);
      }) && !vehicles.some((o) => o !== v && !o.destroyed && Math.hypot(s.x - o.x, s.y - o.y) < v.boundR + o.boundR + PX);
    };
    const score = (s) => { const d = Math.hypot(s.x - x, s.y - y) / PX; return Math.abs(d - 20) + (d > 30 ? (d - 30) * 4 : d < 10 ? (10 - d) * 4 : 0); };
    let best = null;
    for (let i = 0; i < 40; i++) {
      const s = this.ctx.systems.traffic.findKerbSpotNear(x, y, v.type);
      if (!s) break;
      if (clear(s, s.a) && (!best || score(s) < score(best))) best = s;
    }
    if (best && Math.hypot(best.x - x, best.y - y) / PX <= 30) return best;
    // No usable kerb close by: any open ground on a ring around the player, nearest to 15 m.
    for (const metres of [12, 18, 8, 25, 35, 50]) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2, s = { x: x + Math.cos(a) * metres * PX, y: y + Math.sin(a) * metres * PX, a: v.angle };
        if (clear(s, s.a)) return s;
      }
    }
    return best;
  }

  get player() { return this.ctx.player; }

  onBroken({ vehicle: v }) {
    if (v.jobVehicle) {
      const career = this.ctx.systems.missions.careers;
      this.ctx.scene.time.delayedCall(0, () => {
        if (career.abortShift('vehicle broke down', v)) pager('The company will recover the shift vehicle.', 'warn', 'Dispatch');
      });
      this.ctx.scene.time.delayedCall(6000, () => {
        if (!v.destroyed && v.state === 'broken') this.ctx.removeVehicle(v);
      });
    } else if (v.owned || v.rentedBy === 'player') {
      this.disabled.add(v);
      if (v.def.cyclist && !v.rentedBy) {
        this._dispatch(v, 0);
        return;
      }
      pager(`Your ${v.def.name} broke down. Open J → SOS to request recovery.`, 'warn', SOS.name);
    } else if (!this.incidents.has(v)) {
      this.ctx.scene.time.delayedCall(30000, () => {
        if (!v.destroyed && v.state === 'broken') this.ctx.removeVehicle(v);
      });
    }
  }

  /** Player's disabled vehicles, including those with a truck already en route. */
  requests() {
    return [...this.disabled].filter((v) => !v.destroyed && v.state === 'broken').map((vehicle) => ({
      vehicle, fee: vehicle.rentedBy === 'player' ? 0 : SOS.fee, dispatched: this.recoveries.has(vehicle),
    }));
  }

  call(vehicle) {
    const request = this.requests().find((r) => r.vehicle === vehicle);
    if (!request || request.dispatched) return { ok: false, reason: 'No recovery available for this vehicle' };
    this._dispatch(vehicle, request.fee);
    return { ok: true };
  }

  _dispatch(vehicle, fee) {
    this.recoveries.set(vehicle, { remaining: SOS.responseSeconds, fee, truck: null });
    if (fee) {
      this.ctx.systems.economy.bills.issue({ kind: 'tow', label: 'Roadside recovery', amount: fee, source: SOS.name });
      bus.emit(EV.REQUEST_SAVE, {});
    }
    pager(fee ? `Truck dispatched. ${fee} kr billed to the Bills tab.` : 'Truck dispatched. Recovery is included.', 'info', SOS.name);
  }

  _arrival(v, recovery) {
    const spot = this.ctx.systems.traffic.findKerbSpotNear(v.x, v.y, 'towtruck');
    if (!spot) return;
    const truck = this.ctx.spawnVehicle('towtruck', spot.x, spot.y, { angle: spot.a, tag: 'recovery' });
    recovery.truck = truck;
    this.load(v, truck);
  }

  _homeSpace(v, home, angle) {
    const { world, vehicles } = this.ctx;
    const c = Math.cos(angle), s = Math.sin(angle);
    for (const metres of [0, 5, -5, 10, -10, 15, -15, 20, -20]) {
      const x = home.parkX + c * metres * PX, y = home.parkY + s * metres * PX;
      if (vehicles.some((other) => other !== v && !other.destroyed && Math.hypot(x - other.x, y - other.y) < v.boundR + other.boundR + PX)) continue;
      const half = v.len * 0.5;
      if ([-half, 0, half].every((d) => !world.isBuilding(x + c * d, y + s * d) && !world.isWater(x + c * d, y + s * d))) return { x, y, a: angle };
    }
    return null;
  }

  _recover(v, recovery) {
    const { ctx } = this;
    const home = v.owned && ctx.world.home;
    const toPlayer = !home && !(v.owned && this.depot);
    const anchor = home ? { x: home.parkX, y: home.parkY } : toPlayer ? { x: this.player.px, y: this.player.py } : this.depot;
    const homeAngle = home ? home.angle + Math.PI / 2 : v.angle;
    const near = toPlayer && this._nearSpot(v, anchor.x, anchor.y);
    const kerb = near || (home && this._homeSpace(v, home, homeAngle)) || (!toPlayer && ctx.systems.traffic.findKerbSpotNear(anchor.x, anchor.y, v.type));
    const spot = kerb || ctx.world.findFreeSpot(anchor.x + (toPlayer ? 4 * PX : 0), anchor.y, 160);
    v.x = spot.x;
    v.y = spot.y;
    v.angle = kerb?.a ?? homeAngle;
    v.towCarrier = null;
    v.repair();
    v.sprite.setDepth(DEPTH.vehicle).setPosition(v.x, v.y).setRotation(v.angle);
    bus.emit(EV.VEHICLE_TOWED, { vehicle: v, fee: recovery.fee, x: v.x, y: v.y, home: !!home });
    const where = this._where(v.x, v.y);
    const away = fmtM(Math.hypot(v.x - this.player.px, v.y - this.player.py) / PX);
    this.track(v, v.rentedBy ? 'Replacement' : v.def.name);
    pager(home ? `Recovered and repaired. Your vehicle is back at your home ${where}, ${away} away (blue pin).`
      : v.rentedBy ? `Replacement is parked ${where}, ${away} away (blue pin). Your rental end time stays the same.`
        : `Recovered and repaired at ${this.depot?.name || 'the depot'}, ${where}, ${away} away (blue pin).`, 'info', SOS.name);
  }

  /** Convert a traffic car at a clear kerb into an incident, or register a dispatched customer already at the kerb. */
  disableTraffic(v, spot) {
    if (!v || !spot || v.destroyed || v.state !== 'ok' || v.owned || v.rentedBy || v.jobVehicle || v.tag || v.def.cyclist || v.driver === 'player') return null;
    const traffic = this.ctx.systems.traffic;
    traffic.releaseVehicle(v);
    v.ai = null;
    v.driver = null;
    v.x = spot.x;
    v.y = spot.y;
    v.angle = spot.a;
    v.vx = v.vy = v.spin = 0;
    v.sprite.setPosition(v.x, v.y).setRotation(v.angle);
    this.incidents.set(v, { remaining: SOS.npcLifetime, claimed: false });
    v.breakDown();
    return v;
  }

  _ambientBreakdown() {
    const traffic = this.ctx.systems.traffic;
    for (const v of traffic.getTrafficCars()) {
      if (v.driver !== 'ai' || v.def.bike || v.def.rails || v.tag || v.patrol || v.fotovogn || v.state !== 'ok') continue;
      const distance = Math.hypot(v.x - this.player.px, v.y - this.player.py);
      if (distance < 30 * PX || distance > 420 * PX || traffic.inView(v.x, v.y, 50)) continue;
      const spot = traffic.findKerbSpotNear(v.x, v.y, v.type);
      if (!spot || Math.hypot(spot.x - v.x, spot.y - v.y) > 45 * PX || traffic.inView(spot.x, spot.y, 50)) continue;
      if (this.disableTraffic(v, spot)) return;
    }
  }

  /** Nearest eligible unclaimed incident, with a bounded search for a fresh roadside customer if needed. */
  claim(origin) {
    let chosen = null;
    let nearest = 650 * PX;
    for (const [v, incident] of this.incidents) {
      if (incident.claimed || v.destroyed || v.state !== 'broken') continue;
      const distance = Math.hypot(v.x - origin.x, v.y - origin.y);
      if (distance < 60 * PX || distance >= nearest) continue;
      chosen = v;
      nearest = distance;
    }
    if (!chosen && this.incidents.size < SOS.maxIncidents) {
      const traffic = this.ctx.systems.traffic;
      const spot = traffic.findRoadsideCustomerSpot(origin.x, origin.y);
      if (spot) {
        const v = this.ctx.spawnVehicle(spot.type, spot.x, spot.y, { angle: spot.a });
        chosen = this.disableTraffic(v, spot);
      }
    }
    if (chosen) this.incidents.get(chosen).claimed = true;
    return chosen;
  }

  load(vehicle, truck) {
    vehicle.towCarrier = truck;
    vehicle.sprite.setDepth(DEPTH.vehicle + 1);
  }

  release(vehicle) {
    const incident = this.incidents.get(vehicle);
    if (!incident) return;
    if (vehicle.towCarrier) this.deliver(vehicle);
    else incident.claimed = false;
  }

  deliver(vehicle) {
    this.incidents.delete(vehicle);
    if (!vehicle.destroyed) this.ctx.removeVehicle(vehicle);
  }

  update(dt) {
    if ((this.npcIn -= dt) <= 0) {
      this.npcIn = between(SOS.npcInterval);
      if (this.incidents.size < SOS.maxIncidents) this._ambientBreakdown();
    }
    const driven = this.player.vehicle;
    if (driven && (driven.owned || driven.rentedBy === 'player') && !driven.def.cyclist &&
        driven.state === 'ok' && driven.speedMps > 2 && !this.ctx.world.isWater(driven.x, driven.y)) {
      if ((this.drivingLeft -= dt) <= 0) {
        this.drivingLeft = between(SOS.drivingInterval);
        driven.breakDown();
      }
    }
    for (const [v, incident] of this.incidents) {
      if (v.destroyed) this.incidents.delete(v);
      else if (!incident.claimed && (incident.remaining -= dt) <= 0) this.deliver(v);
    }
    for (const v of this.disabled) if (v.destroyed || v.state !== 'broken') this.disabled.delete(v);
    const gd = this.guide;
    if (gd && (gd.vehicle.destroyed || this.player.vehicle === gd.vehicle || (gd.left -= dt) <= 0)) this.guide = null;
    for (const [v, recovery] of this.recoveries) {
      recovery.remaining -= dt;
      if (!v.destroyed && v.state === 'broken') {
        if (recovery.remaining > 0) {
          if (recovery.remaining <= 2 && !recovery.arrived && v.speedMps < 0.5) {
            recovery.arrived = true;
            if (this.player.vehicle === v) this.player.exitVehicle();
            this._arrival(v, recovery);
          }
          continue;
        }
        if (this.player.vehicle === v) this.player.exitVehicle();
        this._recover(v, recovery);
      } else {
        v.towCarrier = null;
        if (!v.destroyed) v.sprite.setDepth(DEPTH.vehicle);
      }
      if (recovery.truck && !recovery.truck.destroyed) this.ctx.removeVehicle(recovery.truck);
      this.recoveries.delete(v);
      this.disabled.delete(v);
    }
  }

  _drawMarker(time) {
    const m = this.marker.clear(), gp = this.guidePoint();
    if (!gp) return;
    const pulse = 0.5 + 0.5 * Math.sin(time / 300), col = taskColor('vehicle');
    m.lineStyle(3, col, 0.4 + 0.4 * pulse).strokeCircle(gp.x, gp.y, 34 + 5 * pulse);
    m.fillStyle(col, 0.14).fillCircle(gp.x, gp.y, 34);
    drawTaskIcon(m, 'vehicle', gp.x, gp.y - 52 - 3 * pulse, 12);
  }

  draw(time) {
    this._drawMarker(time);
    const g = this.lights;
    g.clear();
    if (Math.floor(time / 420) % 2) return;
    g.fillStyle(0xffb02e);
    for (const v of this.incidents.keys()) this._drawLamps(v);
    for (const v of this.disabled) this._drawLamps(v);
    for (const { truck } of this.recoveries.values()) {
      if (truck && !truck.destroyed) g.fillCircle(truck.x, truck.y, 3);
    }
  }

  _drawLamps(v) {
    if (v.destroyed || v.towCarrier) return;
    const c = Math.cos(v.angle), s = Math.sin(v.angle);
    const l = v.len * 0.43, w = v.wid * 0.46;
    for (const end of [-1, 1]) {
      const x = v.x + end * c * l, y = v.y + end * s * l;
      this.lights.fillCircle(x - s * w, y + c * w, 2.2).fillCircle(x + s * w, y - c * w, 2.2);
    }
  }

  destroy() {
    this.ctx.scene.input.keyboard?.off('keydown-F', this._onF);
    this.lights.destroy();
    this.marker.destroy();
  }
}
