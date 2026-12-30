// node test/phone-mode.js — the 3D plan as a picture on touch screens: drawn, updated, sharp when zoomed in, and falling back when the browser draws nothing.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync(__dirname + '/example.json', 'utf8'));
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 420, height: 900 }, hasTouch: true, isMobile: true });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('file://' + __dirname + '/harness.html');
  const r = await page.evaluate(async (cfg) => {
    const wait = (t) => new Promise((res) => setTimeout(res, t));
    const states = {};
    for (const q of JSON.stringify(cfg).match(/"[a-z_]+\.[a-z0-9_]+"/g)) states[q.slice(1, -1)] = { state: 'off', attributes: {} };
    const light = Object.keys(states).find((k) => k.startsWith('light.'));
    const make = (extra) => {
      const c = document.createElement('glow-floorplan-card');
      c.setConfig({ ...cfg, view: '3d', ...extra });
      c.style.cssText = 'display:block;width:380px';
      c.hass = { states };
      document.getElementById('row').appendChild(c);
      return c;
    };
    const canvas = (c) => c.shadowRoot.querySelector('canvas.plan');
    const print = (cv) => {
      const t = document.createElement('canvas');
      t.width = t.height = 80;
      const g = t.getContext('2d');
      g.drawImage(cv, 0, 0, 80, 80);
      return g.getImageData(0, 0, 80, 80).data;
    };
    const differ = (a, b2) => a.reduce((n, v, i) => n + (Math.abs(v - b2[i]) > 6), 0);
    const out = {};
    const c = make({});
    out.off = !!canvas(make({ phone_mode: false }));
    await wait(700);
    out.auto = !!canvas(c);
    const dark = print(canvas(c));
    out.drawn = dark.some((v) => v);

    // A light on: the picture changes. Something not on the plan: the plan is not even looked at.
    c.hass = { states: { ...states } }; // the first update after a drawing is always looked at
    let looks = 0;
    const real = c._makeRenderer;
    c._makeRenderer = function () { looks++; return real.call(this); };
    c.hass = { states: { ...states, 'sensor.elsewhere': { state: '1', attributes: {} } } };
    out.looksUnrelated = looks;
    c.hass = { states: { ...states, [light]: { state: 'on', attributes: { brightness: 255 } } } };
    await wait(500);
    out.looksLight = looks;
    out.lightChanges = differ(dark, print(canvas(c)));

    // Zoomed in the picture is redrawn sharper, also the second time.
    const wrap = () => c.shadowRoot.querySelector('.wrap');
    const pinch = async () => {
      const q = wrap().getBoundingClientRect();
      const w = wrap();
      const ev = (type, id, x) => w.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, pointerType: 'touch', clientX: q.x + x, clientY: q.y + 150 }));
      ev('pointerdown', 1, 160); ev('pointerdown', 2, 180);
      for (let i = 1; i <= 8; i++) { ev('pointermove', 1, 160 - i * 10); ev('pointermove', 2, 180 + i * 10); await wait(16); }
      ev('pointerup', 1, 80); ev('pointerup', 2, 260);
      await wait(800);
      return canvas(c).width;
    };
    const w0 = canvas(c).width;
    const w1 = await pinch();
    c._resetTurn();
    await wait(500);
    const w2 = await pinch();
    out.sharper = [w1 > w0 * 1.5, w2 > w0 * 1.5];

    // Safari sometimes draws nothing: a smaller picture first, the normal drawing as the last resort.
    const blank = c._blank;
    let n = 1;
    c._blank = function (cv) { return n-- > 0 || blank.call(this, cv); };
    c._blit();
    out.smaller = canvas(c).width < w2 && canvas(c).width > 0;
    c._blank = () => true;
    c._blit();
    await wait(300);
    out.fallback = !canvas(c) && !!c.shadowRoot.querySelector('.zoom > svg');
    return out;
  }, cfg);
  await page.screenshot({ path: __dirname + '/shot-phone-mode.png' });
  await b.close();
  console.log(JSON.stringify(r));
  const ok = r.auto && !r.off && r.drawn && r.looksUnrelated === 0 && r.looksLight > 0 && r.lightChanges > 20 && r.sharper.every(Boolean) && r.smaller && r.fallback && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
