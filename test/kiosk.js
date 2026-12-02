// node test/kiosk.js — kiosk view (only with ?kiosk), side panel, alerts, guest mode with PIN.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync(__dirname + '/example.json', 'utf8'));
const src = fs.readFileSync(__dirname + '/readme-shot.js', 'utf8');
eval(src.slice(src.indexOf('cfg.furniture'), src.indexOf('(async () =>')).replace('const S =', 'globalThis.S ='));
const out = (n) => __dirname + '/' + n;

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  const run = async (query, extra, fn) => {
    await page.goto('file://' + __dirname + '/harness.html' + query);
    return page.evaluate(async ({ cfg, st, extra, fn }) => {
      document.body.style.padding = '0';
      const calls = [];
      const states = { ...st,
        'scene.godnat': { state: 'off', attributes: { friendly_name: 'Godnat', icon: 'mdi:weather-night' } },
        'scene.film': { state: 'off', attributes: { friendly_name: 'Film', icon: 'mdi:movie-open' } },
        'weather.hjem': { state: 'cloudy', attributes: { temperature: 3.4 } },
        'alarm_control_panel.hus': { state: 'disarmed', attributes: { friendly_name: 'Alarm' } },
        'input_boolean.gaester': { state: extra.guestOn ? 'on' : 'off', attributes: {} },
        'binary_sensor.vandlaek': { state: extra.leak ? 'on' : 'off', attributes: { friendly_name: 'Vandlæk i badeværelset' } },
        'lock.hoveddor': { state: 'locked', attributes: { friendly_name: 'Hoveddør' } },
      };
      const card = document.createElement('glow-floorplan-card');
      card.setConfig({ ...cfg, view: '3d', view_toggle: false, ...extra.cfg,
        devices: [...(cfg.devices || []), { entity: 'lock.hoveddor', x: 110, y: 800 }] });
      document.getElementById('row').appendChild(card);
      card.hass = { states, callService: (d, s, data) => calls.push([d, s, data]), callWS: async () => ({}) };
      await new Promise((r) => setTimeout(r, 700));
      const sr = card.shadowRoot;
      const res = { kiosk: !!sr.querySelector('.kiosk'), calls };
      if (res.kiosk) {
        res.clock = sr.querySelector('.kclock').textContent;
        res.date = sr.querySelector('.kdate').textContent;
        res.scenes = [...sr.querySelectorAll('.kscene')].map((x) => x.textContent.trim());
        res.status = [...sr.querySelectorAll('.kchip span')].map((x) => x.textContent);
        res.alert = sr.querySelector('.kalert') ? sr.querySelector('.kalert b').textContent : null;
        res.badge = !!sr.querySelector('.kbadge');
        res.lock = !!sr.querySelector('.klock');
        res.alarmBtn = !!sr.querySelector('.kalarm button');
      }
      if (fn === 'guest') {
        // a lock is blocked for guests, a light is not
        const devs = [...sr.querySelectorAll('.dev')];
        const lockEl = devs[devs.length - 1];
        lockEl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true, clientX: 1, clientY: 1 }));
        lockEl.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, composed: true, clientX: 1, clientY: 1 }));
        await new Promise((r) => setTimeout(r, 400));
        res.toast = sr.querySelector('.gtoast') ? sr.querySelector('.gtoast').textContent : null;
        res.sceneDisabled = [...sr.querySelectorAll('.kscene')].map((x) => x.disabled);
        // PIN: wrong, then right
        sr.querySelector('.klock').click();
        const key = (n) => sr.querySelector(`.kpin [data-n="${n}"]`).click();
        ['1', '1', '1', '1', 'ok'].forEach(key);
        res.wrong = sr.querySelector('.kpin .err').textContent;
        ['4', '7', '1', '1', 'ok'].forEach(key);
        res.pinClosed = !sr.querySelector('.kpin');
        res.calls = calls;
      }
      if (fn === 'alert') {
        sr.querySelector('.kalert').click();
        res.alertAfter = !!sr.querySelector('.kalert');
      }
      return res;
    }, { cfg, st: S(true), extra, fn });
  };
  const base = { kiosk: true, kiosk_scenes: ['scene.godnat', 'scene.film'], guest_entity: 'input_boolean.gaester',
    guest_pin_hash: await page.evaluate(() => 0) || null };
  // hash of 4711 from the card itself
  await page.goto('file://' + __dirname + '/harness.html');
  base.guest_pin_hash = await page.evaluate(() => {
    const ed = document.createElement('glow-floorplan-card-editor');
    ed.setConfig({ size: [600, 400], rooms: [], devices: [] });
    const inp = document.createElement('input'); inp.value = '4711';
    ed._globalField('guest_pin', inp);
    return ed._config.guest_pin_hash;
  });
  const r0 = await run('', { cfg: base });
  const r1 = await run('?kiosk', { cfg: base });
  await page.screenshot({ path: out('shot-kiosk.png') });
  const r2 = await run('?kiosk', { cfg: base, guestOn: true }, 'guest');
  await page.screenshot({ path: out('shot-kiosk-guest.png') });
  const r3 = await run('?kiosk', { cfg: { ...base, kiosk_alerts: ['binary_sensor.vandlaek'] }, leak: true }, 'alert');
  const r4 = await run('', { cfg: { ...base, kiosk: 'always' } });
  await page.setViewportSize({ width: 800, height: 1280 });
  await run('?kiosk', { cfg: base });
  await page.screenshot({ path: out('shot-kiosk-portrait.png') });
  await b.close();
  console.log(JSON.stringify({ r0, r1, r2, r3, r4: r4.kiosk, hash: base.guest_pin_hash.slice(0, 12) }, null, 1));
  const ok = !r0.kiosk && r1.kiosk && r1.scenes.length === 2 && r1.lock && !r1.badge && r1.alarmBtn && /\d\d.\d\d/.test(r1.clock)
    && r2.badge && !r2.alarmBtn && r2.toast && r2.toast.includes('Låst') && r2.wrong === 'Forkert kode' && r2.pinClosed
    && r2.calls.some((c) => c[1] === 'turn_off' && c[2].entity_id === 'input_boolean.gaester')
    && r3.alert && !r3.alertAfter && r4 && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
