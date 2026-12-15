// Traffic stop: a patrol sees a SERIOUS offence (extreme speeding, a dangerous red light), pulls up with lights and the player gets
// "Pull over". Stopping near the patrol within `stopWindow` s = the normal fine (a bill). Driving away = the hunt starts.
// Owned and driven by PoliceSystem (police.beginStop / police.getStop).
import { bus, EV, pager } from '../../core/events.js';
import { TUNING as T, POLICE_EV } from './tuning.js';

export class TrafficStop {
  constructor(police) {
    this.police = police;
    this.s = null; // { unit, offence, left, hold, state }
    this.cd = 0;
  }

  get active() { return !!this.s; }
  info() { return this.s ? { state: this.s.state, left: Math.max(0, this.s.left), total: T.stopWindow, hold: this.s.hold / T.stopHold, reason: this.s.offence.label } : null; }

  /** Start a stop with the patrol vehicle `v`. offence = { type, label, bill: () => void }. Returns false when no stop is possible right now. */
  begin(v, offence) {
    const P = this.police, pl = P.ctx.player;
    if (this.s || this.cd > 0 || P.level >= 1 || P.bustLock > 0 || pl.dead || !pl.vehicle) return false;
    if (!v || v.destroyed || !v.alive || v.driver !== 'ai') return false;
    const u = P._newUnit(v, 'stop');
    u.dist = Math.hypot(v.x - pl.px, v.y - pl.py);
    this.s = { unit: u, offence, left: T.stopWindow, hold: 0, state: 'signal' };
    pager('Pull over! The police signal you to stop.', 'crime', 'Politiet');
    bus.emit(EV.BANNER, { text: 'PULL OVER', ms: 1800 });
    bus.emit(POLICE_EV.STOP, { active: true, state: 'signal', left: T.stopWindow, reason: offence.label });
    return true;
  }

  _end(state) {
    const s = this.s;
    this.s = null;
    this.cd = T.stopCooldown;
    bus.emit(POLICE_EV.STOP, { active: false, state, left: 0, reason: s.offence.label });
    return s;
  }

  update(dt) {
    if (this.cd > 0) this.cd -= dt;
    const s = this.s;
    if (!s) return;
    const P = this.police, pl = P.ctx.player, pv = pl.vehicle, u = s.unit;
    if (!P.units.includes(u) || u.v.destroyed || !u.v.alive || pl.dead) { this._end('ended'); return; }
    if (P.level >= 1) { this._end('ended'); return; } // heat arrived by another route: the patrol is in the hunt now
    s.left -= dt;
    const spd = pv ? pv.speedMps : Math.hypot(pl.vx, pl.vy) / 8;
    if (spd < T.stopSlow && u.dist < T.stopRange) s.hold += dt; else s.hold = Math.max(0, s.hold - 2 * dt);
    if (s.hold >= T.stopHold) {
      this._end('stopped');
      s.offence.bill();
      pager('Thank you. Drive safely.', 'info', 'Politiet');
      P._leave(u);
      return;
    }
    if (u.dist > T.stopFleeDist || s.left <= 0) {
      this._end('fled');
      pager('He is running! All units!', 'crime', 'Politiet');
      u.mode = 'chase'; u.path = null;
      P.addHeat(T.offenceHeat.fleeStop, 'fleeStop');
    }
  }
}
