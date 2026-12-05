// node test/wall-toggle.js — wall height picked under the plan in 3D (low/half/full); full walls keep windows and doors at normal height.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1500, height: 760 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + __dirname + '/harness.html');
  const cfg = {
    size: [700, 500], view: '3d',
    rooms: [
      { name: 'A', points: [[20, 20], [400, 20], [400, 480], [20, 480]] },
      { name: 'B', points: [[400, 20], [680, 20], [680, 480], [400, 480]] },
    ],
    devices: [],
    doors: [
      { type: 'door', line: [400, 200, 400, 260] },
      { type: 'window', line: [100, 480, 220, 480] },
      { type: 'window', line: [460, 480, 600, 480], full: true },
      { type: 'window', line: [20, 150, 20, 300] },
    ],
  };
  await p.evaluate((cfg) => {
    localStorage.clear();
    for (let i = 0; i < 3; i++) {
      const c = document.createElement('glow-floorplan-card');
      c.setConfig(cfg);
      c.style.cssText = 'display:inline-block;width:480px;vertical-align:top';
      c.hass = { states: {}, callWS: async () => ({}) };
      document.getElementById('row').appendChild(c);
    }
  }, cfg);
  await p.waitForTimeout(600);
  const cards = p.locator('glow-floorplan-card');
  const res = { buttons: await cards.nth(0).locator('.wallbtn [data-walls]').count() };
  await cards.nth(0).locator('.wallbtn [data-walls="low"]').click();
  await p.waitForTimeout(300);
  // Same page path: the pick is remembered for the next cards drawn.
  await cards.nth(2).locator('.wallbtn [data-walls="full"]').click();
  await p.waitForTimeout(400);
  res.on = [];
  for (const i of [0, 1, 2]) res.on.push(await cards.nth(i).locator('.wallbtn span.on').getAttribute('data-walls'));
  res.saved = await p.evaluate(() => localStorage.getItem('glow-floorplan-walls:' + location.pathname));
  // 2D: no wall button.
  await cards.nth(1).locator('button.viewbtn').click();
  await p.waitForTimeout(300);
  res.in2d = await cards.nth(1).locator('.wallbtn').count();
  await cards.nth(1).locator('button.viewbtn').click();
  await p.waitForTimeout(300);
  // Card 0 to half for the screenshot (low, half, full side by side): set state directly per card.
  await p.evaluate(() => {
    const cs = document.querySelectorAll('glow-floorplan-card');
    cs[0]._walls = 'low'; cs[0]._render(true);
    cs[1]._walls = ''; cs[1]._render(true);
    cs[2]._walls = 'full'; cs[2]._render(true);
  });
  await p.waitForTimeout(500);
  await p.screenshot({ path: __dirname + '/shot-wall-toggle.png' });
  await b.close();
  console.log(JSON.stringify(res));
  const ok = res.buttons === 3 && res.on[2] === 'full' && res.saved === 'full' && res.in2d === 0 && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
