// Outdoor wall lamps, garage door, cars and window blinds.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const cfg = {
  type: 'custom:glow-floorplan-card', size: [900, 700], north: 0,
  rooms: [
    { name: 'Stue', points: [[100, 100], [500, 100], [500, 400], [100, 400]], floor: 'wood' },
    { name: 'Garage', points: [[500, 100], [760, 100], [760, 400], [500, 400]], floor: 'tiles' },
  ],
  doors: [
    { type: 'garage', line: [540, 400, 720, 400], entity: 'cover.garage' },
    { type: 'window', line: [180, 400, 280, 400], swing: 0, blind: 'roller', cover: 'cover.roller' },
    { type: 'window', line: [330, 400, 430, 400], swing: 0, blind: 'venetian', cover: 'cover.venetian' },
    { type: 'window', line: [100, 180, 100, 300], swing: 0 },
    { type: 'door', line: [460, 100, 410, 100] },
  ],
  furniture: [
    { type: 'sofa_3', x: 160, y: 140 },
    { type: 'wall_lantern', x: 452, y: 412, light: 'light.ude1' },
    { type: 'wall_updown', x: 113, y: 412, light: 'light.ude2' },
    { type: 'wall_updown', x: 732, y: 412, light: 'light.ude3' },
    { type: 'car_suv', x: 560, y: 470, rotation: 90, color: 'blue', entity: 'device_tracker.bil', charging: 'binary_sensor.lader' },
    { type: 'car_sedan', x: 120, y: 520, color: 'red' },
    { type: 'car_wagon', x: 300, y: 540, color: 'silver', entity: 'device_tracker.bil2' },
    { type: 'car_sedan', x: 520, y: 160, color: 'black', entity: 'device_tracker.bil3' },
  ],
};
const states = (night) => ({
  'sun.sun': { state: night ? 'below_horizon' : 'above_horizon', attributes: { azimuth: 180, elevation: 30 } },
  'light.ude1': { entity_id: 'light.ude1', state: 'on', attributes: { brightness: 220, color_temp_kelvin: 2700 } },
  'light.ude2': { entity_id: 'light.ude2', state: 'on', attributes: { brightness: 220, color_temp_kelvin: 3000 } },
  'light.ude3': { entity_id: 'light.ude3', state: night ? 'on' : 'off', attributes: { brightness: 200, color_temp_kelvin: 3000 } },
  'cover.garage': { entity_id: 'cover.garage', state: 'open', attributes: { current_position: 60 } },
  'cover.roller': { entity_id: 'cover.roller', state: 'open', attributes: { current_position: 50 } },
  'cover.venetian': { entity_id: 'cover.venetian', state: 'closed', attributes: { current_position: 0, current_tilt_position: 40 } },
  'device_tracker.bil': { entity_id: 'device_tracker.bil', state: 'home', attributes: {} },
  'binary_sensor.lader': { entity_id: 'binary_sensor.lader', state: 'on', attributes: {} },
  'device_tracker.bil2': { entity_id: 'device_tracker.bil2', state: 'not_home', attributes: {} },
  'device_tracker.bil3': { entity_id: 'device_tracker.bil3', state: 'home', attributes: {} },
});
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1100 }, deviceScaleFactor: 1.5 });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto('file://' + __dirname + '/harness.html');
  await page.evaluate(({ cfg, d, n }) => {
    const row = document.getElementById('row'); row.style.flexWrap = 'wrap';
    window.__actions = [];
    for (const [st, view, extra] of [[d, '2d', {}], [n, '2d', {}], [d, '3d', {}], [n, '3d', {}], [d, '2d', { perspective_2d: false }]]) {
      const col = document.createElement('div'); col.style.cssText = 'width:480px;background:#1c1f26;padding:4px';
      const card = document.createElement('glow-floorplan-card'); card.setConfig({ ...cfg, ...extra, view, view_toggle: true });
      card.hass = { states: st, callWS: async () => ({}) }; card._view = view; card._render(true);
      card.addEventListener('hass-action', (e) => window.__actions.push(e.detail));
      col.appendChild(card); row.appendChild(col);
    }
  }, { cfg, d: states(false), n: states(true) });
  await page.waitForTimeout(900);
  await page.screenshot({ path: __dirname + '/shot-outdoor.png', fullPage: true });
  const cards = page.locator('glow-floorplan-card');
  const hits = await cards.nth(0).evaluate((c) => [c.shadowRoot.querySelectorAll('.room-hit[data-door]').length, c.shadowRoot.querySelectorAll('.room-hit[data-lamp]').length]);
  console.log('HITS doors/lamps+cars', JSON.stringify(hits));
  const g = cards.nth(0).locator('.room-hit[data-door]').first();
  const bx = await g.boundingBox(); await page.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2); await page.waitForTimeout(400);
  console.log('ACTIONS', JSON.stringify(await page.evaluate(() => window.__actions)));
  console.log('ERRORS', JSON.stringify(errs));
  await b.close();
})();
