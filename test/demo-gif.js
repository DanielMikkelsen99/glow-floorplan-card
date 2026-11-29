// Renders the README demo GIF (images/demo.gif): the 3D view turning at night, then by day.
// Needs ffmpeg. Usage: node test/demo-gif.js [out.gif]
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync(__dirname + '/example.json', 'utf8'));
cfg.furniture = [
  { type: 'double_bed', x: 362, y: 125 }, { type: 'nightstand', x: 312, y: 128 }, { type: 'nightstand', x: 520, y: 128 },
  { type: 'dresser', x: 300, y: 270 }, { type: 'crib', x: 160, y: 85 },
  { type: 'dining_table', x: 360, y: 360 }, { type: 'bookshelf', x: 130, y: 330, rotation: 90 }, { type: 'plant', x: 140, y: 470 },
  { type: 'rug', x: 390, y: 640, w: 185, h: 130 },
  { type: 'sofa_corner', x: 395, y: 625, rotation: 180 }, { type: 'coffee_table', x: 420, y: 700 },
  { type: 'armchair', x: 280, y: 780, rotation: 90 }, { type: 'plant', x: 545, y: 845 },
  { type: 'kitchen_counter', x: 270, y: 1085 }, { type: 'kitchen_counter', x: 265, y: 950, w: 150, rotation: 180 },
  { type: 'toilet', x: 175, y: 1110, rotation: 90 }, { type: 'sink', x: 125, y: 1110, rotation: 180 },
  { type: 'bathtub', x: 115, y: 960, w: 60, h: 120 },
  { type: 'sofa_3', x: 640, y: 520, rotation: 90 }, { type: 'plant', x: 720, y: 690 },
  { type: 'stairs_down', x: 290, y: 560, w: 80, h: 220 },
  { type: 'tv', x: 430, y: 845, rotation: 180, entity: 'sensor.tv_power' },
];
cfg.doors = [{ type: 'door', line: [100, 760, 100, 840], sensor: 'binary_sensor.front_door' },
  { type: 'window', line: [597, 600, 597, 690] }, { type: 'window', line: [380, 110, 480, 110], leaves: 2 }];
const S = (night) => ({ 'sun.sun': { state: night ? 'below_horizon' : 'above_horizon', attributes: {} },
  'binary_sensor.front_door': { state: 'on', attributes: {} }, 'sensor.tv_power': { state: '96', attributes: { unit_of_measurement: 'W' } }, 'vacuum.robot': { state: 'cleaning', attributes: {} },
  'light.kitchen': { state: 'on', attributes: { brightness: 230, color_temp_kelvin: 2700 } },
  'light.bedroom_ceiling': { state: 'on', attributes: { brightness: 180, rgb_color: [140, 90, 255] } },
  'light.corner_1': { state: 'on', attributes: { brightness: 200, color_temp_kelvin: 2600 } },
  'light.dining_table_1': { state: 'on', attributes: { brightness: 255, color_temp_kelvin: 2700 } },
  'light.front_door': { state: night ? 'on' : 'off', attributes: { brightness: 255 } },
  'binary_sensor.living_room_motion': { state: 'off', attributes: {} } });

const { execFileSync } = require('child_process');
const os = require('os');
const path = require('path');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gfp-gif-'));
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 700, height: 900 }, deviceScaleFactor: 1 });
  await page.goto('file://' + __dirname + '/harness.html');
  const setup = async (st, night) => page.evaluate(({ cfg, st, night }) => {
    try { localStorage.clear(); } catch (e) {}
    for (const el of document.querySelectorAll('glow-floorplan-card')) el.remove();
    const ICON = '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.6 1 2.5h6c0-.9.2-1.7 1-2.5A6 6 0 0 0 12 3z"/>';
    const Orig = customElements.get('ha-icon');
    Orig.prototype.render = function () { this.innerHTML = `<span style="display:inline-flex;width:26px;height:26px;border-radius:50%;background:currentColor;align-items:center;justify-content:center"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICON}</svg></span>`; };
    const row = document.getElementById('row');
    row.innerHTML = '';
    const col = document.createElement('div'); col.style.cssText = 'width:640px';
    const card = document.createElement('glow-floorplan-card'); window.card = card;
    card.setConfig({ ...cfg, view: '3d', view_toggle: false });
    if (night) card.style.setProperty('--ha-card-background', '#1f232c');
    card.hass = { states: st }; col.appendChild(card); row.appendChild(col);
  }, { cfg, st, night });
  let n = 0;
  const shoot = async (angle) => {
    await page.evaluate((a) => { card._angle = a; card._sig = ''; card._render(true); const t = card.shadowRoot.querySelector('.toolbar'); if (t) t.remove(); }, angle);
    await page.waitForTimeout(60);
    await page.locator('glow-floorplan-card ha-card').screenshot({ path: path.join(dir, `f${String(n++).padStart(3, '0')}.png`) });
  };
  const night = S(true);
  const day = S(false);
  day['sun.sun'] = { state: 'above_horizon', attributes: { azimuth: 210, elevation: 22 } };
  await setup(night, true);
  await page.waitForTimeout(800);
  for (let a = 30; a < 390; a += 6) await shoot(a % 360);
  await setup(day, false);
  await page.waitForTimeout(800);
  for (let a = 30; a < 120; a += 6) await shoot(a);
  for (let a = 120; a > 30; a -= 6) await shoot(a);
  await b.close();
  const out = process.argv[2] || path.join(__dirname, '..', 'images', 'demo.gif');
  const pal = path.join(dir, 'pal.png');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '15', '-i', path.join(dir, 'f%03d.png'), '-vf', 'scale=500:-1:flags=lanczos,palettegen=stats_mode=diff', pal]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '15', '-i', path.join(dir, 'f%03d.png'), '-i', pal, '-lavfi', 'scale=500:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', out]);
  console.log('frames', n, 'gif', out, fs.statSync(out).size);
})();
