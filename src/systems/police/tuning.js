// Police tuning values and police-owned events. All distances in world px unless noted (PX = 8 px/m).
import { PX } from '../../config.js';
import { LICENCE_EV } from '../economy/events.js';

export { LICENCE_EV }; // 'police:licence', payload { banned, clips, banLeft, maxClips, reason }

/** Events owned by the police system (namespaced strings). */
export const POLICE_EV = {
  /** { active: boolean, t: 0..1 progress to next heat drop, level, delay } while heat is decaying / searching */
  SEARCHING: 'police:searching',
  /** { active: boolean, level, units } pursuit started/ended (an officer has seen the player) */
  PURSUIT: 'police:pursuit',
  /** { level } heat decayed to zero (player escaped; not emitted on bust or death) */
  ESCAPED: 'police:escaped',
  /** { type, fine, clips, label, text, ratingPenalty, x, y, speedKmh?, limitKmh?, source: 'camera'|'patrol'|'auto', bike } a traffic fine was issued
   *  + billId, dueDay, dueLabel, autoPaid: the fine is a BILL in the economy ledger (due in 7 days), not charged yet; autoPaid with infiniteMoney. JOBS may listen to dock the courier rating by `ratingPenalty` (0 for minor offences). */
  TICKET: 'police:ticket',
  /** { clips, banned, banLeft, maxClips, reason: 'clip'|'ban'|'ban-ended'|'decay' } driving licence changed ("klip i koerekortet") */
  LICENCE: LICENCE_EV,
  /** { active, state: 'signal'|'stopped'|'fled'|'ended', left (s), reason } a patrol signals the player to pull over ("Pull over") */
  STOP: 'police:stop',
  /** { action: 'impounded'|'collected', type, fee } an own vehicle was confiscated after a bust / was collected from the pound */
  IMPOUND: 'police:impound',
  /** { kind: 'hideout'|'repaint', place, level } the player used a hideout (heat dropped to 0) or a paint shop (heat cleared) */
  ESCAPE_SPOT: 'police:escapeSpot',
};

export const TUNING = {
  maxHeat: 5.99,
  /** crime type -> heat added when the CRIME event carries no severity */
  crimeHeat: { carjack: 0.6, parkedTheft: 0.3, pedestrianHit: 1.0, ramming: 0.25, policeHit: 0.5, policeDestroyed: 1.0, policeCarjack: 1.2, vehicleDestroyed: 0.5, mission: 0.8, default: 0.5 },
  severityScale: { pedestrianHit: 0.5, vehicleHit: 0.25 },
  /** streetSmarts level multipliers */
  searchDelay: 8, //       seconds without line of sight before searching starts
  searchDelayMin: 3,
  decayPerSec: 0.16, //    heat per second while searching
  levelPause: 0.5, //      fraction of the delay to wait again after dropping a level
  sightRange: 50 * PX, //  police can see the player within this and with clear LOS
  carsPerLevel: [0, 1, 2, 3, 4, 6],
  /** roadblocks (full game only: heavyPursuit()); the light hunt of the realistic game never has any */
  roadblocksPerLevel: [0, 0, 0, 1, 2, 3],
  roadblockAhead: [300, 600], // m ahead of the player's heading (drive graph walk)
  roadblockLife: 70, //     s until a roadblock is taken down
  roadblockMass: 2.4, //    parked cars are heavy: ramming through one costs damage
  /** the helicopter (levels 4-5, full game only) */
  heliLevel: 4,
  heliSpeed: 46, //         m/s
  heliSpotR: 15 * PX, //    searchlight radius
  heliSeeR: 17 * PX, //     the player is seen when inside the spot
  heliSpawnDist: 900, //    px from the player
  /** the light hunt (every game): max wanted level 2 */
  lightMaxLevel: 2,
  /** crime reasons the light hunt accepts (everything else is ignored in the realistic game) */
  lightReasons: ['fleeStop', 'extremeSpeed', 'dangerRed', 'hitRun', 'policeHit'],
  /** heat for the serious traffic offences */
  offenceHeat: { fleeStop: 1.1, extremeSpeed: 1.0, dangerRed: 1.0, hitRun: 1.1, hitRunSevere: 2.0 },
  /** traffic stop: a patrol signals "Pull over"; stopping near it within `window` s = a bill, driving away = a hunt */
  stopWindow: 9, //         s to comply
  stopRange: 22 * PX, //    must be this close to the patrol (the patrol tucks in at 11 m) ...
  stopSlow: 1.5, //         m/s ... and slower than this for stopHold s
  stopHold: 1.0,
  stopFleeDist: 70 * PX, // farther than this from the patrol = fled at once
  stopCooldown: 40, //      s between two stops
  extremeOver: 0.6, //      speeding this far over the limit (and extremeKmh) is a serious offence
  extremeKmh: 40,
  dangerRedKmh: 55, //      a red light run at this speed in sight of a patrol is a serious offence
  hitRunWait: 4, //         s the player has to stay near the scene before leaving counts as hit-and-run
  hitRunDist: 35 * PX,
  hitRunImpact: 6, //       collision impact that counts for a hit-and-run on a car
  /** mayhem (toggle on): extra heat for damage */
  mayhemDamageHeat: 0.12,
  /** line of sight / search zone */
  searchZoneR: 70 * PX, //  m radius of the "last seen" zone (grows to searchZoneMaxR while unseen)
  searchZoneMaxR: 130 * PX,
  /** hideouts: out of sight and still inside a P-hus for hideWait s, then heat falls hideDrop per second */
  hideWait: 4, hideDrop: 0.55, hideSlow: 2, hideSight: 12 * PX,
  /** repaint: fee = base + perLevel * level, only if no unit sees you */
  repaintBase: 250, repaintLevel: 120, repaintSlow: 6,
  /** bust fine (kr, before RULES.FINE_SCALE) and the pound */
  bustFineBase: 3000, bustFineLevel: 2000,
  impoundFeeBike: 120, impoundFeeCar: 400,
  spawnRingMin: 520, spawnRingMax: 900, // off-screen ring around the player
  spawnInterval: 2.2,
  despawnDist: 1500, //    chasers farther than this are recycled closer
  maxOfficers: 4,
  bustRange: 7 * PX,
  bustSlow: 1.5, //        m/s
  bustTime: 2, //          seconds
  officerCatchRange: 2.0 * PX,
  officerCatchRate: 2.6, // busting speed-up when an officer is on top of the player
  bustLock: 5, //          seconds of grace after a bust
  fineBase: 60, fineLevel: 50, finePct: 0.08,
  rammingCooldown: 1.5,
};
