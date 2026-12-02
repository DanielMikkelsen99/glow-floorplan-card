// node test/car.js — battery/range/charging on the car, and its hold menu (climate, defrost, cabin) with auto-found entities.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync(__dirname + '/example.json', 'utf8'));
cfg.furniture = [{ type: 'car_suv', x: 640, y: 1060, color: 'blue', entity: 'device_tracker.id4' }];
const st = (id, state, attributes = {}) => ({ entity_id: id, state, attributes });
const states = {
  'sun.sun': st('sun.sun', 'above_horizon'),
  'device_tracker.id4': st('device_tracker.id4', 'home', { friendly_name: 'ID.4' }),
  'sensor.id4_battery_level': st('sensor.id4_battery_level', '78', { device_class: 'battery', unit_of_measurement: '%' }),
  'sensor.id4_electric_range': st('sensor.id4_electric_range', '312', { device_class: 'distance', unit_of_measurement: 'km', friendly_name: 'ID.4 Electric range' }),
  'binary_sensor.id4_charging': st('binary_sensor.id4_charging', 'on', { device_class: 'battery_charging' }),
  'climate.id4_climatisation': st('climate.id4_climatisation', 'off', { temperature: 21, current_temperature: 6.5, hvac_modes: ['off', 'heat_cool'] }),
  'switch.id4_window_heater': st('switch.id4_window_heater', 'off', { friendly_name: 'ID.4 Window heater' }),
  'lock.id4_door_lock': st('lock.id4_door_lock', 'locked', { friendly_name: 'ID.4 Lås' }),
};
const entities = Object.fromEntries(Object.keys(states).filter((k) => k !== 'sun.sun').map((k) => [k, { entity_id: k, device_id: 'car1' }]));
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 900, height: 1000 }, deviceScaleFactor: 1.5 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('file://' + __dirname + '/harness.html');
  const r = await page.evaluate(async ({ cfg, states, entities }) => {
    const calls = [];
    const hass = { states, entities, devices: { car1: { id: 'car1' } }, callService: (d, s, data) => calls.push([d, s, data]) };
    const c = document.createElement('glow-floorplan-card');
    c.setConfig({ ...cfg, view: '2d', view_toggle: false, perspective_2d: false, controls_note: 1 });
    c.style.cssText = 'display:block;width:520px';
    c.hass = hass;
    document.getElementById('row').appendChild(c);
    await new Promise((res) => setTimeout(res, 400));
    const sr = c.shadowRoot;
    const out = { chip: sr.querySelector('.carchip') && sr.querySelector('.carchip').textContent };
    c._openQuick({ kind: 'car', furn: 0 }, { x: 300, y: 600 });
    const qp = sr.querySelector('.qp');
    out.panel = qp.innerText.replace(/\s+/g, ' ');
    qp.querySelector('[data-q="carclim"]').click();
    qp.querySelector('[data-q="defrost"]').click();
    out.calls = calls;
    return out;
  }, { cfg, states, entities });
  await page.screenshot({ path: __dirname + '/shot-car.png' });
  await b.close();
  console.log(JSON.stringify(r, null, 1));
  const ok = r.chip === '⚡ 78 % · 312 km' && /78 %/.test(r.panel) && /312 km/.test(r.panel) && /Lader/.test(r.panel) && /Kabine 6,5°/.test(r.panel)
    && /Start klima/.test(r.panel) && /Afis ruder/.test(r.panel) && r.calls[0][1] === 'turn_on' && r.calls[1][1] === 'toggle' && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
