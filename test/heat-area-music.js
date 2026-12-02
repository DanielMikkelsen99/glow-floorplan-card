// node test/heat-area-music.js — radiators and floor heating, rooms linked to areas, dragging music between speakers.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync(__dirname + '/example.json', 'utf8'));
cfg.furniture = [
  { type: 'radiator', x: 420, y: 528, entity: 'climate.stue' },            // Living, against its top wall
  { type: 'radiator', x: 300, y: 113, entity: 'climate.sove' },            // Bedroom, off
  { type: 'sofa_3', x: 330, y: 640 },
];
cfg.rooms.find((r) => r.name === 'WC').heating = 'climate.gulvvarme_bad';
cfg.devices = [...cfg.devices, { entity: 'media_player.stue', x: 520, y: 700 }, { entity: 'media_player.kokken', x: 400, y: 1000 }];
const G = 524288;
const states = {
  'sun.sun': { state: 'below_horizon', attributes: {} },
  'climate.stue': { entity_id: 'climate.stue', state: 'heat', attributes: { friendly_name: 'Radiator stue', temperature: 21.5, current_temperature: 20.3, hvac_action: 'heating', min_temp: 5, max_temp: 30 } },
  'climate.sove': { entity_id: 'climate.sove', state: 'heat', attributes: { friendly_name: 'Radiator soveværelse', temperature: 18, current_temperature: 18.4, hvac_action: 'idle' } },
  'climate.gulvvarme_bad': { entity_id: 'climate.gulvvarme_bad', state: 'heat', attributes: { friendly_name: 'Gulvvarme bad', temperature: 24, current_temperature: 22, hvac_action: 'heating' } },
  'media_player.stue': { entity_id: 'media_player.stue', state: 'playing', attributes: { friendly_name: 'Stue', supported_features: G | 1 } },
  'media_player.kokken': { entity_id: 'media_player.kokken', state: 'idle', attributes: { friendly_name: 'Køkken', supported_features: G } },
  'light.kitchen': { entity_id: 'light.kitchen', state: 'on', attributes: { brightness: 200 } },
  // area entities not on the plan
  'light.stue_loft': { entity_id: 'light.stue_loft', state: 'off', attributes: { friendly_name: 'Stue loft' } },
  'switch.stue_stik': { entity_id: 'switch.stue_stik', state: 'off', attributes: { friendly_name: 'Stik ved sofa' } },
  'binary_sensor.stue_pir': { entity_id: 'binary_sensor.stue_pir', state: 'off', attributes: { friendly_name: 'Bevægelse stue', device_class: 'motion' } },
  'sensor.stue_batteri': { entity_id: 'sensor.stue_batteri', state: '80', attributes: { device_class: 'battery' } },
  'light.skjult': { entity_id: 'light.skjult', state: 'off', attributes: {} },
};
const hassExtra = {
  areas: { stue: { area_id: 'stue', name: 'Living', aliases: [] }, kokken: { area_id: 'kokken', name: 'Køkken', aliases: [] } },
  devices: { dev1: { id: 'dev1', area_id: 'stue' } },
  entities: {
    'light.stue_loft': { entity_id: 'light.stue_loft', area_id: 'stue' },
    'switch.stue_stik': { entity_id: 'switch.stue_stik', device_id: 'dev1' },
    'binary_sensor.stue_pir': { entity_id: 'binary_sensor.stue_pir', device_id: 'dev1' },
    'sensor.stue_batteri': { entity_id: 'sensor.stue_batteri', device_id: 'dev1' },
    'light.skjult': { entity_id: 'light.skjult', area_id: 'stue', hidden: true },
    'climate.stue': { entity_id: 'climate.stue', area_id: 'stue' },
  },
};

