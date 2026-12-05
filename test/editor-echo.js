// node test/editor-echo.js — Home Assistant echoing our own (and older) configs must not rebuild the editor.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + __dirname + '/harness.html');
  await p.evaluate(() => {
    const ed = document.createElement('glow-floorplan-card-editor');
    ed.style.cssText = 'width:900px;display:block';
    ed.setConfig({ size: [600, 400], rooms: [{ name: 'A', points: [[0, 0], [300, 0], [300, 300], [0, 300]] }], devices: [{ type: 'label', entity: 'sensor.t', x: 100, y: 100 }, { entity: 'light.l', x: 200, y: 100 }] });
    ed.hass = { states: { 'sensor.t': { state: '21', attributes: { unit_of_measurement: '°C' } }, 'light.l': { state: 'on', attributes: {} } } };
    window.__cfgs = [];
    // Like Home Assistant: each change comes back a while later.
    ed.addEventListener('config-changed', (e) => { const c = e.detail.config; window.__cfgs.push(c); setTimeout(() => ed.setConfig(c), 600); });
    document.getElementById('row').appendChild(ed);
    window.__ed = ed;
  });
  const ed = p.locator('glow-floorplan-card-editor');
  await ed.locator('[data-mode="devices"]').click();
  await p.evaluate(() => { const ed = window.__ed; ed._sel = { kind: 'dev', i: 0 }; ed._render(); });
  const sel = ed.locator('select[data-d="tap"]');
  await sel.selectOption('more-info');
  await p.evaluate(() => (window.__mark = window.__ed.shadowRoot.querySelector('select[data-d="tap"]')));
  await p.waitForTimeout(150);
  await sel.selectOption('navigate');
  await p.waitForTimeout(150);
  await p.evaluate(() => (window.__mark2 = window.__ed.shadowRoot.querySelector('select[data-d="tap"]')));
  await ed.locator('input[data-d="nav"]').fill('/lovelace/bad');
  await ed.locator('input[data-d="nav"]').dispatchEvent('change');
  await p.waitForTimeout(1200);
  const r = await p.evaluate(() => {
    const ed = window.__ed;
    const s = ed.shadowRoot.querySelector('select[data-d="tap"]');
    return { same: s === window.__mark2, tap: s && s.value, nav: (ed.shadowRoot.querySelector('input[data-d="nav"]') || {}).value, cfg: JSON.stringify(window.__cfgs.at(-1).devices[0].tap_action) };
  });
  await b.close();
  console.log(JSON.stringify(r));
  const ok = r.same && r.tap === 'navigate' && r.nav === '/lovelace/bad' && r.cfg.includes('/lovelace/bad') && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
