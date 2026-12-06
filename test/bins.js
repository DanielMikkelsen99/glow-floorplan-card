// node test/bins.js — waste bins light up from 17:00 the day before until 12:00 on the day, and show in the kiosk.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const res = {};
  const errs = [];
  for (const [label, time] of [['evening', '2026-12-07T18:30:00'], ['afternoon', '2026-12-07T15:00:00'], ['morning', '2026-12-08T09:00:00']]) {
    const p = await b.newPage({ viewport: { width: 1300, height: 600 } });
    p.on('pageerror', (e) => errs.push(e.message));
    await p.clock.setFixedTime(new Date(time));
    await p.goto('file://' + __dirname + '/harness.html');
    res[label] = await p.evaluate(async () => {
      const states = {
        'sensor.rest': { state: '1', attributes: { unit_of_measurement: 'd' } },
        'sensor.plast': { state: '6', attributes: {} },
        'sensor.pap': { state: '2026-12-08', attributes: { device_class: 'date' } },
      };
      const cfg = {
        size: [500, 300], rooms: [{ name: 'Hus', points: [[20, 20], [480, 20], [480, 180], [20, 180]] }], devices: [],
        furniture: [
          { type: 'bin_black', x: 60, y: 220, entity: 'sensor.rest' },
          { type: 'bin_green', x: 130, y: 220, entity: 'sensor.plast' },
          { type: 'bin_blue', x: 200, y: 220, entity: 'sensor.pap' },
          { type: 'bin_red', x: 270, y: 240 },
        ],
      };
      const out = {};
      for (const [k, extra] of [['plan', { view: '2d', perspective_2d: false }], ['3d', { view: '3d' }], ['kiosk', { kiosk: 'always', view: '2d' }]]) {
        const c = document.createElement('glow-floorplan-card');
        c.setConfig({ ...cfg, ...extra });
        c.style.cssText = 'display:inline-block;width:400px;vertical-align:top';
        c.hass = { states, callWS: async () => ({}) };
        document.getElementById('row').appendChild(c);
        await new Promise((r) => setTimeout(r, 300));
        out[k] = k === 'kiosk' ? [...c.shadowRoot.querySelectorAll('.kchip span')].map((e) => e.textContent).filter((t) => /spand|boks/i.test(t)) : c.shadowRoot.querySelectorAll('.pulse').length;
        if (k === 'kiosk') c.remove();
      }
      return out;
    });
    if (label === 'evening') await p.screenshot({ path: __dirname + '/shot-bins.png' });
    await p.close();
  }
  await b.close();
  console.log(JSON.stringify(res));
  // Evening 7/12: rest (1 day) and pap (date 8/12) go out; afternoon: none yet; morning 8/12: pap is emptied today.
  const ok = res.evening.plan === 2 && res.evening['3d'] === 2 && JSON.stringify(res.evening.kiosk) === '["Sort spand skal ud i aften","Blå spand skal ud i aften"]'
    && res.afternoon.plan === 0 && res.morning.plan === 1 && JSON.stringify(res.morning.kiosk) === '["Blå spand tømmes i dag"]' && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
