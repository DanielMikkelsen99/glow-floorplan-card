// node test/temp-colors.js — readings in colour: tinted rooms, small two-value text, readings in the room's hold card.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1450, height: 1000 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + __dirname + '/harness.html');
  const states = {
    'sensor.t_stue': { state: '22.4', attributes: { unit_of_measurement: '°C', device_class: 'temperature', friendly_name: 'Stue temperatur' } },
    'sensor.t_sov': { state: '18.6', attributes: { unit_of_measurement: '°C', device_class: 'temperature' } },
    'sensor.t_bad': { state: '25.9', attributes: { unit_of_measurement: '°C', device_class: 'temperature' } },
    'sensor.h_bad': { state: '61', attributes: { unit_of_measurement: '%', device_class: 'humidity', friendly_name: 'Bad fugt' } },
  };
  const cfg = {
    size: [700, 500], readings: 'color', theme: 'night',
    rooms: [
      { name: 'Stue', points: [[20, 20], [400, 20], [400, 480], [20, 480]] },
      { name: 'Soveværelse', points: [[400, 20], [680, 20], [680, 280], [400, 280]] },
      { name: 'Bad', points: [[400, 280], [680, 280], [680, 480], [400, 480]] },
    ],
    devices: [
      { type: 'label', entity: 'sensor.t_stue', x: 340, y: 450 },
      { type: 'label', entity: 'sensor.t_sov', x: 640, y: 255 },
      { type: 'label', entity: 'sensor.t_bad', entity2: 'sensor.h_bad', x: 620, y: 455 },
    ],
  };
  await p.evaluate(({ cfg, states }) => {
    for (const [view, extra] of [['2d', { perspective_2d: false }], ['2d', {}], ['3d', {}]]) {
      const c = document.createElement('glow-floorplan-card');
      c.setConfig({ ...cfg, view, ...extra });
      c.style.cssText = 'display:inline-block;width:460px;vertical-align:top';
      c.hass = { states, callWS: async () => ({}), formatEntityState: (s) => `${String(s.state).replace('.', ',')} ${s.attributes.unit_of_measurement || ''}`.trim() };
      document.getElementById('row').appendChild(c);
    }
  }, { cfg, states });
  await p.waitForTimeout(900);
  const r = await p.evaluate(() => {
    const c = document.querySelectorAll('glow-floorplan-card')[0].shadowRoot;
    return { tints: c.querySelectorAll('.tempfloor').length, texts: [...c.querySelectorAll('.dev.chip.mini')].map((e) => e.textContent) };
  });
  // Hold on the bathroom in the first card.
  const hit = p.locator('glow-floorplan-card').first().locator('.room-hit[data-room="2"]');
  const bx = await hit.boundingBox();
  await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 3);
  await p.mouse.down();
  await p.waitForTimeout(700);
  await p.mouse.up();
  await p.waitForTimeout(300);
  r.hold = await p.evaluate(() => [...document.querySelector('glow-floorplan-card').shadowRoot.querySelectorAll('.qread > span')].map((e) => e.textContent));
  await p.screenshot({ path: __dirname + '/shot-temp-colors.png' });
  await b.close();
  console.log(JSON.stringify(r));
  const ok = r.tints === 3 && r.texts.join('|') === '22,4°|18,6°|25,9° · 61%' && r.hold.join('|') === '25,9 °C|61 %' && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
