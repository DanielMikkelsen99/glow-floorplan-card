// node test/walls-ac.js — 3D walls in full height / low edge, floor-to-ceiling windows, air conditioner.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync(__dirname + '/example.json', 'utf8'));
const src = fs.readFileSync(__dirname + '/readme-shot.js', 'utf8');
eval(src.slice(src.indexOf('cfg.furniture'), src.indexOf('(async () =>')).replace('const S =', 'globalThis.S ='));
cfg.furniture.push({ type: 'air_conditioner', x: 420, y: 528, entity: 'climate.ac' }, { type: 'radiator', x: 330, y: 113, entity: 'climate.rad' });
cfg.doors.push({ type: 'window', line: [772, 520, 772, 640], full: true });
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 560 }, deviceScaleFactor: 1.3 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('file://' + __dirname + '/harness.html');
  const r = await page.evaluate(async ({ cfg, st }) => {
    const states = { ...st,
      'climate.ac': { state: 'cool', attributes: { friendly_name: 'Aircondition', temperature: 22, current_temperature: 25.1, hvac_action: 'cooling', hvac_modes: ['off', 'cool', 'heat', 'auto'] } },
      'climate.rad': { state: 'heat', attributes: { friendly_name: 'Radiator', temperature: 21, current_temperature: 19, hvac_action: 'heating', hvac_modes: ['off', 'heat'] } } };
    const calls = [];
    const hass = { states, callService: (d, s, data) => calls.push([d, s, data]) };
    const row = document.getElementById('row');
    const cards = ['', 'full', 'low'].map((walls) => {
      const c = document.createElement('glow-floorplan-card');
      c.setConfig({ ...cfg, view: '3d', view_toggle: false, view_3d: walls ? { walls } : undefined });
      c.style.cssText = 'display:block;width:470px';
      c.hass = hass;
      row.appendChild(c);
      return c;
    });
    await new Promise((res) => setTimeout(res, 600));
    const c0 = cards[0];
    c0._openQuick({ kind: 'entity', entity: 'climate.ac' }, { x: 200, y: 300 });
    const qp = c0.shadowRoot.querySelector('.qp');
    const modes = [...qp.querySelectorAll('[data-q="hvac"]')].map((x) => x.textContent);
    qp.querySelector('[data-q="hvac"][data-v="heat"]').click();
    c0._closeQuick();
    return { heights: cards.map((c) => c._makeRenderer().r.wallH()), modes, calls, glows: c0.shadowRoot.querySelectorAll('.heatpulse').length };
  }, { cfg, st: S(false) });
  await page.screenshot({ path: __dirname + '/shot-walls.png' });
  await b.close();
  console.log(JSON.stringify(r));
  const ok = r.heights[0] === 70 && r.heights[1] >= 110 && r.heights[1] <= 200 && r.heights[2] === 8 && r.modes.join() === 'Fra,Køl,Varme,Auto' && r.calls[0][1] === 'set_hvac_mode' && r.glows === 2 && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
