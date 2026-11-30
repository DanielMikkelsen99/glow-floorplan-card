// Build a floor from a vacuum map (Glow Vacuum Map rooms with bbox in mm).
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const rooms = [
  { bbox: [-1600, -14050, 2650, -10550], center: [495, -12242], id: 9, name: 'Soveværelse' },
  { bbox: [-1050, -4700, 3250, 850], center: [1300, -532], id: 19, name: 'Kitchen' },
  { bbox: [-1050, -17200, 3500, -13800], center: [1189, -15431], id: 21, name: 'Room 21' },
  { bbox: [3150, -900, 5450, 1350], center: [4433, 240], id: 22, name: 'Bathroom' },
  { bbox: [2850, -7050, 5400, -800], center: [4341, -3464], id: 24, name: 'Gangen' },
  { bbox: [2500, -14550, 5050, -11750], center: [3883, -13141], id: 29, name: 'Elliot' },
  { bbox: [4900, -13300, 7900, -8300], center: [6320, -11002], id: 31, name: 'Room 31' },
  { bbox: [-1550, -11800, 5050, -2500], center: [1577, -7137], id: 33, name: 'Living room' },
  { bbox: [-4250, -5250, -1450, -2500], center: [-2802, -3683], id: 36, name: 'Room 36' },
  { bbox: [-4200, -8150, -1800, -5200], center: [-3083, -6656], id: 37, name: 'Udestue' },
];
const states = {
  'sun.sun': { state: 'above_horizon', attributes: {} },
  'vacuum.robot': { state: 'docked', attributes: {} },
  'sensor.robot_kort_position': { state: 'ok', attributes: { friendly_name: 'Robot kort position', vacuum_entity: 'vacuum.robot', rooms, x: 1300, y: -6000, map_version: 1 } },
};
const cfg = { type: 'custom:glow-floorplan-card', floors: [{ name: 'Stueetage', rooms: [] }] };
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1400, height: 1300 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('file://' + __dirname + '/harness.html');
  await page.evaluate(({ cfg, states }) => {
    const ed = document.createElement('glow-floorplan-card-editor'); ed.style.cssText = 'width:560px;display:block';
    ed.hass = { states }; ed.setConfig(cfg);
    ed.addEventListener('config-changed', (e) => { window.__last = e.detail.config; ed.setConfig(e.detail.config); });
    document.getElementById('row').appendChild(ed);
  }, { cfg, states });
  const ed = page.locator('glow-floorplan-card-editor');
  console.log('PANEL', await ed.locator('[data-vac="build"]').count());
  await ed.locator('[data-vac="rot"]').selectOption('90');
  await ed.locator('[data-vac="build"]').click();
  await page.waitForTimeout(300);
  let last = await page.evaluate(() => window.__last);
  const fl = last.floors ? last.floors[0] : last;
  console.log('SIZE', JSON.stringify(last.size), 'ROOMS', fl.rooms.map((r) => `${r.name}:${r.points.length}`).join(' '));
  console.log('REBUILD', await ed.locator('[data-vac="build"]').textContent());
  await ed.screenshot({ path: __dirname + '/shot-vacfloor-editor.png' });
  // Overlap check: no two rooms share area (sample points).
  const pip = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i]; const [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
  let overlaps = 0;
  for (let x = 0; x < last.size[0]; x += 7) for (let y = 0; y < last.size[1]; y += 7) if (fl.rooms.filter((r) => pip(x + 0.3, y + 0.3, r.points)).length > 1) overlaps++;
  console.log('OVERLAP SAMPLES', overlaps);
  // Card with the built floor, tracking the robot by room names.
  await page.evaluate(({ last, states }) => {
    const card = document.createElement('glow-floorplan-card');
    const floors = last.floors || [{ rooms: last.rooms }];
    floors[0].devices = [{ entity: 'vacuum.robot', x: 100, y: 100 }];
    card.setConfig({ ...last, floors, perspective_2d: false });
    card.hass = { states }; card.style.cssText = 'width:560px;display:block';
    document.getElementById('row').appendChild(card);
  }, { last, states });
  await page.waitForTimeout(500);
  await page.locator('glow-floorplan-card').screenshot({ path: __dirname + '/shot-vacfloor-card.png' });
  console.log('ERRORS', JSON.stringify(errs));
  await b.close();
})();
