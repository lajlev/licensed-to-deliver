// Resolves the hunt places of data/hideouts.js to world positions (snapped to the nearest drive node).
import { PX } from '../../config.js';
import { HIDEOUTS, WORKSHOPS, IMPOUND } from '../../data/hideouts.js';

function streetPoint(world, name) {
  const m = world.map, si = m.streets.indexOf(name);
  if (si < 0) return null;
  let best = null;
  m.roads.forEach((f, i) => { if (m.roadStreet[i] === si && (!best || f.length > best.length)) best = f; });
  if (!best) return null;
  const k = 3 + 2 * Math.floor((best.length - 3) / 4); // a point near the middle of the polyline
  return { x: best[k], y: best[k + 1] };
}

function resolve(world, def) {
  let p = null;
  if (def.at) { const lm = world.landmark(def.at); if (lm) p = { x: lm.x + (def.dx || 0), y: lm.y + (def.dy || 0) }; }
  else if (def.street) p = streetPoint(world, def.street);
  if (!p) return null;
  const g = world.drive;
  const n = g.nearest(p.x, p.y, 600);
  const x = n >= 0 ? g.x[n] : p.x, y = n >= 0 ? g.y[n] : p.y;
  return { id: def.id, name: def.name, x, y };
}

/** { hideouts: [{id,name,x,y,r}], workshops: [...], impound: {id,name,x,y,r} | null } */
export function resolvePlaces(world) {
  const out = { hideouts: [], workshops: [], impound: null };
  for (const d of HIDEOUTS) { const p = resolve(world, d); if (p) out.hideouts.push({ ...p, r: 11 * PX }); }
  for (const d of WORKSHOPS) { const p = resolve(world, d); if (p) out.workshops.push({ ...p, r: 9 * PX }); }
  const im = resolve(world, IMPOUND);
  if (im) out.impound = { ...im, r: 14 * PX };
  return out;
}
