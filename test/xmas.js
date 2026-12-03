// node test/xmas.js — Christmas lights: a real click on the bulbs toggles the light in 2D, default (perspective) 2D and 3D.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 700 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + __dirname + '/harness.html');
  await p.evaluate(() => {
    window.__actions = [];
    const rooms = [{ name: 'A', points: [[110, 72], [597, 72], [597, 600], [110, 600]] }];
    const furniture = [
      { type: 'xmas_string', x: -152, y: 333, w: 500, rotation: 90, light: 'switch.julelys' },
      { type: 'xmas_icicle', x: 110, y: 60, w: 487, rotation: 180, light: 'switch.julelys' },
    ];
    for (const [i, extra] of [[0, { view: '2d', perspective_2d: false }], [1, { view: '2d' }], [2, { view: '3d' }]]) {
      const c = document.createElement('glow-floorplan-card');
      c.setConfig({ size: [700, 700], rooms, devices: [], furniture, ...extra });
      c.style.cssText = 'display:inline-block;width:440px;vertical-align:top';
      c.hass = { states: { 'switch.julelys': { state: 'on', attributes: {} } }, callWS: async () => ({}) };
      c.addEventListener('hass-action', (e) => window.__actions.push(i + ':' + e.detail.action));
      document.getElementById('row').appendChild(c);
    }
  });
  await p.waitForTimeout(800);
  await p.evaluate(() => document.querySelectorAll('glow-floorplan-card').forEach((c) => c.shadowRoot.querySelectorAll('.room-hit[data-lamp]').forEach((h) => { h.style.fill = 'rgba(255,0,80,.35)'; h.querySelectorAll('*').forEach((k) => (k.style.fill = 'rgba(255,0,80,.35)')); })));
  await p.screenshot({ path: __dirname + '/shot-xmas.png' });
  const cards = p.locator('glow-floorplan-card');
  const res = {};
  for (const i of [0, 1, 2]) {
    // Click on the bulbs themselves: one in the middle of each string.
    const pts = await cards.nth(i).evaluate((c) => {
      const bulbs = [...c.shadowRoot.querySelectorAll('circle.twk[r="2.2"], circle.twk[r="2"], circle.twk[r="1.8"]')];
      const bx = bulbs.map((el) => el.getBoundingClientRect()).map((r) => [r.left + r.width / 2, r.top + r.height / 2]);
      // first and second string: pick a bulb half way through each half of the list
      return [bx[Math.floor(bx.length * 0.2)], bx[Math.floor(bx.length * 0.75)]];
    });
    res[i] = [];
    for (const [x, y] of pts) {
      const before = await p.evaluate(() => window.__actions.length);
      await p.mouse.click(x, y);
      await p.waitForTimeout(350);
      res[i].push((await p.evaluate(() => window.__actions.length)) > before);
    }
  }
  await b.close();
  console.log(JSON.stringify(res));
  if (errs.length) console.log(errs);
  const ok = Object.values(res).every((a) => a.every(Boolean)) && !errs.length;
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
