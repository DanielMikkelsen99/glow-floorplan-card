// node test/appliance.js — appliances that report remaining time get a filling circle and the minutes left; plugs show as before.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 900, height: 600 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + __dirname + '/harness.html');
  const r = await p.evaluate(async () => {
    const fin = new Date(Date.now() + 95 * 60000).toISOString();
    const states = (rem) => ({
      'sensor.washer_state': { state: 'running', attributes: {} },
      'sensor.washer_remaining': { state: String(rem), attributes: { device_class: 'duration', unit_of_measurement: 'min' } },
      'sensor.dw_finish': { state: fin, attributes: { device_class: 'timestamp' } },
      'binary_sensor.dw': { state: 'on', attributes: {} },
      'input_boolean.plug': { state: 'on', attributes: {} },
      'sensor.plug_power': { state: '1800', attributes: { unit_of_measurement: 'W', device_class: 'power' } },
    });
    const entities = {
      'sensor.washer_state': { entity_id: 'sensor.washer_state', device_id: 'w' },
      'sensor.washer_remaining': { entity_id: 'sensor.washer_remaining', device_id: 'w', original_name: 'Remaining time' },
      'binary_sensor.dw': { entity_id: 'binary_sensor.dw', device_id: 'd' },
      'sensor.dw_finish': { entity_id: 'sensor.dw_finish', device_id: 'd', original_name: 'Program finish time' },
      'sensor.plug_power': { entity_id: 'sensor.plug_power', device_id: 'p' },
      'time.plug_timer': { entity_id: 'time.plug_timer', device_id: 'p' },
    };
    const c = document.createElement('glow-floorplan-card');
    c.setConfig({ size: [600, 300], view: '2d', perspective_2d: false, rooms: [{ name: 'A', points: [[0, 0], [600, 0], [600, 300], [0, 300]] }], devices: [
      { entity: 'sensor.washer_state', icon: 'mdi:washing-machine', x: 100, y: 150, ring_states: ['running'] },
      { entity: 'binary_sensor.dw', icon: 'mdi:dishwasher', x: 300, y: 150 },
      { entity: 'input_boolean.plug', icon: 'mdi:tumble-dryer', x: 500, y: 150, ring_states: ['on'], tap_action: { action: 'more-info', entity: 'sensor.plug_power' } },
    ] });
    c.style.cssText = 'display:block;width:800px';
    c.hass = { states: states(60), entities, callWS: async () => ({}) };
    document.getElementById('row').appendChild(c);
    await new Promise((res) => setTimeout(res, 300));
    c.hass = { states: states(30), entities, callWS: async () => ({}) };
    await new Promise((res) => setTimeout(res, 300));
    const devs = [...c.shadowRoot.querySelectorAll('.dev')];
    return devs.map((d) => ({ prog: d.querySelector('.prog') ? d.querySelector('.prog').style.getPropertyValue('--p') : null, time: d.querySelector('.ptime') ? d.querySelector('.ptime').textContent : null }));
  });
  await p.screenshot({ path: __dirname + '/shot-appliance.png' });
  await b.close();
  console.log(JSON.stringify(r));
  const ok = r[0].prog === '180deg' && r[0].time === '30 min' && r[1].time === '1:35' && r[2].prog === null && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
