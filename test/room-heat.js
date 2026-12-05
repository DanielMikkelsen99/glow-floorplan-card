// node test/room-heat.js — the room's heat source field only shows with a radiator/floor heating in the room; the hold card regulates it.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1300, height: 1200 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + __dirname + '/harness.html');
  const states = {
    'climate.gulvvarme_bad': { state: 'heat', attributes: { friendly_name: 'Gulvvarme bad', temperature: 24, current_temperature: 23.1, hvac_action: 'heating', min_temp: 5, max_temp: 35 } },
    'climate.radiator_stue': { state: 'heat', attributes: { friendly_name: 'Radiator stue', temperature: 21, current_temperature: 20.5, min_temp: 5, max_temp: 30 } },
  };
  const cfg = {
    size: [700, 500],
    rooms: [
      { name: 'Stue', points: [[20, 20], [400, 20], [400, 480], [20, 480]] },
      { name: 'Bad', points: [[400, 20], [680, 20], [680, 480], [400, 480]] },
    ],
    devices: [{ entity: 'climate.gulvvarme_bad', x: 600, y: 300 }],
    furniture: [],
  };
  const res = {};
  for (const ri of [0, 1]) {
    res['field' + ri] = await p.evaluate(async ({ cfg, states, ri }) => {
      document.getElementById('row').innerHTML = '';
      const ed = document.createElement('glow-floorplan-card-editor');
      ed.style.cssText = 'width:900px;display:block';
      ed.setConfig(cfg);
      ed.hass = { states };
      document.getElementById('row').appendChild(ed);
      ed._mode = 'rooms'; ed._sel = { kind: 'room', i: ri }; ed._render();
      const sel = ed.shadowRoot.querySelector('select[data-r="heating"]');
      return sel ? [...sel.options].map((o) => o.value) : null;
    }, { cfg, states, ri });
  }
  // Hold on the bathroom: − set point + for the floor heating placed there.
  await p.evaluate(({ cfg, states }) => {
    document.getElementById('row').innerHTML = '';
    const c = document.createElement('glow-floorplan-card');
    c.setConfig({ ...cfg, view: '2d', perspective_2d: false });
    c.style.cssText = 'display:inline-block;width:600px';
    c.hass = { states, callWS: async () => ({}), callService: () => {} };
    document.getElementById('row').appendChild(c);
  }, { cfg, states });
  await p.waitForTimeout(500);
  const hit = p.locator('glow-floorplan-card .room-hit[data-room="1"]');
  const bx = await hit.boundingBox();
  await p.mouse.move(bx.x + bx.width / 2, bx.y + 30);
  await p.mouse.down();
  await p.waitForTimeout(700);
  await p.mouse.up();
  await p.waitForTimeout(300);
  res.hold = await p.evaluate(() => {
    const r = document.querySelector('glow-floorplan-card').shadowRoot;
    return { thermo: r.querySelectorAll('.qtemp').length, chips: r.querySelectorAll('.qchip').length };
  });
  await b.close();
  console.log(JSON.stringify(res));
  const ok = res.field0 === null && JSON.stringify(res.field1) === '["","climate.gulvvarme_bad"]' && res.hold.thermo === 1 && res.hold.chips === 0 && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
