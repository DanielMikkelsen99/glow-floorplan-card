// node test/timeline.js — the 24-hour timeline: replay, event list, heat map, robot routes, and timeline: false.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync(__dirname + '/example.json', 'utf8'));
cfg.devices = cfg.devices.map((d) => (d.entity === 'vacuum.robot' ? { ...d, track: 'sensor.robot_pos', calibration: { points: [[0, 0, 0, 0], [100, 0, 100, 0], [0, 100, 0, 100]] } } : d));
cfg.doors = [{ type: 'door', line: [110, 860, 110, 810], sensor: 'binary_sensor.front_door' }];

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 900, height: 1500 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto('file://' + __dirname + '/harness.html');
  const res = await p.evaluate(async (cfg) => {
    const H = 3600;
    const now = Date.now() / 1000;
    const st = (id, state, attributes = {}) => ({ entity_id: id, state, attributes: { friendly_name: id.split('.')[1], ...attributes } });
    const S = {
      'sun.sun': st('sun.sun', 'above_horizon'),
      'light.living_room': st('light.living_room', 'off'),
      'light.kitchen': st('light.kitchen', 'on', { brightness: 255 }),
      'vacuum.robot': st('vacuum.robot', 'docked'),
      'sensor.robot_pos': st('sensor.robot_pos', 'Living', { x: 215, y: 660, moving: false, vacuum_entity: 'vacuum.robot', charger: [215, 660] }),
      'binary_sensor.front_door': st('binary_sensor.front_door', 'off', { device_class: 'door', friendly_name: 'Hoveddør' }),
      'binary_sensor.living_room_motion': st('binary_sensor.living_room_motion', 'off', { device_class: 'motion' }),
      'binary_sensor.kitchen_motion': st('binary_sensor.kitchen_motion', 'off', { device_class: 'motion' }),
      'binary_sensor.hallway_motion': st('binary_sensor.hallway_motion', 'off', { device_class: 'motion' }),
    };
    const row = (s, t, a) => ({ s, lu: now - t * H, ...(a ? { a } : {}) });
    const pulses = (n, from, to) => { const r = [row('off', 24)]; for (let i = 0; i < n; i++) { const t = from - ((from - to) * i) / n; r.push(row('on', t), row('off', t - 0.02)); } return r; };
    const HIST = {
      'sun.sun': [row('above_horizon', 24, {})],
      'light.living_room': [row('off', 24, {}), row('on', 20, { brightness: 255, rgb_color: [255, 120, 40] }), row('off', 16, {})],
      'light.kitchen': [row('on', 24, { brightness: 255 }), row('unavailable', 12, {}), row('on', 2, { brightness: 255 })],
      'vacuum.robot': [row('docked', 24, {}), row('cleaning', 10, {}), row('returning', 9.6, {}), row('docked', 9.5, {})],
      'binary_sensor.front_door': [row('off', 24, { device_class: 'door' }), row('on', 18, { device_class: 'door' }), row('off', 17.99, { device_class: 'door' })],
      'binary_sensor.living_room_motion': pulses(30, 22, 1),
      'binary_sensor.kitchen_motion': pulses(10, 22, 1),
      'binary_sensor.hallway_motion': pulses(3, 22, 1),
      'sensor.robot_pos': [row('Living', 24, { moving: false }), ...Array.from({ length: 12 }, (_, i) => row('Living', 10 - i * 0.03, { x: 250 + i * 25, y: 640 + (i % 2) * 120, moving: true, vacuum_entity: 'vacuum.robot' })), row('Living', 9.5, { moving: false })],
    };
    const asked = [];
    const callWS = async (m) => {
      if (m.type !== 'history/history_during_period') return {};
      asked.push(m);
      const out = {};
      m.entity_ids.forEach((id) => HIST[id] && (out[id] = HIST[id]));
      return out;
    };
    const mk = (extra) => {
      const card = document.createElement('glow-floorplan-card');
      card.setConfig({ ...cfg, ...extra });
      card.hass = { states: S, callWS, formatEntityState: (s, v) => ({ on: 'Tændt', off: 'Slukket', cleaning: 'Gør rent', docked: 'I dock' })[v] || v };
      const col = document.createElement('div'); col.className = 'col';
      col.appendChild(card); document.getElementById('row').appendChild(col);
      return card;
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const out = {};
    const card = mk({ view: '2d', view_toggle: true });
    await wait(150);
    const R = card.shadowRoot;
    out.button = !!R.querySelector('.tlbtn');
    R.querySelector('.tlbtn').click();
    await wait(200);
    out.asked = asked.map((a) => [a.entity_ids.length, a.significant_changes_only]);
    out.panel = !!R.querySelector('ha-card.tlcard');
    out.events = [...R.querySelectorAll('.tlev')].map((e) => e.textContent.replace(/\s+/g, ' ').trim());
    out.ticks = R.querySelectorAll('.tlticks i').length;
    out.modes = [...R.querySelectorAll('.tlmodes button')].map((x) => x.dataset.m);
    // Replay: 18 hours ago the living room light was on and the front door open.
    card._tlSeek(Date.now() - 18 * H * 1000);
    await wait(50);
    const vs = card._viewHass().states;
    out.past = { living: vs['light.living_room'].state, kitchen: vs['light.kitchen'].state, door: vs['binary_sensor.front_door'].state, label: R.querySelector('.tlnow').textContent };
    out.pastSig = card._makeRenderer().r.signature().includes('light.living_room:on');
    out.curEvent = (R.querySelector('.tlev.cur') || {}).textContent;
    // Robot mid-run.
    card._tlSeek(Date.now() - 9.85 * H * 1000);
    await wait(50);
    const rp = card._viewHass().states['sensor.robot_pos'].attributes;
    out.robot = { moving: rp.moving, x: Math.round(rp.x), tail: rp.path_tail.length, vac: card._viewHass().states['vacuum.robot'].state };
    out.robotDrawn = !!R.querySelector("polyline.trail");
    // Heat map.
    R.querySelector('.tlmodes [data-m="heat"]').click();
    await wait(50);
    out.heat = { polys: R.querySelectorAll('.tlov polygon').length, chips: [...R.querySelectorAll('.tlchip')].map((c) => c.textContent) };
    // Robot routes.
    R.querySelector('.tlmodes [data-m="route"]').click();
    await wait(50);
    out.route = { lines: R.querySelectorAll('.tlov polyline').length, chips: R.querySelectorAll('.tlchip.route').length };
    // The slider survives redraws: the same element before and after a seek.
    const range = R.querySelector('.tlrange');
    card._tlSeek(Date.now() - 3 * H * 1000);
    await wait(50);
    out.sameSlider = R.querySelector('.tlrange') === range;
    // Play to the end goes live again.
    card._tlSeek(Date.now() - 0.5 * H * 1000);
    card._tlPlay();
    await wait(700);
    out.afterPlay = { t: card._tl.t, label: R.querySelector('.tlnow').textContent };
    // Live updates while looking at the past are kept out.
    card._tlSeek(Date.now() - 18 * H * 1000);
    card.hass = { ...card._hass, states: { ...S, 'light.living_room': st('light.living_room', 'off') } };
    out.stillPast = card._viewHass().states['light.living_room'].state;
    // 3D with the route overlay.
    card._toggleView();
    await wait(80);
    out.in3d = { lines: R.querySelectorAll('.tlov polyline').length, plan: !!R.querySelector('svg.plan') };
    // Close.
    R.querySelector('.tlx').click();
    await wait(50);
    out.closed = { panel: !!R.querySelector('ha-card.tlcard'), live: card._viewHass() === card._hass, ov: !!R.querySelector('.tlov') };
    card._toggleView();
    // Off.
    const off = mk({ timeline: false });
    await wait(80);
    out.off = !off.shadowRoot.querySelector('.tlbtn');
    // Open again for the screenshot, on the heat map.
    R.querySelector('.tlbtn').click();
    await wait(150);
    card._tlSeek(Date.now() - 18 * H * 1000);
    R.querySelector('.tlmodes [data-m="heat"]').click();
    off.parentNode.remove();
    return out;
  }, cfg);
  await p.waitForTimeout(300);
  await p.screenshot({ path: __dirname + '/shot-timeline.png', fullPage: true });
  console.log(JSON.stringify(res, null, 1), errs);
  const ok =
    res.button && res.panel && res.asked.length === 2 && res.events.length >= 6 && res.ticks === res.events.length &&
    res.past.living === 'on' && res.past.kitchen === 'on' && res.past.door === "on" && res.pastSig &&
    res.robot.moving && res.robot.vac === 'cleaning' && res.robotDrawn &&
    res.heat.polys === 5 && res.heat.chips.includes('30×') &&
    res.route.lines === 1 && res.route.chips === 1 && res.sameSlider &&
    res.afterPlay.t === null && res.stillPast === 'on' && res.in3d.lines === 1 &&
    !res.closed.panel && res.closed.live && !res.closed.ov && res.off && !errs.length;
  await b.close();
  console.log(ok ? 'timeline ok' : 'FAILED');
  process.exit(ok ? 0 : 1);
})();
