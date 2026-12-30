// node test/pan-zoom.js — one finger moves the plan when zoomed in, and an air conditioner can be tapped where it is drawn in 3D.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync(__dirname + '/example.json', 'utf8'));
cfg.devices = []; // no icons in the way of the taps
cfg.furniture = [...(cfg.furniture || []), { type: 'air_conditioner', x: 420, y: 528, entity: 'climate.ac' }];
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 420, height: 900 }, hasTouch: true });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('file://' + __dirname + '/harness.html');
  await page.evaluate((cfg) => {
    const c = document.createElement('glow-floorplan-card');
    c.setConfig({ ...cfg, view: '3d' });
    c.style.cssText = 'display:block;width:380px';
    c.hass = { states: { 'climate.ac': { state: 'off', attributes: { friendly_name: 'AC', hvac_modes: ['off', 'cool'] } } } };
    c.addEventListener('hass-action', (e) => (window.__act = e.detail.config.entity));
    document.getElementById('row').appendChild(c);
    window.c = c;
  }, cfg);
  await page.waitForTimeout(500);

  // The middle of the air conditioner as drawn, just under the top of the wall.
  const at = await page.evaluate(() => {
    const { r } = c._makeRenderer();
    const v = r.view3d();
    const f = r.c.furniture.find((x) => x.type === 'air_conditioner');
    const [x, y] = v.proj(f.x + 85 / 2, f.y + 22 / 2, v.wallH * 0.95 - 9);
    const svg = c.shadowRoot.querySelector('.zoom svg');
    const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM());
    return [p.x, p.y];
  });
  await page.touchscreen.tap(at[0], at[1]);
  await page.waitForTimeout(500);
  const tapped = await page.evaluate(() => window.__act);

  const cdp = await page.context().newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const state = () => page.evaluate(() => ({ z: c._zoom && c._zoom.z, tx: c._zoom && c._zoom.tx, ty: c._zoom && c._zoom.ty, angle: c._angle, page: scrollY }));
  const [cx, cy] = await page.evaluate(() => { const q = c.shadowRoot.querySelector('.wrap').getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
  const drag = async (dx, dy) => {
    await touch('touchStart', [[cx, cy]]);
    for (let i = 1; i <= 10; i++) { await touch('touchMove', [[cx + (dx * i) / 10, cy + (dy * i) / 10]]); await page.waitForTimeout(16); }
    await touch('touchEnd', []);
    await page.waitForTimeout(300);
  };
  await touch('touchStart', [[cx - 25, cy], [cx + 25, cy]]);
  for (let i = 1; i <= 10; i++) { await touch('touchMove', [[cx - 25 - i * 4, cy], [cx + 25 + i * 4, cy]]); await page.waitForTimeout(16); }
  await touch('touchEnd', []);
  await page.waitForTimeout(400);
  const zoomed = await state();
  await drag(-30, -50);
  const panned = await state();
  await page.evaluate(() => c._resetTurn());
  await page.waitForTimeout(300);
  await drag(80, 0);
  const turned = await state();
  await b.close();

  const r = { tapped, zoom: +zoomed.z.toFixed(2), moved: [Math.round(panned.tx - zoomed.tx), Math.round(panned.ty - zoomed.ty)], turnedWhilePanning: panned.angle !== zoomed.angle, turnsWhenNotZoomed: turned.angle !== null };
  console.log(JSON.stringify(r));
  const ok = tapped === 'climate.ac' && r.zoom > 2 && r.moved[0] < -20 && r.moved[1] < -40 && !r.turnedWhilePanning && r.turnsWhenNotZoomed && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
