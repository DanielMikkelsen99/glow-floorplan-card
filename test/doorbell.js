// node test/doorbell.js — a doorbell ring makes the bell and its door pulse; the kiosk shows the camera, closing on a tap or after 30 s.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1300, height: 700 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + __dirname + '/harness.html');
  const r = await p.evaluate(async () => {
    const mk = (agoMs) => ({
      'camera.bell': { state: 'recording', attributes: { friendly_name: 'Dørklokke', access_token: 'x' } },
      'event.bell_doorbell_message': { state: new Date(Date.now() - agoMs).toISOString(), attributes: { event_type: 'triggered' } },
      'event.bell_motion': { state: new Date(Date.now() - 1000).toISOString(), attributes: {} },
    });
    const entities = {
      'camera.bell': { entity_id: 'camera.bell', device_id: 'b' },
      'event.bell_doorbell_message': { entity_id: 'event.bell_doorbell_message', device_id: 'b' },
      'event.bell_motion': { entity_id: 'event.bell_motion', device_id: 'b' },
    };
    const cfg = { size: [500, 300], rooms: [{ name: 'Gang', points: [[100, 20], [480, 20], [480, 280], [100, 280]] }],
      devices: [{ entity: 'camera.bell', icon: 'mdi:doorbell-video', x: 80, y: 150 }],
      doors: [{ type: 'door', line: [100, 120, 100, 180] }] };
    const out = {};
    const plan = document.createElement('glow-floorplan-card');
    plan.setConfig({ ...cfg, view: '2d', perspective_2d: false });
    plan.style.cssText = 'display:inline-block;width:400px';
    plan.hass = { states: mk(5000), entities, callWS: async () => ({}) };
    document.getElementById('row').appendChild(plan);
    const k = document.createElement('glow-floorplan-card');
    k.setConfig({ ...cfg, kiosk: 'always' });
    k.hass = { states: mk(5000), entities, callWS: async () => ({}) };
    document.getElementById('row').appendChild(k);
    await new Promise((res) => setTimeout(res, 400));
    out.pulses = plan.shadowRoot.querySelectorAll('.pulse').length;
    out.bell = !!k.shadowRoot.querySelector('.kbell');
    out.cam = !!k.shadowRoot.querySelector('.kbell .kbcam img, .kbell .kbcam ha-camera-stream');
    k.shadowRoot.querySelector('.kbell').click();
    await new Promise((res) => setTimeout(res, 200));
    out.afterTap = !!k.shadowRoot.querySelector('.kbell');
    // The picture closes by itself after 30 s.
    const k2 = document.createElement('glow-floorplan-card');
    k2.setConfig({ ...cfg, kiosk: 'always' });
    k2.hass = { states: mk(29300), entities, callWS: async () => ({}) };
    document.getElementById('row').appendChild(k2);
    await new Promise((res) => setTimeout(res, 300));
    out.k2Before = !!k2.shadowRoot.querySelector('.kbell');
    await new Promise((res) => setTimeout(res, 1200));
    out.k2After = !!k2.shadowRoot.querySelector('.kbell');
    // A ring 40 s ago is over.
    plan.hass = { states: mk(40000), entities, callWS: async () => ({}) };
    await new Promise((res) => setTimeout(res, 300));
    out.oldPulses = plan.shadowRoot.querySelectorAll('.pulse').length;
    return out;
  });
  await b.close();
  console.log(JSON.stringify(r));
  const ok = r.k2Before && !r.k2After && r.pulses === 2 && r.bell && r.cam && !r.afterTap && r.oldPulses === 0 && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
