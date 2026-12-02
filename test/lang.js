// node test/lang.js — English: kiosk, quick panel and editor are translated; room and device names are not.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync(__dirname + '/example.json', 'utf8'));
const src = fs.readFileSync(__dirname + '/readme-shot.js', 'utf8');
eval(src.slice(src.indexOf('cfg.furniture'), src.indexOf('(async () =>')).replace('const S =', 'globalThis.S ='));
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('file://' + __dirname + '/harness.html?kiosk');
  const r = await page.evaluate(async ({ cfg, st }) => {
    document.body.style.cssText = 'margin:0;--primary-text-color:#e8ecf4;--secondary-text-color:#9aa3b5;--primary-background-color:#12151c;--card-background-color:#1f232c';
    const states = { ...st, 'scene.godnat': { state: 'off', attributes: { friendly_name: 'Godnat' } }, 'weather.x': { state: 'rainy', attributes: { temperature: 6 } },
      'light.stue': { state: 'on', attributes: { friendly_name: 'Stue' } } };
    const mk = (extra, locale) => {
      const c = document.createElement('glow-floorplan-card');
      c.setConfig({ ...cfg, view: '3d', view_toggle: false, kiosk: true, kiosk_scenes: ['scene.godnat'], ...extra });
      c.hass = { states, locale: { language: locale }, callService: () => {} };
      document.getElementById('row').appendChild(c);
      return c;
    };
    const en = mk({}, 'en-GB');
    await new Promise((res) => setTimeout(res, 500));
    const out = { side: en.shadowRoot.querySelector('.kside').innerText.replace(/\s+/g, ' '), date: en.shadowRoot.querySelector('.kdate').innerText };
    en._openQuick({ kind: 'entity', entity: 'light.stue' }, { x: 300, y: 300 });
    out.qp = en.shadowRoot.querySelector('.qp').innerText.replace(/\s+/g, ' ');
    en._closeQuick();
    en.remove();
    const da = mk({ language: 'da' }, 'en');
    await new Promise((res) => setTimeout(res, 300));
    out.forcedDa = da.shadowRoot.querySelector('.kside').innerText.replace(/\s+/g, ' ');
    da.remove();
    const en2 = mk({}, 'en');
    return out;
  }, { cfg, st: S(true) });
  await page.waitForTimeout(400);
  await page.screenshot({ path: __dirname + '/shot-kiosk-en.png' });
  // editor in English
  const ed = await page.evaluate(async ({ cfg }) => {
    document.getElementById('row').innerHTML = '';
    document.body.style.cssText = 'margin:0;background:#fff';
    const e = document.createElement('glow-floorplan-card-editor');
    e.hass = { states: {}, locale: { language: 'en' } };
    e.setConfig({ ...cfg, kiosk: true });
    e.style.cssText = 'display:block;width:700px';
    document.getElementById('row').appendChild(e);
    await new Promise((res) => setTimeout(res, 300));
    e.shadowRoot.querySelectorAll('details').forEach((d) => (d.open = true));
    e._sel = { kind: 'room', i: 0 };
    e._renderPanel();
    return e.shadowRoot.querySelector('.ed').innerText.replace(/\s+/g, ' ').slice(0, 400);
  }, { cfg });
  await page.setViewportSize({ width: 760, height: 2400 });
  await page.screenshot({ path: __dirname + '/shot-editor-en.png', fullPage: true });
  await b.close();
  console.log(JSON.stringify({ ...r, ed }, null, 1));
  const ok = /Scenes/i.test(r.side) && /Right now/i.test(r.side) && /Godnat/.test(r.side) && /Rain/.test(r.date) && /Turn off/.test(r.qp) && /Details/.test(r.qp) && /Stue/.test(r.qp)
    && /Scener/i.test(r.forcedDa) && /Devices/.test(ed) && /Rooms/.test(ed) && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
