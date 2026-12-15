// Impound lot ("Politiets Bilpund", fictional): the player's OWN vehicle is moved here after a bust and can be collected on foot
// for a fee (E at the lot). Stolen / rented / job vehicles are just returned and never end up here.
// state.impound = [{ type, color, fee, day }]  (saved). The type is removed from state.ownedVehicles while impounded.
import { bus, EV, pager } from '../../core/events.js';
import { fmtKr } from '../../ui/theme.js';
import { VEHICLES } from '../../data/vehicles.js';
import { TUNING as T, POLICE_EV } from './tuning.js';

export class Impound {
  constructor(ctx, places) {
    this.ctx = ctx;
    this.places = places;
    this.onKey = (e) => { if (!e.repeat) this.collect(); };
    ctx.scene.input.keyboard?.on('keydown-E', this.onKey);
  }

  get list() { return (this.ctx.state.impound ||= []); }
  get lot() { return this.places.impound; }
  has(type) { return this.list.some((i) => i.type === type); }
  feeFor(type) { const d = VEHICLES[type]; return d?.bike || d?.cyclist ? T.impoundFeeBike : T.impoundFeeCar; }

  /** Confiscate a vehicle the player owns: it leaves the world and waits at the lot. */
  add(vehicle) {
    const st = this.ctx.state;
    const entry = { type: vehicle.type, color: vehicle.color, fee: this.feeFor(vehicle.type), day: this.ctx.systems.economy?.getClock?.().day ?? 0 };
    this.list.push(entry);
    const i = st.ownedVehicles.indexOf(vehicle.type);
    if (i >= 0) st.ownedVehicles.splice(i, 1);
    bus.emit(POLICE_EV.IMPOUND, { action: 'impounded', type: entry.type, fee: entry.fee });
    return entry;
  }

  /** On foot, inside the lot, with a vehicle waiting. */
  atLot() {
    const p = this.ctx.player, lot = this.lot;
    return !!lot && !p.vehicle && !p.dead && this.list.length > 0 && Math.hypot(p.x - lot.x, p.y - lot.y) < lot.r;
  }

  prompt() {
    if (!this.atLot()) return null;
    const e = this.list[0];
    return `[E] Collect your ${VEHICLES[e.type]?.name.toLowerCase() || 'vehicle'} from the pound (${fmtKr(e.fee)})`;
  }

  collect() {
    if (!this.atLot()) return false;
    const { player: p, world, systems } = this.ctx, e = this.list[0];
    if (!systems.economy.canAfford(e.fee)) { pager(`The pound wants ${fmtKr(e.fee)} for your ${VEHICLES[e.type]?.name.toLowerCase()}.`, 'warn', 'Bilpund'); return false; }
    bus.emit(EV.REQUEST_PAY, { amount: -e.fee, reason: 'impound' });
    const spot = world.findFreeSpot(p.x + 4 * 8, p.y + 2 * 8, 120);
    const v = this.ctx.spawnVehicle(e.type, spot.x, spot.y, { angle: p.angle, owned: true, color: e.color });
    this.list.shift();
    if (!this.ctx.state.ownedVehicles.includes(e.type)) this.ctx.state.ownedVehicles.push(e.type);
    pager(`Collected your ${v.def.name.toLowerCase()} from the pound (${fmtKr(e.fee)}).`, 'info', 'Bilpund');
    bus.emit(POLICE_EV.IMPOUND, { action: 'collected', type: e.type, fee: e.fee });
    return true;
  }

  destroy() { this.ctx.scene.input.keyboard?.off('keydown-E', this.onKey); }
}
