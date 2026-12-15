// Game-time-faithful speed-up for scripts written against real time at timescale 1.
//
// The game runs at x1 whenever the script is NOT waiting, and at x TIMESCALE only while the script waits
// (page.waitForTimeout, page.waitForFunction, or the in-page window.__simSleep). A wait of `ms` returns once the game has
// simulated ms/1000 seconds (window.__sim, src/core/timescale.js), or after ms of real time (menus / paused game, where the
// sim does not advance). So:
//   - at x1 this is stock Playwright behaviour;
//   - at xN the game state the assertions see is the same as at x1 (every wait covers the same simulated time and the
//     round trips between waits stay x1), only reached about N times faster in wall time;
//   - timers that expire during UI round trips (key presses, evaluates) are not accelerated, so they cannot expire early.
// waitForFunction (waiting for something to HAPPEN) runs the game at xN until the condition holds.
const FLOOR_MS = 30; // real-time floor so a key can be held for a few frames

// Frame-cost meter. Headless Chrome paces requestAnimationFrame to the display's refresh rate, so on a 60 Hz screen
// game.loop.actualFps is pinned at 60 however cheap the frame is. Instead, time the work inside each game.step()
// and report the frame rate that work could sustain: window.__capacityFps() (mean) and window.__frameWork() (detail).
// window.__resetFrameWork() starts a fresh measuring window.
export const FRAME_METER_SRC = `(() => {
  if (window.__capacityFps) return;
  const buf = []; const MAX = 1200;
  window.__resetFrameWork = () => { buf.length = 0; };
  window.__frameWork = () => {
    if (!buf.length) return null;
    const avgMs = buf.reduce((a, b) => a + b, 0) / buf.length;
    const sorted = buf.slice().sort((a, b) => b - a);
    const p99Ms = sorted[Math.floor(sorted.length * 0.01)];
    return { frames: buf.length, avgMs, p99Ms, fps: Math.round(1000 / Math.max(avgMs, 0.1)), p1LowFps: Math.round(1000 / Math.max(p99Ms, 0.1)) };
  };
  window.__capacityFps = () => { const w = window.__frameWork(); return w ? w.fps : (window.__game ? window.__game.loop.actualFps : 0); };
  const hook = setInterval(() => {
    const g = window.__game; const loop = g && g.loop;
    if (!loop || typeof loop.callback !== 'function' || !loop.started || loop.__metered) return;
    const orig = loop.callback; // TimeStep calls this.callback(time, delta) once per frame (= game.step)
    loop.callback = (time, delta) => { const t0 = performance.now(); orig(time, delta); buf.push(performance.now() - t0); if (buf.length > MAX) buf.shift(); };
    loop.__metered = true; clearInterval(hook);
  }, 50);
})();`;

const SIM_SLEEP_SRC = (scale) => `(() => {
  if (window.__simSleep) return;
  window.__targetScale = ${scale};
  const setScale = (n) => { try { window.__setTimeScale && window.__setTimeScale(n); } catch (e) {} };
  window.__simSleep = (ms) => new Promise((resolve) => {
    const t0 = performance.now(), s0 = window.__sim ? window.__sim.simSeconds : null, floor = Math.min(ms, ${FLOOR_MS});
    if (s0 !== null) setScale(window.__targetScale);
    const done = () => { setScale(1); resolve(); };
    const tick = () => {
      const real = performance.now() - t0;
      const simDone = s0 !== null && window.__sim && (window.__sim.simSeconds - s0) * 1000 >= ms;
      if (real >= ms || (simDone && real >= floor)) return done();
      setTimeout(tick, 8);
    };
    tick();
  });
})();`;

export async function speedUp(page) {
  const scale = Number(process.env.TIMESCALE) || 1;
  await page.addInitScript(FRAME_METER_SRC);
  await page.addInitScript(SIM_SLEEP_SRC(scale));
  if (scale <= 1) return page; // identical to stock Playwright at x1
  const realWait = page.waitForTimeout.bind(page);
  const realFn = page.waitForFunction.bind(page);
  const setScale = (n) => page.evaluate((n) => { if (window.__sim) window.__setTimeScale(n); }, n).catch(() => {});
  page.waitForTimeout = async (ms) => {
    if (!(ms > FLOOR_MS)) return realWait(ms);
    try { await page.evaluate((m) => (window.__simSleep ? window.__simSleep(m) : new Promise((r) => setTimeout(r, m))), ms); }
    catch { await realWait(ms); } // page navigating/closing
  };
  page.waitForFunction = async (...args) => {
    await setScale(scale);
    try { return await realFn(...args); } finally { await setScale(1); }
  };
  return page;
}
