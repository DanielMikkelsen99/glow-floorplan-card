// node test/layout-kiosk.js — a card with layout_from shows language/kiosk/guest settings and only writes its own keys.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('file://' + __dirname + '/harness.html');
  const r = await page.evaluate(async () => {
    const ed = document.createElement('glow-floorplan-card-editor');
    ed.hass = { states: { 'input_boolean.gaester': { state: 'off', attributes: {} } } };
    let out = null;
    ed.addEventListener('config-changed', (e) => (out = e.detail.config));
    ed.setConfig({ type: 'custom:glow-floorplan-card', layout_from: 'dashboard-forside', kiosk: 'always' });
    document.getElementById('row').appendChild(ed);
    await new Promise((res) => setTimeout(res, 100));
    const sr = ed.shadowRoot;
    const has = !!sr.querySelector('[data-g="guest_pin"]') && !!sr.querySelector('[data-g="kiosk"]');
    const pin = sr.querySelector('[data-g="guest_pin"]');
    pin.value = '4711';
    pin.dispatchEvent(new Event('change'));
    return { has, out };
  });
  await b.close();
  console.log(JSON.stringify(r));
  const o = r.out || {};
  const ok = r.has && o.layout_from === 'dashboard-forside' && o.kiosk === 'always' && /^[0-9a-f]{64}$/.test(o.guest_pin_hash || '') && !o.rooms && !o.floors && !o.devices && !o.size && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