(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1200, height: 1000 }, deviceScaleFactor: 1.5 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('file://' + __dirname + '/harness.html');
  const r = await page.evaluate(async ({ cfg, states, hassExtra }) => {
    const calls = [];
    const hass = { states, ...hassExtra, callService: async (d, s, data) => calls.push([d, s, data]), callWS: async () => ({}) };
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const row = document.getElementById('row');
    const mk = (view) => {
      const c = document.createElement('glow-floorplan-card');
      c.setConfig({ ...cfg, view, view_toggle: false });
      c.style.cssText = 'display:block;width:560px';
      c.hass = hass;
      row.appendChild(c);
      return c;
    };
    const c2 = mk('2d');
    const c3 = mk('3d');
    await wait(500);
    const out = {};
    const sr = c2.shadowRoot;
    out.heat2d = sr.querySelectorAll('.heatpulse').length;
    out.floorheat = sr.querySelectorAll('.heatfloor').length;
    out.heat3d = c3.shadowRoot.querySelectorAll('.heatpulse').length;
    out.radHits = sr.querySelectorAll('.room-hit[data-lamp]').length;
    out.notes = sr.querySelectorAll('.mnote').length;
    // hold room Living → thermostat rows
    const ri = c2._fv.rooms.findIndex((x) => x.name === 'Living');
    c2._openQuick({ kind: 'room', room: ri }, { x: 300, y: 300 });
    const qp = () => sr.querySelector('.qp');
    out.roomThermo = [...qp().querySelectorAll('.qtemp b')].map((x) => x.textContent);
    // radiator panel: + + quickly → one call with 22.5
    c2._openQuick({ kind: 'entity', entity: 'climate.stue' }, { x: 300, y: 300 });
    const plus = () => qp().querySelector('[data-q="temp"][data-v="0.5"]').click();
    plus(); plus();
    out.pendingShown = qp().querySelector('.qtemp b').textContent;
    await wait(900);
    out.tempCalls = calls.filter((x) => x[1] === 'set_temperature');
    c2._closeQuick();
    // music drag: from Stue to Køkken
    const note = sr.querySelector('.mnote');
    const nr = note.getBoundingClientRect();
    const devs = [...sr.querySelectorAll('.dev')];
    const kok = devs.find((el) => c2._fv.devices[Number(el.dataset.dev)].entity === 'media_player.kokken');
    const kr = kok.getBoundingClientRect();
    note.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true, clientX: nr.left + 5, clientY: nr.top + 5 }));
    out.targets = sr.querySelectorAll('.dev.mtarget').length;
    window.dispatchEvent(new PointerEvent('pointermove', { clientX: kr.left + kr.width / 2 + 10, clientY: kr.top + kr.height / 2 }));
    out.hover = !!sr.querySelector('.dev.mhover');
    window.dispatchEvent(new PointerEvent('pointerup', { clientX: kr.left + kr.width / 2 + 10, clientY: kr.top + kr.height / 2 }));
    await wait(1700);
    out.music = calls.filter((x) => x[0] === 'media_player');
    // editor: area suggestions for Living
    const ed = document.createElement('glow-floorplan-card-editor');
    ed.hass = hass;
    ed.setConfig({ ...cfg });
    row.appendChild(ed);
    await wait(300);
    out.areaTotal = ed._areaTotal();
    let emitted = null;
    ed.addEventListener('config-changed', (e) => (emitted = e.detail.config));
    ed._sel = { kind: 'room', i: ed._config.rooms.findIndex((x) => x.name === 'Living') };
    ed._renderPanel();
    const esr = ed.shadowRoot;
    out.sugList = [...esr.querySelectorAll('[data-area="one"]')].map((x) => x.textContent);
    esr.querySelector('[data-area="all"]').click();
    const living = emitted.rooms.find((x) => x.name === 'Living');
    out.added = emitted.devices.filter((d) => ['light.stue_loft', 'switch.stue_stik'].includes(d.entity)).map((d) => [d.entity, d.x, d.y]);
    out.motion = living.motion;
    out.areaTotalAfter = ed._areaTotal();
    return out;
  }, { cfg, states, hassExtra });
  await page.screenshot({ path: __dirname + '/shot-heat.png', clip: { x: 0, y: 0, width: 1200, height: 900 } });
  await b.close();
  console.log(JSON.stringify(r, null, 1));
  const ok = r.heat2d === 1 && r.floorheat === 1 && r.heat3d === 1 && r.radHits >= 2 && r.notes === 1
    && r.roomThermo.length === 1 && r.roomThermo[0].startsWith('21,5°') && r.pendingShown.startsWith('22,5°')
    && r.tempCalls.length === 1 && r.tempCalls[0][2].temperature === 22.5
    && r.targets === 1 && r.hover && r.music.length === 2 && r.music[0][1] === 'join' && r.music[1][1] === 'unjoin'
    && r.areaTotal === 3 && r.sugList.join() === '+,+,Bevægelse' && r.added.length === 2 && r.motion.includes('binary_sensor.stue_pir') && r.areaTotalAfter === 0 && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
