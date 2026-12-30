// node test/furniture-options.js — every option and colour the editor offers for a piece or a floor changes the drawing, and clearing it gives the old drawing back.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 1000, height: 900 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('file://' + __dirname + '/harness.html');
  const r = await page.evaluate(async () => {
    const wait = (t) => new Promise((res) => setTimeout(res, t));
    const rooms = [{ name: 'Living', points: [[50, 50], [750, 50], [750, 550], [50, 550]] }];
    const ed = document.createElement('glow-floorplan-card-editor');
    let last;
    ed.addEventListener('config-changed', (e) => { last = JSON.parse(JSON.stringify(e.detail.config)); });
    ed.setConfig({ size: [800, 600], devices: [], rooms, furniture: [{ type: 'desk', x: 300, y: 250 }] });
    ed.hass = { states: {}, language: 'en' };
    document.getElementById('row').appendChild(ed);
    await wait(200);
    const card = document.createElement('glow-floorplan-card');
    card.setConfig({ size: [800, 600], devices: [], rooms });
    card.hass = { states: {}, language: 'en' };
    // The drawing in 2D and 3D, without the random ids.
    const draw = () => ['2d', '3d'].map((view) => {
      card.setConfig({ ...last, view, theme: 'day' });
      const { r: rr } = card._makeRenderer();
      return rr.svg().split(rr.uid).join('');
    }).join('');
    const out = { fields: 0, dead: [], stuck: [], types: 0 };
    const keys = ['height', 'books', 'hob', 'sink', 'screens', 'printer', 'media_wall', 'hutch', 'color', 'color2'];
    const root = ed.shadowRoot;
    ed._sel = { kind: 'furn', i: 0 };
    ed._renderPanel();
    const types = [...root.querySelector('[data-f="type"]').options].map((o) => o.value);
    for (const type of types) {
      if (/^car_/.test(type)) continue;
      ed._furnField('type', { value: type });
      out.types++;
      const plain = draw();
      for (const key of keys) {
        const inp = root.querySelector(`[data-f="${key}"]`);
        if (!inp || (key === 'color' && inp.tagName === 'SELECT')) continue;
        const values = inp.tagName === 'SELECT' ? [...inp.options].map((o) => o.value).filter(Boolean) : inp.type === 'color' ? ['#aa3322'] : inp.type === 'checkbox' ? [true] : ['33'];
        for (const v of values) {
          out.fields++;
          ed._furnField(key, { value: v, checked: v === true });
          if (draw() === plain) out.dead.push(`${type}.${key}=${v}`);
        }
        ed._furnField(key, { value: '', checked: false });
        if (draw() !== plain) out.stuck.push(`${type}.${key}`);
      }
    }
    // Floors: each kind, plain and in a colour of its own.
    ed._furnField('type', { value: 'desk' });
    ed._sel = { kind: 'room', i: 0 };
    ed._renderPanel();
    const kinds = [...root.querySelector('[data-r="floor"]').options].map((o) => o.value).filter(Boolean);
    out.floors = kinds.length;
    for (const k of kinds) {
      ed._roomField('floor', { value: k });
      const plain = draw();
      ed._roomField('floor_color', { value: '#5a6b4a' });
      if (draw() === plain) out.dead.push(`floor ${k}`);
      if (last.rooms[0].floor_color !== '#5a6b4a') out.dead.push(`floor ${k} not saved`);
      root.querySelector('[data-clear-floor]').click();
      if (draw() !== plain) out.stuck.push(`floor ${k}`);
    }
    // An air conditioner stays above the desk it hangs over.
    card.setConfig({ size: [800, 600], devices: [], rooms, view: '3d', furniture: [{ type: 'desk_simple', x: 300, y: 64 }, { type: 'air_conditioner', x: 310, y: 64 }] });
    const ac = card._makeRenderer().r.c.furniture[1];
    out.acStays = Math.abs(ac.x - 310) < 1 && Math.abs(ac.y - 64) < 1;
    return out;
  });
  await b.close();
  console.log(JSON.stringify(r));
  const ok = r.types > 40 && r.fields > 100 && r.floors > 10 && !r.dead.length && !r.stuck.length && r.acStays && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
