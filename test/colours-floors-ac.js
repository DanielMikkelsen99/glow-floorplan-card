// node test/colours-floors-ac.js — furniture colours in the editor, the extra floors, the ceiling grille and the wall controller.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1000, height: 900 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('file://' + __dirname + '/harness.html');
  const r = await page.evaluate(async () => {
    const wait = (t) => new Promise((res) => setTimeout(res, t));
    const row = document.getElementById('row');
    const base = { size: [600, 500], devices: [], rooms: [{ name: 'Living', points: [[50, 50], [550, 50], [550, 450], [50, 450]] }] };
    const hass = { language: 'en', states: { 'climate.ac': { state: 'cool', attributes: { temperature: 21, current_temperature: 25, hvac_action: 'cooling', hvac_modes: ['off', 'cool'] } } } };
    const show = (cfg) => {
      const c = document.createElement('glow-floorplan-card');
      c.setConfig({ ...base, ...cfg });
      c.style.cssText = 'display:block;width:420px';
      c.hass = hass;
      c.addEventListener('hass-action', (e) => (window.__act = e.detail.config.entity));
      row.replaceChildren(c);
      return c;
    };
    const out = {};

    // Editor: colours are saved, and removed again when cleared; a car never gets a hex colour.
    let last;
    const ed = document.createElement('glow-floorplan-card-editor');
    ed.addEventListener('config-changed', (e) => { last = JSON.parse(JSON.stringify(e.detail.config)); });
    ed.setConfig({ ...base, furniture: [{ type: 'desk', x: 200, y: 200 }] });
    ed.hass = hass;
    row.appendChild(ed);
    await wait(200);
    ed._mode = 'furniture';
    ed._sel = { kind: 'furniture', i: 0 };
    const pick = (key, value) => ed._furnField(key, { value });
    pick('color', '#aa3322');
    pick('color2', '#223344');
    out.saved = [last.furniture[0].color, last.furniture[0].color2];
    pick('color', '');
    pick('color2', '');
    out.cleared = !('color' in last.furniture[0]) && !('color2' in last.furniture[0]);
    pick('color', '#aa3322');
    pick('type', 'car_suv');
    out.carKeepsNoHex = !('color' in last.furniture[0]);

    // Colours and floors reach the drawing, in 2D and 3D.
    const svg = (c) => c.shadowRoot.querySelector('.zoom').innerHTML;
    out.colour = ['2d', '3d'].map((view) => svg(show({ view, theme: 'day', furniture: [{ type: 'sofa_3', x: 200, y: 200, color: '#aa3322' }] })).includes('#aa3322'));
    out.floors = ['greyoak', 'marble', 'slate', 'stone_light', 'terrazzo', 'carpet_dark'].filter((k) => {
      const html = svg(show({ view: '3d', rooms: [{ ...base.rooms[0], floor: k }] }));
      return /<pattern id="[^"]*KIND"/.test(html.replace(new RegExp(`-${k}"`, 'g'), '-KIND"')) && html.includes(`-${k})`);
    }).length;

    // The controller opens the air conditioner, blows no air and does not count as a second heat source.
    const ac = [{ type: 'ac_grille', x: 200, y: 120, entity: 'climate.ac' }, { type: 'ac_panel', x: 300, y: 62, entity: 'climate.ac' }];
    out.air = [show({ view: '2d', furniture: [ac[1]] }), show({ view: '2d', furniture: ac })].map((c) => c.shadowRoot.querySelectorAll('.heatpulse').length);
    const c = show({ view: '3d', furniture: ac });
    await wait(300);
    out.screen = [...c.shadowRoot.querySelectorAll('.zoom text')].some((t) => t.textContent === '21°');
    out.hits = [...c.shadowRoot.querySelectorAll('.room-hit[data-lamp]')].map((h) => { const q = h.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
    return out;
  });
  r.taps = [];
  for (const [x, y] of r.hits) {
    await page.evaluate(() => (window.__act = null));
    await page.mouse.click(x, y);
    await page.waitForTimeout(450);
    r.taps.push(await page.evaluate(() => window.__act));
  }
  delete r.hits;
  await page.screenshot({ path: __dirname + '/shot-colours.png' });
  await b.close();
  console.log(JSON.stringify(r));
  const ok = r.saved.join() === '#aa3322,#223344' && r.cleared && r.carKeepsNoHex && r.colour.every(Boolean) && r.floors === 6 && r.air.join() === '0,1' && r.screen && r.taps.join() === 'climate.ac,climate.ac' && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
