// Quick panel (hold), room vacuum cleaning from the plan, and cameras with a field of view.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const cfg = {
  type: 'custom:glow-floorplan-card', size: [800, 500],
  rooms: [
    { name: 'Stue', points: [[50, 50], [450, 50], [450, 450], [50, 450]] },
    { name: 'Køkken', points: [[450, 50], [750, 50], [750, 450], [450, 450]] },
  ],
  devices: [
    { entity: 'light.loft', x: 200, y: 200 },
    { entity: 'switch.kaffe', x: 600, y: 150 },
    { entity: 'cover.rullegardin', x: 300, y: 400 },
    { entity: 'climate.stue', x: 120, y: 380 },
    { entity: 'camera.have', x: 760, y: 300, direction: 90, fov_angle: 70, fov_range: 200 },
    { entity: 'vacuum.robot', x: 400, y: 300 },
  ],
};
const states = {
  'sun.sun': { state: 'above_horizon', attributes: {} },
  'light.loft': { entity_id: 'light.loft', state: 'on', attributes: { friendly_name: 'Loftlampe', brightness: 128, supported_color_modes: ['color_temp', 'hs'], color_temp_kelvin: 3000, min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 } },
  'switch.kaffe': { entity_id: 'switch.kaffe', state: 'off', attributes: { friendly_name: 'Kaffemaskine' } },
  'cover.rullegardin': { entity_id: 'cover.rullegardin', state: 'open', attributes: { friendly_name: 'Rullegardin', current_position: 70 } },
  'climate.stue': { entity_id: 'climate.stue', state: 'heat', attributes: { friendly_name: 'Radiator', temperature: 21, current_temperature: 20.4 } },
  'camera.have': { entity_id: 'camera.have', state: 'streaming', attributes: { friendly_name: 'Have', access_token: 'abc' } },
  'vacuum.robot': { entity_id: 'vacuum.robot', state: 'docked', attributes: { friendly_name: 'Robot' } },
  'sensor.robot_pos': { entity_id: 'sensor.robot_pos', state: 'Stue', attributes: { vacuum_entity: 'vacuum.robot', x: 0, y: 0, rooms: [
    { id: 8, name: 'Stue', center: [2000, -2000], bbox: [0, -4000, 4000, 0] },
    { id: 19, name: 'Køkken', center: [5500, -2000], bbox: [4000, -4000, 7000, 0] }] } },
};
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1000, height: 800 }, deviceScaleFactor: 1.5 });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('file://' + __dirname + '/harness.html');
  await page.evaluate(({ cfg, states }) => {
    window.__calls = []; window.__events = [];
    const c = document.createElement('glow-floorplan-card'); c.setConfig({ ...cfg, perspective_2d: false });
    c.hass = { states, services: { glow_vacuum_map: { clean_rooms: {} } }, callService: (d, s2, data) => window.__calls.push([d, s2, data]) };
    c.addEventListener('hass-more-info', (e) => window.__events.push(['more-info', e.detail.entityId]));
    c.addEventListener('hass-action', (e) => window.__events.push(['action', e.detail.action, e.detail.config.entity]));
    c.style.cssText = 'width:700px;display:block'; document.getElementById('row').appendChild(c); window.__card = c;
  }, { cfg, states });
  await page.waitForTimeout(500);
  const card = page.locator('glow-floorplan-card');
  const hold = async (loc) => {
    const bx = await loc.boundingBox();
    await page.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up(); await page.waitForTimeout(150);
  };
  const out = {};
  // Hold the lamp: light panel.
  await hold(card.locator('.dev').nth(0));
  out.light = await card.evaluate((c) => { const q = c.shadowRoot.querySelector('.qp'); return q && [q.querySelectorAll('input[type=range]').length, q.querySelectorAll('.qsw button').length]; });
  await page.screenshot({ path: __dirname + '/shot-quick-light.png' });
  await card.evaluate((c) => { const r = c.shadowRoot.querySelector('.qp [data-q="ct"]'); r.value = 4000; r.dispatchEvent(new Event('change')); c.shadowRoot.querySelector('.qp [data-q="rgb"]').click(); });
  // Hold a room: room panel with vacuum buttons.
  await card.evaluate((c) => c._closeQuick());
  const bx = await card.boundingBox();
  await page.mouse.move(bx.x + 120, bx.y + 120); await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up(); await page.waitForTimeout(150);
  out.room = await card.evaluate((c) => { const q = c.shadowRoot.querySelector('.qp'); return q && q.innerText.replace(/\s+/g, ' ').slice(0, 200); });
  await page.screenshot({ path: __dirname + '/shot-quick-room.png' }); console.log(JSON.stringify(out));
  await card.evaluate((c) => c.shadowRoot.querySelector('.qp [data-q="clean1"][data-v="mop"]').click());
  // Pick several rooms.
  await page.mouse.move(bx.x + 120, bx.y + 120); await page.mouse.down(); await page.waitForTimeout(650); await page.mouse.up(); await page.waitForTimeout(150);
  await card.evaluate((c) => c.shadowRoot.querySelector('.qp [data-q="multi"]').click());
  await page.waitForTimeout(150);
  await page.mouse.click(bx.x + 560, bx.y + 200); await page.waitForTimeout(200);
  out.sel = await card.evaluate((c) => [c.shadowRoot.querySelectorAll('.room-hit.vacsel').length, c.shadowRoot.querySelector('.qp').innerText.split('\n')[0]]);
  await page.screenshot({ path: __dirname + '/shot-quick-multi.png' });
  await card.evaluate((c) => c.shadowRoot.querySelector('.qp [data-q="clean"][data-v="both"]').click());
  // Camera: tap shows the live picture.
  await card.locator('.dev').nth(4).click(); await page.waitForTimeout(300);
  out.cam = await card.evaluate((c) => { const i = c.shadowRoot.querySelector('.qp.cam img'); return i && i.getAttribute('src'); });
  await page.screenshot({ path: __dirname + '/shot-quick-cam.png' });
  // Outside tap closes.
  await page.mouse.click(5, 5); await page.waitForTimeout(100);
  out.closed = await card.evaluate((c) => !c.shadowRoot.querySelector('.qp'));
  // Climate and cover panels.
  await hold(card.locator('.dev').nth(3));
  await card.evaluate((c) => c.shadowRoot.querySelector('.qp [data-q="temp"][data-v="0.5"]').click());
  await card.evaluate((c) => c._closeQuick());
  await hold(card.locator('.dev').nth(2));
  out.cover = await card.evaluate((c) => c.shadowRoot.querySelectorAll('.qp [data-q="pos"], .qp [data-q="svc"]').length);
  console.log(JSON.stringify(out));
  console.log('CALLS', JSON.stringify(await page.evaluate(() => window.__calls)));
  console.log('ERRORS', JSON.stringify(errs));
  await b.close();
})();
