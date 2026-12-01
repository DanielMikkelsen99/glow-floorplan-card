// Lamps and LED strips placed as furniture, plus the flickering TV.
// Renders 2D and 3D by day and night, checks tap targets and the editor's grouped, searchable list.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync(__dirname + '/example.json', 'utf8'));
// The plan's own lamp icons are left out, so only the lamps below light the rooms.
cfg.devices = cfg.devices.filter((d) => !d.entity.startsWith('light.'));
cfg.furniture = [
  { type: 'double_bed', x: 362, y: 125 },
  { type: 'nightstand', x: 318, y: 128, light: 'light.bed_left' },
  { type: 'nightstand', x: 514, y: 128 },
  { type: 'table_lamp', x: 522, y: 134, light: 'light.bed_right' },
  { type: 'ceiling_flush', x: 415, y: 230, light: 'light.bedroom_ceiling' },
  { type: 'dining_table', x: 360, y: 380 },
  { type: 'pendant_bar', x: 375, y: 413, w: 140, shade: 'woven', light: 'light.dining_table' },
  { type: 'spot_rail', x: 150, y: 300, w: 100, rotation: 90, light: 'light.dining_spots' },
  { type: 'sofa_corner', x: 395, y: 625, rotation: 180 },
  { type: 'coffee_table', x: 420, y: 700 },
  { type: 'floor_lamp', x: 300, y: 560, light: 'light.corner_1' },
  { type: 'pendant_globe', x: 455, y: 690, shade: 'paper', light: 'light.living_globe' },
  { type: 'pendant_dome', x: 300, y: 820, finish: 'black', light: 'light.living_dome' },
  { type: 'pendant_globe', x: 520, y: 600, shade: 'slats', light: 'light.living_slats' },
  { type: 'pendant_dome', x: 150, y: 140, shade: 'fabric', finish: 'natural', light: 'light.kids' },
  { type: 'pendant_cluster', x: 120, y: 450, w: 90, shade: 'woven', light: 'light.dining_spots' },
  { type: 'tv', x: 400, y: 890, rotation: 180, entity: 'media_player.tv' },
  { type: 'kitchen_counter', x: 270, y: 1085, light: 'light.kitchen_led' },
  { type: 'kitchen_island', x: 300, y: 990, light: 'light.island_led' },
  { type: 'spot', x: 480, y: 960, light: 'light.kitchen_spot' },
  { type: 'spot', x: 520, y: 960, light: 'light.kitchen_spot' },
];
const states = (night) => {
  const S = { 'sun.sun': { state: night ? 'below_horizon' : 'above_horizon', attributes: {} } };
  const add = (id, state, attributes = {}) => (S[id] = { entity_id: id, state, attributes: { friendly_name: id, ...attributes } });
  add('light.bed_left', 'on', { brightness: 160, color_temp_kelvin: 2700 });
  add('light.bed_right', 'on', { brightness: 120, color_temp_kelvin: 2400 });
  add('light.bedroom_ceiling', night ? 'off' : 'on', { brightness: 200, color_temp_kelvin: 3000 });
  add('light.dining_table', 'on', { brightness: 230, color_temp_kelvin: 2700 });
  add('light.dining_spots', 'on', { brightness: 255, color_temp_kelvin: 3500 });
  add('light.corner_1', 'on', { brightness: 180, rgb_color: [255, 120, 60] });
  add('light.living_globe', 'on', { brightness: 200, color_temp_kelvin: 2700 });
  add('light.living_dome', 'off');
  add('light.living_slats', 'on', { brightness: 200, color_temp_kelvin: 2600 });
  add('light.kids', night ? 'on' : 'off', { brightness: 150, color_temp_kelvin: 2700 });
  add('media_player.tv', 'playing');
  add('light.kitchen_led', 'on', { brightness: 255, rgb_color: [80, 140, 255] });
  add('light.island_led', 'on', { brightness: 255, rgb_color: [80, 140, 255] });
  add('light.kitchen_spot', 'on', { brightness: 255, color_temp_kelvin: 4000 });
  return S;
};
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1500, height: 1100 }, deviceScaleFactor: 1.5 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await page.goto('file://' + __dirname + '/harness.html');
  await page.evaluate(({ cfg, d, n }) => {
    try { localStorage.clear(); } catch (e) {}
    const row = document.getElementById('row'); row.style.flexWrap = 'wrap';
    window.__actions = [];
    const mk = (st, bg, view) => {
      const col = document.createElement('div'); col.className = 'col'; col.style.cssText = `width:470px;background:${bg};padding:6px`;
      const card = document.createElement('glow-floorplan-card'); card.setConfig({ ...cfg, view, view_toggle: true });
      card.hass = { states: st, callWS: async () => ({}) };
      card.addEventListener('hass-action', (e) => window.__actions.push(e.detail));
      card._view = view; card._render(true); col.appendChild(card); row.appendChild(col); return card;
    };
    mk(n, '#1c1f26', '2d'); mk(n, '#1c1f26', '3d'); mk(d, '#f2f4f8', '3d');
    mk(d, '#f2f4f8', '2d');
  }, { cfg, d: states(false), n: states(true) });
  await page.waitForTimeout(900);
  await page.screenshot({ path: __dirname + '/shot-lamps.png', fullPage: true });

  // Taps: a lamp in 2D and in 3D toggles its light; holding opens more-info.
  const cards = page.locator('glow-floorplan-card');
  const counts = [];
  for (const i of [0, 1]) counts.push(await cards.nth(i).locator('.room-hit[data-lamp]').count());
  console.log('LAMP HITS 2D/3D', JSON.stringify(counts));
  const globe = cfg.furniture.findIndex((f) => f.type === 'pendant_globe');
  for (const i of [0, 1]) {
    const el = cards.nth(i).locator(`.room-hit[data-lamp="${globe}"]`);
    const bx = await el.boundingBox();
    await page.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2);
    await page.waitForTimeout(400);
  }
  console.log('ACTIONS', JSON.stringify(await page.evaluate(() => window.__actions)));

  // Editor: grouped list with search.
  await page.evaluate((cfg) => {
    document.getElementById('row').innerHTML = '';
    const ed = document.createElement('glow-floorplan-card-editor'); ed.style.cssText = 'width:560px;display:block';
    ed.setConfig(cfg); ed.hass = { states: {} };
    ed.addEventListener('config-changed', (e) => { window.__last = e.detail.config; ed.setConfig(e.detail.config); });
    document.getElementById('row').appendChild(ed);
  }, cfg);
  const ed = page.locator('glow-floorplan-card-editor');
  await ed.locator('[data-mode="furniture"]').click();
  console.log('GROUPS', JSON.stringify(await ed.locator('.addfurn optgroup').evaluateAll((g) => g.map((x) => `${x.label}:${x.children.length}`))));
  await ed.locator('.furnsearch').fill('pendel');
  console.log('SEARCH pendel', JSON.stringify(await ed.locator('.addfurn option').evaluateAll((o) => o.map((x) => x.textContent))));
  await ed.locator('.furnsearch').press('Enter');
  await page.waitForTimeout(200);
  let last = await page.evaluate(() => window.__last);
  console.log('ADDED', JSON.stringify(last.furniture[last.furniture.length - 1]));
  await ed.locator('[data-f="light"]').fill('light.ny_pendel');
  await ed.locator('[data-f="light"]').dispatchEvent('change');
  await page.waitForTimeout(200);
  last = await page.evaluate(() => window.__last);
  console.log('WITH LIGHT', JSON.stringify(last.furniture[last.furniture.length - 1]));
  console.log('FIELDS', await ed.locator('[data-f="shade"]').count(), await ed.locator('[data-f="finish"]').count());
  await ed.locator('[data-f="shade"]').selectOption('woven');
  await page.waitForTimeout(200);
  last = await page.evaluate(() => window.__last);
  console.log('WITH SHADE', JSON.stringify(last.furniture[last.furniture.length - 1]));
  await ed.screenshot({ path: __dirname + '/shot-lamps-editor.png' });
  console.log('ERRORS', JSON.stringify(errs));
  await b.close();
})();
