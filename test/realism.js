// Showcase: a furnished apartment in 3D, day and night, larger.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const dir = __dirname;
const cfg = JSON.parse(fs.readFileSync(dir + '/example.json', 'utf8'));
cfg.furniture = [
  { type: 'double_bed', x: 362, y: 125 },
  { type: 'nightstand', x: 312, y: 128 },
  { type: 'nightstand', x: 520, y: 128 },
  { type: 'dresser', x: 300, y: 270, rotation: 0 },
  { type: 'crib', x: 160, y: 85 },
  { type: 'dining_table', x: 300, y: 360 },
  { type: 'bookshelf', x: 130, y: 330, rotation: 90 },
  { type: 'plant', x: 140, y: 470 },
  { type: 'rug', x: 340, y: 600, w: 190, h: 140 },
  { type: 'sofa_corner', x: 395, y: 625, rotation: 180 },
  { type: 'coffee_table', x: 400, y: 660 },
  { type: 'armchair', x: 280, y: 780, rotation: 90 },
  { type: 'plant', x: 250, y: 560 },
  { type: 'kitchen_counter', x: 270, y: 1085 },
  { type: 'kitchen_counter', x: 265, y: 950, w: 150, rotation: 180 },
  { type: 'toilet', x: 175, y: 1110, rotation: 90 },
  { type: 'sink', x: 125, y: 1110, rotation: 180 },
  { type: 'bathtub', x: 115, y: 960, w: 60, h: 120 },
  { type: 'sofa_3', x: 640, y: 520, rotation: 90 },
  { type: 'plant', x: 720, y: 690 },
];
const S = (night) => ({ 'sun.sun': { state: night ? 'below_horizon' : 'above_horizon', attributes: { azimuth: 200, elevation: 25 } },
  'light.kitchen': { state: 'on', attributes: { brightness: 230, color_temp_kelvin: 2700 } },
  'light.bedroom_ceiling': { state: 'on', attributes: { brightness: 180, color_temp_kelvin: 2400 } },
  'light.corner_1': { state: 'on', attributes: { brightness: 200, color_temp_kelvin: 2700 } },
  'light.dining_table_1': { state: 'on', attributes: { brightness: 255, color_temp_kelvin: 2700 } },
});
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1700, height: 900 }, deviceScaleFactor: 1.5 });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await page.goto('file://' + dir + '/harness.html');
  await page.evaluate(({ cfg, d, n, V }) => {
    const row = document.getElementById('row'); row.innerHTML = '';
    const mk = (st, bg, view) => { const col = document.createElement('div'); col.style.cssText = `width:820px;background:${bg};padding:6px`;
      const card = document.createElement('glow-floorplan-card'); card.setConfig({ ...cfg, view, north: 0 }); card.hass = { states: st };
      card._view = view; card._render(true); col.appendChild(card); row.appendChild(col); };
    mk(d, '#f2f4f8', V || '3d'); mk(n, '#1c1f26', V || '3d');
  }, { cfg, d: S(false), n: S(true), V: process.env.V });
  await page.waitForTimeout(900);
  await page.screenshot({ path: process.argv[2] || dir + '/shot-realism.png', fullPage: true });
  console.log('ERRORS', JSON.stringify(errs));
  await b.close();
})();
