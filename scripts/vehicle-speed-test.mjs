import { openGame, env } from './test/lib/game.mjs';

const t = await openGame({ shotsDir: env.shots('screenshots/vehicle-speed') });
const level = () => t.G(() => window.__game.scene.getScene('Game').ctx.state.vehicleSpeedMultiplier);

async function measure() {
  return t.G(() => {
    const game = window.__game.scene.getScene('Game');
    const Vehicle = game.vehicles[0].constructor;
    // Use a clear road and the accelerated simulation's maximum step.
    const road = {
      surfaceAt: () => 'road',
      isWater: () => false,
      isBuilding: () => false,
      pushOut: () => ({ hit: false }),
    };
    const cases = [
      ['hatchback', 'smallcar', 'player'], ['ebike', 'ebike', 'player'],
      ['cityBike', 'bike', 'player'], ['cargoBike', 'cargobike', 'player'],
      ['traffic', 'smallcar', 'ai'], ['police', 'police', 'police'],
    ];
    return Object.fromEntries(cases.map(([name, type, driver]) => {
      const v = new Vehicle(game, road, type, 0, 0, { driver });
      v.input.throttle = 1;
      v.update(0.025);
      const acceleration = v.speedMps / 0.025;
      for (let i = 1; i < 800; i++) v.update(0.025);
      const topSpeed = v.speedMps;
      v.destroy();
      return [name, { acceleration, topSpeed }];
    }));
  });
}

async function reloadSave() {
  await t.page.reload();
  await t.waitFor(() => window.__game?.scene.isActive('CitySelect'));
  await t.press('Enter');
  await t.waitFor(() => window.__game.scene.isActive('CharacterSelect'));
  await t.press('Enter');
  await t.waitForGame();
}

try {
  await t.newGame();
  await t.press('Escape');
  await t.waitFor(() => window.__game.scene.isActive('Overlay'));
  t.check('new game starts at Normal', await level() === 1);
  const normal = await measure();

  await t.press('ArrowUp'); // wrap from Resume to Vehicle Speed
  await t.press('ArrowRight');
  t.check('keyboard selects Fast', await level() === 1.25);
  const fast = await measure();

  const canvas = await t.page.locator('canvas').boundingBox();
  await t.page.mouse.click(canvas.x + canvas.width * (1127 / 1280), canvas.y + canvas.height * (385 / 720));
  t.check('pointer selects Very fast', await level() === 1.5);
  const veryFast = await measure();
  await t.shot('pause-vehicle-speed');

  for (const type of ['hatchback', 'ebike', 'cityBike', 'cargoBike', 'traffic', 'police']) {
    const boosted = type === 'hatchback' || type === 'ebike';
    for (const [label, measurements, multiplier] of [['Fast', fast, 1.25], ['Very fast', veryFast, 1.5]]) {
      const expected = boosted ? multiplier : 1;
      const speedRatio = measurements[type].topSpeed / normal[type].topSpeed;
      const accelRatio = measurements[type].acceleration / normal[type].acceleration;
      t.check(`${type} speed and acceleration at ${label}`,
        Math.abs(speedRatio - expected) < 0.005 && Math.abs(accelRatio - expected) < 0.0001,
        { normalMps: normal[type].topSpeed, measuredMps: measurements[type].topSpeed, accelRatio });
    }
  }

  await reloadSave();
  t.check('reload restores Very fast without a separate save action', await level() === 1.5);
  await t.G(() => {
    const { cityId, characterId } = window.__game.scene.getScene('Game').ctx.state;
    const key = `aarhus-express:v1:${cityId}:${characterId}`;
    const save = JSON.parse(localStorage.getItem(key));
    delete save.vehicleSpeedMultiplier;
    localStorage.setItem(key, JSON.stringify(save));
  });
  await reloadSave();
  t.check('an older save defaults to Normal', await level() === 1);
} finally {
  await t.close();
}
process.exitCode = t.finish();
