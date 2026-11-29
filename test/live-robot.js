// Live robot position from Glow Vacuum Map: the vacuum icon follows the robot.
// node test/live-robot.js /path/to/glow_track.json /path/to/glow_lovelace.json
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const L = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const cfg = L.views[0].sections[0].cards[0];
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 900, height: 1000 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + __dirname + '/harness.html');
  const res = await p.evaluate(async ({ T, cfg }) => {
    const vac = 'vacuum.xiaomi_de_1152154335_d102gl';
    const S = {
      'sun.sun': { entity_id: 'sun.sun', state: 'above_horizon', attributes: {} },
      [vac]: { entity_id: vac, state: 'cleaning', attributes: {} },
      'sensor.x20_kort_position': { entity_id: 'sensor.x20_kort_position', state: 'Living room', attributes: {
        x: T.pts[0][0], y: T.pts[0][1], angle: 0, moving: true, vacuum_entity: vac, rooms: T.rooms, map_version: T.version,
        path_tail: [T.pts[0], [(T.pts[0][0] + T.pts[1][0]) / 2, T.pts[0][1] + 900], T.pts[1]] } },
    };
    const out = {};
    for (const view of ['2d', '3d']) {
      const card = document.createElement('glow-floorplan-card');
      card.setConfig({ ...cfg, view, view_toggle: false, default_floor: 'Stueetage' });
      card.hass = { states: S, callWS: async () => ({}) };
      document.getElementById('row').appendChild(card);
      await new Promise((r) => setTimeout(r, 200));
      const r = card._makeRenderer().r;
      const d = r.c.devices.find((x) => x.entity === vac);
      const t1 = r.tracked(d);
      // move
      S['sensor.x20_kort_position'] = { ...S['sensor.x20_kort_position'], attributes: { ...S['sensor.x20_kort_position'].attributes, x: T.pts[1][0], y: T.pts[1][1] } };
      card.hass = { states: { ...S }, callWS: async () => ({}) };
      await new Promise((r) => setTimeout(r, 200));
      const t2 = card._makeRenderer().r.tracked(d);
      out[view] = { t1: [t1.x, t1.y], t2: [t2.x, t2.y], trail: card.shadowRoot.querySelectorAll('polyline.trail').length,
        left: card.shadowRoot.querySelector(`.dev[data-dev="${r.c.devices.indexOf(d)}"]`).style.left };
    }
    // untracked when the sensor is missing / editor mode
    const ed = new window.__glowFloorplan.Renderer({ ...cfg.floors[0], size: [850, 1250] }, { states: S }, { edit: true });
    out.editStatic = ed.tracked(cfg.floors[0].devices.find((x) => x.entity === vac)) === null;
    return out;
  }, { T, cfg });
  await p.screenshot({ path: __dirname + '/shot-live-robot.png', fullPage: true });
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const e1 = dist(res['2d'].t1, T.expected[0]), e2 = dist(res['2d'].t2, T.expected[1]);
  console.log(JSON.stringify({ res, e1, e2, errs }));
  const ok = e1 < 20 && e2 < 20 && res['2d'].trail === 1 && res['3d'].trail === 1 && res.editStatic && !errs.length;
  await b.close();
  console.log(ok ? 'live robot ok' : 'FAILED');
  process.exit(ok ? 0 : 1);
})();
