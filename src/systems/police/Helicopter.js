// Police helicopter (wanted levels 4-5, full game only): hovers over the player, tracks them with a moving searchlight circle.
// While the light is on the player (and the player is not under a roof), the player counts as SEEN, so heat does not cool.
// Procedural art (no sprite sheet): a baked body texture, a spinning rotor, a shadow, nav lights and the light spot.
import Phaser from 'phaser';
import { DEPTH, PX } from '../../config.js';
import { TUNING as T } from './tuning.js';

const BODY_KEY = 'police-heli';
const ROTOR_KEY = 'police-rotor';

function bakeTextures(scene) {
  if (!scene.textures.exists(BODY_KEY)) {
    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    // faces +x. 112 x 44 world px (14 m x 5.5 m)
    g.fillStyle(0x161b26, 1).fillRoundedRect(0, 17, 66, 10, 4).fillRect(60, 20, 48, 4); // tail boom
    g.fillStyle(0x2c3b5a, 1).fillEllipse(34, 22, 62, 30); // fuselage
    g.fillStyle(0x7fb8ff, 0.9).fillEllipse(48, 22, 24, 20); // cockpit glass
    g.fillStyle(0xe9edf5, 1).fillRect(24, 14, 4, 16); // white band
    g.fillStyle(0x161b26, 1).fillRect(100, 10, 8, 24); // tail fin
    g.fillStyle(0x0d1018, 1).fillRect(20, 36, 44, 3).fillRect(20, 5, 44, 3); // skids
    g.lineStyle(2, 0x0d1018, 1).lineBetween(28, 30, 28, 37).lineBetween(54, 30, 54, 37).lineBetween(28, 14, 28, 6).lineBetween(54, 14, 54, 6);
    g.generateTexture(BODY_KEY, 112, 44);
    g.destroy();
  }
  if (!scene.textures.exists(ROTOR_KEY)) {
    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0xcfd6e4, 0.16).fillCircle(60, 60, 58); // blurred disc
    g.fillStyle(0x111621, 0.9).fillRect(2, 58, 116, 4).fillRect(58, 2, 4, 116); // blades
    g.fillStyle(0x111621, 1).fillCircle(60, 60, 5);
    g.generateTexture(ROTOR_KEY, 120, 120);
    g.destroy();
  }
}

export class Helicopter {
  constructor(scene) {
    this.scene = scene;
    this.active = false;
    this.x = 0; this.y = 0; this.angle = 0;
    this.spot = { x: 0, y: 0 };
    this.sees = false;
    this.t = 0;
    this.shadow = null;
    this.body = null;
    this.rotor = null;
    this.beam = null;
    this.glowSpot = null;
    this.nav = null;
  }

  _build() {
    const sc = this.scene;
    bakeTextures(sc);
    this.shadow = sc.add.image(0, 0, BODY_KEY).setTint(0x000000).setAlpha(0.28).setDepth(DEPTH.effects - 1);
    this.body = sc.add.image(0, 0, BODY_KEY).setDepth(DEPTH.effects + 6);
    this.rotor = sc.add.image(0, 0, ROTOR_KEY).setDepth(DEPTH.effects + 7).setScale(0.95);
    this.beam = sc.add.graphics().setDepth(DEPTH.effects + 5);
    this.glowSpot = sc.add.image(0, 0, 'soft').setBlendMode(Phaser.BlendModes.ADD).setTint(0xfff1c2).setDepth(DEPTH.effects + 4);
    this.nav = sc.add.image(0, 0, 'soft').setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.effects + 8).setScale(0.35);
  }

  _show(on) {
    for (const o of [this.shadow, this.body, this.rotor, this.glowSpot, this.nav]) o?.setVisible(on);
    if (!on) this.beam?.clear();
  }

  spawn(px, py) {
    if (!this.body) this._build();
    const a = Math.random() * Math.PI * 2;
    this.x = px + Math.cos(a) * T.heliSpawnDist; this.y = py + Math.sin(a) * T.heliSpawnDist;
    this.spot.x = this.x; this.spot.y = this.y;
    this.angle = a + Math.PI;
    this.active = true;
    this.t = 0;
    this._show(true);
  }

  despawn() {
    if (!this.active) return;
    this.active = false;
    this.sees = false;
    this._show(false);
  }

  /** `P` player position, `covered` true when the player is under a roof (hideout), `known` the last seen point to search when the player is hidden. */
  update(dt, time, P, covered, known) {
    if (!this.active) { this.sees = false; return; }
    this.t += dt;
    const tx = covered ? known.x : P.x, ty = covered ? known.y : P.y;
    // the helicopter hovers just behind the light it carries
    const tdx = tx - this.x, tdy = ty - this.y, td = Math.hypot(tdx, tdy) || 1;
    const maxStep = T.heliSpeed * PX * dt;
    const hold = 4 * PX;
    if (td > hold) { this.x += (tdx / td) * Math.min(maxStep, td - hold); this.y += (tdy / td) * Math.min(maxStep, td - hold); }
    const want = Math.atan2(tdy, tdx);
    this.angle = Phaser.Math.Angle.RotateTo(this.angle, want, 2.4 * dt);
    // the light spot chases the target, wobbling when it has no clear sight
    const wob = covered ? 9 * PX : 2.2 * PX;
    const wx = tx + Math.cos(this.t * 1.7) * wob, wy = ty + Math.sin(this.t * 1.3) * wob;
    const sdx = wx - this.spot.x, sdy = wy - this.spot.y, sd = Math.hypot(sdx, sdy) || 1;
    const sMax = (covered ? 18 : 34) * PX * dt;
    const k = Math.min(1, sMax / sd);
    this.spot.x += sdx * k; this.spot.y += sdy * k;
    this.sees = !covered && Math.hypot(P.x - this.spot.x, P.y - this.spot.y) < T.heliSeeR;
    // draw
    this.shadow.setPosition(this.x + 26, this.y + 34).setRotation(this.angle).setScale(0.8);
    this.body.setPosition(this.x, this.y).setRotation(this.angle);
    this.rotor.setPosition(this.x + Math.cos(this.angle) * 4, this.y + Math.sin(this.angle) * 4).setRotation(time / 38);
    this.nav.setPosition(this.x - Math.cos(this.angle) * 40, this.y - Math.sin(this.angle) * 40)
      .setTint(Math.floor(time / 260) % 2 ? 0xff2a2a : 0x2a5bff).setAlpha(0.9);
    const r = T.heliSpotR;
    const g = this.beam.clear();
    const bx = this.spot.x - this.x, by = this.spot.y - this.y, bl = Math.hypot(bx, by) || 1;
    const nx = -by / bl * r * 0.6, ny = bx / bl * r * 0.6;
    g.fillStyle(0xfff1c2, 0.07).fillTriangle(this.x, this.y, this.spot.x + nx, this.spot.y + ny, this.spot.x - nx, this.spot.y - ny);
    g.fillStyle(0xfff6d6, this.sees ? 0.26 : 0.18).fillCircle(this.spot.x, this.spot.y, r);
    g.lineStyle(3, 0xffffff, this.sees ? 0.8 : 0.5).strokeCircle(this.spot.x, this.spot.y, r);
    this.glowSpot.setPosition(this.spot.x, this.spot.y).setScale(r / 15).setAlpha(0.32);
  }

  destroy() {
    for (const o of [this.shadow, this.body, this.rotor, this.beam, this.glowSpot, this.nav]) o?.destroy();
    this.shadow = this.body = this.rotor = this.beam = this.glowSpot = this.nav = null;
    this.active = false;
  }
}
