// node test/garden.js — garden furniture, patio heater, awning, watering and wood stove in 2D, perspective and 3D; taps.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1500, height: 1000 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + __dirname + '/harness.html');
  const mk = (on) => ({
    'switch.varmer': { state: on ? 'on' : 'off', attributes: {} },
    'cover.markise': { state: on ? 'open' : 'closed', attributes: { current_position: on ? 100 : 0 } },
    'valve.have': { state: on ? 'open' : 'closed', attributes: {} },
    'sensor.ovn': { state: on ? '180' : '21', attributes: { unit_of_measurement: '°C', device_class: 'temperature' } },
  });
  const cfg = {
    size: [800, 700],
    rooms: [{ name: 'Stue', points: [[100, 60], [700, 60], [700, 360], [100, 360]] }],
    devices: [],
    furniture: [
      { type: 'wood_stove', x: 380, y: 75, entity: 'sensor.ovn' },
      { type: 'sofa_3', x: 320, y: 250 },
      { type: 'awning', x: 120, y: 372, w: 320, h: 200, entity: 'cover.markise' },
      { type: 'garden_table', x: 180, y: 420 },
      { type: 'parasol', x: 470, y: 420 },
      { type: 'garden_table', x: 520, y: 475 },
      { type: 'sun_lounger', x: 140, y: 560, rotation: 90 },
      { type: 'garden_lounge', x: 340, y: 600 },
      { type: 'patio_heater', x: 300, y: 450, light: 'switch.varmer' },
      { type: 'sprinkler', x: 600, y: 520, w: 160, h: 160, entity: 'valve.have' },
    ],
  };
  await p.evaluate(({ cfg, on, off }) => {
    window.__acts = [];
    for (const [states, view, extra] of [[on, '2d', { perspective_2d: false }], [on, '2d', {}], [on, '3d', {}], [off, '3d', {}]]) {
      const c = document.createElement('glow-floorplan-card');
      c.setConfig({ ...cfg, view, ...extra });
      c.style.cssText = 'display:inline-block;width:360px;vertical-align:top';
      c.hass = { states, callWS: async () => ({}) };
      c.addEventListener('hass-action', (e) => window.__acts.push(e.detail.config.entity + ':' + e.detail.config.tap_action.action));
      document.getElementById('row').appendChild(c);
    }
  }, { cfg, on: mk(true), off: mk(false) });
  await p.waitForTimeout(900);
  await p.screenshot({ path: __dirname + '/shot-garden.png' });
  // Tap each live piece in each view.
  const cards = p.locator('glow-floorplan-card');
  const res = {};
  for (const ci of [0, 1, 2]) {
    res[ci] = [];
    for (const fi of [0, 2, 8, 9]) {
      const hit = cards.nth(ci).locator(`.room-hit[data-lamp="${fi}"]`);
      if (!(await hit.count())) { res[ci].push('nohit' + fi); continue; }
      const bx = await hit.first().boundingBox();
      await p.evaluate(() => (window.__acts = []));
      await p.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2);
      await p.waitForTimeout(350);
      res[ci].push((await p.evaluate(() => window.__acts[0])) || 'none' + fi);
    }
  }
  await b.close();
  console.log(JSON.stringify(res));
  const want = 'sensor.ovn:more-info,cover.markise:toggle,switch.varmer:toggle,valve.have:toggle';
  const ok = [0, 1, 2].every((k) => res[k].join() === want) && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
