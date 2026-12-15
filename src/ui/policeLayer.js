// Police layer for the minimap (HUDScene) and the full map (OverlayScene): the "last seen" search zone, hideouts (P-hus), repaint
// workshops, the pound and the helicopter. Original symbols: a pulsing amber ring for the zone, blue squares with a P, an orange
// spray-can square, a red crate for the pound.
import { C } from './theme.js';

/**
 * @param {Phaser.GameObjects.Graphics} g
 * @param {object} police  ctx.systems.police
 * @param {number} heat    state.heat
 * @param {(wx:number, wy:number) => {x:number,y:number}} toXY world px -> screen px
 * @param {object} o  { rScale (world px -> screen px), inside(x,y)->bool, clampR(x,y,r)->r, time, s (symbol size 1 = minimap) }
 * @returns {{x:number,y:number,text:string,color:number}[]} labels the caller may print
 */
export function drawPoliceLayer(g, police, heat, toXY, o) {
  const labels = [];
  if (!police?.getPlaces) return labels;
  const s = o.s || 1, wanted = heat > 0, time = o.time || 0;
  const pl = police.getPlaces();
  const pulse = 0.5 + 0.5 * Math.sin(time / 260);
  const zone = wanted ? police.getSearchZone?.() : null;
  if (zone) {
    const c = toXY(zone.x, zone.y);
    let r = zone.r * o.rScale;
    if (o.clampR) r = o.clampR(c.x, c.y, r);
    if (r > 3 && (!o.inside || o.inside(c.x, c.y))) {
      g.fillStyle(C.gold, 0.1 + 0.07 * pulse).fillCircle(c.x, c.y, r);
      g.lineStyle(2 * s, C.gold, 0.55 + 0.35 * pulse).strokeCircle(c.x, c.y, r);
      g.lineStyle(1 * s, C.gold, 0.35).strokeCircle(c.x, c.y, r * 0.55);
      labels.push({ x: c.x, y: c.y - r - 4, text: 'LAST SEEN', color: C.gold });
    }
  }
  const ok = (p) => !o.inside || o.inside(p.x, p.y);
  if (wanted) {
    for (const h of pl.hideouts) {
      const p = toXY(h.x, h.y);
      if (!ok(p)) continue;
      const b = 4.6 * s;
      g.fillStyle(C.ink, 1).fillRect(p.x - b - 1, p.y - b - 1, 2 * b + 2, 2 * b + 2).fillStyle(C.blue, 1).fillRect(p.x - b, p.y - b, 2 * b, 2 * b);
      g.fillStyle(C.paper, 1).fillRect(p.x - b * 0.55, p.y - b * 0.7, b * 0.38, b * 1.4).fillRect(p.x - b * 0.55, p.y - b * 0.7, b * 1.1, b * 0.38).fillRect(p.x - b * 0.55, p.y - b * 0.05, b * 1.1, b * 0.38).fillRect(p.x + b * 0.17, p.y - b * 0.7, b * 0.38, b * 1.08);
      labels.push({ x: p.x + b + 3, y: p.y, text: h.name, color: C.blue });
    }
    for (const w of pl.workshops) {
      const p = toXY(w.x, w.y);
      if (!ok(p)) continue;
      const b = 4.6 * s;
      g.fillStyle(C.ink, 1).fillRect(p.x - b - 1, p.y - b - 1, 2 * b + 2, 2 * b + 2).fillStyle(C.orange, 1).fillRect(p.x - b, p.y - b, 2 * b, 2 * b);
      g.fillStyle(C.paper, 1).fillRect(p.x - b * 0.4, p.y - b * 0.1, b * 0.8, b * 0.9).fillRect(p.x - b * 0.2, p.y - b * 0.7, b * 0.4, b * 0.6); // spray can
      labels.push({ x: p.x + b + 3, y: p.y, text: `${w.name} (repaint)`, color: C.orange });
    }
  }
  if (pl.impound && police.getImpounded?.().length) {
    const p = toXY(pl.impound.x, pl.impound.y);
    if (ok(p)) {
      const b = 4.6 * s;
      g.fillStyle(C.ink, 1).fillRect(p.x - b - 1, p.y - b - 1, 2 * b + 2, 2 * b + 2).fillStyle(C.red, 1).fillRect(p.x - b, p.y - b, 2 * b, 2 * b);
      g.lineStyle(1.4 * s, C.paper, 1).strokeRect(p.x - b * 0.6, p.y - b * 0.6, b * 1.2, b * 1.2).lineBetween(p.x - b * 0.6, p.y - b * 0.6, p.x + b * 0.6, p.y + b * 0.6);
      labels.push({ x: p.x + b + 3, y: p.y, text: `${pl.impound.name}: your vehicle`, color: C.red });
    }
  }
  const heli = wanted ? police.getHeli?.() : null;
  if (heli) {
    const p = toXY(heli.x, heli.y), sp = toXY(heli.spot.x, heli.spot.y);
    if (ok(sp)) g.lineStyle(1.6 * s, 0xfff1c2, 0.9).strokeCircle(sp.x, sp.y, 5 * s);
    if (ok(p)) {
      const a = time / 70;
      g.lineStyle(1.8 * s, C.paper, 1).lineBetween(p.x + Math.cos(a) * 5 * s, p.y + Math.sin(a) * 5 * s, p.x - Math.cos(a) * 5 * s, p.y - Math.sin(a) * 5 * s)
        .lineBetween(p.x + Math.cos(a + 1.57) * 5 * s, p.y + Math.sin(a + 1.57) * 5 * s, p.x - Math.cos(a + 1.57) * 5 * s, p.y - Math.sin(a + 1.57) * 5 * s);
      g.fillStyle(Math.floor(time / 200) % 2 ? C.red : C.blue, 1).fillCircle(p.x, p.y, 2.4 * s);
    }
  }
  return labels;
}
