// node test/kiosk-lists.js — kiosk lists as chips (add and remove) and the three alarm modes.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1300, height: 1400 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + __dirname + '/harness.html');
  const res = {};
  for (const lf of [false, true]) {
    await p.evaluate((lf) => {
      document.getElementById('row').innerHTML = '';
      const ed = document.createElement('glow-floorplan-card-editor');
      ed.style.cssText = 'width:900px;display:block';
      const base = { kiosk: 'always', kiosk_status: ['sensor.a', 'sensor.b'] };
      ed.setConfig(lf ? { layout_from: 'x', ...base } : { size: [600, 400], rooms: [], ...base });
      ed.hass = { states: { 'sensor.a': { state: '1', attributes: { friendly_name: 'Temperatur stue' } }, 'sensor.c': { state: '2', attributes: {} } }, callWS: async () => ({}), connection: { sendMessagePromise: async () => ({ views: [] }) } };
      window.__cfgs = [];
      ed.addEventListener('config-changed', (e) => { window.__cfgs.push(e.detail.config); setTimeout(() => ed.setConfig(e.detail.config), 300); });
      document.getElementById('row').appendChild(ed);
      window.__ed = ed;
    }, lf);
    await p.waitForTimeout(400);
    const ed = p.locator('glow-floorplan-card-editor');
    const det = ed.locator('details.kioskdetails');
    if (!(await det.getAttribute('open'))) await det.locator('summary').click();
    const chipsOf = () => ed.locator('[data-grm="kiosk_status"]').count();
    const r = { start: await chipsOf() };
    await ed.locator('[data-grm="kiosk_status"][data-i="0"]').click();
    await p.waitForTimeout(500);
    r.afterRemove = await chipsOf();
    r.cfg1 = JSON.stringify(await p.evaluate(() => window.__cfgs.at(-1).kiosk_status));
    const add = ed.locator('input[data-g="kiosk_status"]');
    await add.fill('sensor.c');
    await add.press('Tab');
    await p.waitForTimeout(500);
    r.afterAdd = await chipsOf();
    r.cfg2 = JSON.stringify(await p.evaluate(() => window.__cfgs.at(-1).kiosk_status));
    await ed.locator('[data-grm="kiosk_status"][data-i="1"]').click();
    await ed.locator('[data-grm="kiosk_status"][data-i="0"]').click();
    await p.waitForTimeout(500);
    r.empty = await chipsOf();
    r.cfg3 = JSON.stringify(await p.evaluate(() => window.__cfgs.at(-1).kiosk_status === undefined));
    await ed.locator('select[data-g="kiosk_alarm_mode"]').selectOption('view');
    await p.waitForTimeout(400);
    r.mode = await p.evaluate(() => window.__cfgs.at(-1).kiosk_alarm_mode);
    if (!lf) await p.screenshot({ path: __dirname + '/shot-kiosk-lists.png', clip: { x: 0, y: 0, width: 920, height: 1400 } });
    res[lf ? 'layout_from' : 'plain'] = r;
  }
  // The kiosk itself: the alarm with a button, display only, and hidden.
  for (const mode of ['', 'view', 'off']) {
    res['alarm:' + (mode || 'button')] = await p.evaluate(async (mode) => {
      document.getElementById('row').innerHTML = '';
      const c = document.createElement('glow-floorplan-card');
      c.setConfig({ size: [400, 300], rooms: [], devices: [], kiosk: 'always', ...(mode ? { kiosk_alarm_mode: mode } : {}) });
      c.hass = { states: { 'alarm_control_panel.hus': { state: 'disarmed', attributes: { friendly_name: 'Alarm' } } }, callWS: async () => ({}) };
      document.getElementById('row').appendChild(c);
      await new Promise((r) => setTimeout(r, 400));
      const a = c.shadowRoot.querySelector('.kalarm');
      const out = { shown: !!a, button: !!(a && a.querySelector('button')) };
      c.remove();
      return out;
    }, mode);
  }
  await b.close();
  console.log(JSON.stringify(res, null, 1));
  const ok = ['plain', 'layout_from'].every((k) => { const r = res[k]; return r.start === 2 && r.afterRemove === 1 && r.cfg1 === '["sensor.b"]' && r.afterAdd === 2 && r.cfg2 === '["sensor.b","sensor.c"]' && r.empty === 0 && r.cfg3 === 'true' && r.mode === 'view'; })
    && res['alarm:button'].button && res['alarm:view'].shown && !res['alarm:view'].button && !res['alarm:off'].shown && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
