// node test/turn-direction.js — in 3D the house turns the way the fingers go: a twist, and a drag that the front of the house follows.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync(__dirname + '/example.json', 'utf8'));
(async () => {
  const b = await chromium.launch();
  const page = await b.newPage({ viewport: { width: 420, height: 900 }, hasTouch: true });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto('file://' + __dirname + '/harness.html');
  await page.evaluate((cfg) => {
    const c = document.createElement('glow-floorplan-card');
    c.setConfig({ ...cfg, view: '3d' });
    c.style.cssText = 'display:block;width:380px';
    c.hass = { states: {} };
    document.getElementById('row').appendChild(c);
    window.c = c;
  }, cfg);
  await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const [cx, cy] = await page.evaluate(() => { const q = c.shadowRoot.querySelector('.wrap').getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]; });
  // Which way the house points on the screen, clockwise in degrees, from the drawing itself.
  const heading = () => page.evaluate(() => { const v = c._makeRenderer().r.view3d(); const [ax, ay] = v.proj(0, 0); const [bx, by] = v.proj(100, 0); return (Math.atan2((by - ay) / v.s, bx - ax) * 180) / Math.PI; });
  const gesture = async (at) => {
    await page.evaluate(() => c._resetTurn());
    await page.waitForTimeout(300);
    const before = await heading();
    await touch('touchStart', at(0));
    for (let i = 1; i <= 10; i++) { await touch('touchMove', at(i / 10)); await page.waitForTimeout(16); }
    await touch('touchEnd', []);
    await page.waitForTimeout(400);
    return Math.round(((await heading()) - before + 540) % 360 - 180);
  };
  const twist = (deg) => (k) => { const a = (k * deg * Math.PI) / 180; const [x, y] = [60 * Math.cos(a), 60 * Math.sin(a)]; return [[cx - x, cy - y], [cx + x, cy + y]]; };
  const r = { clockwise: await gesture(twist(40)), anticlockwise: await gesture(twist(-40)), right: await gesture((k) => [[cx + 80 * k, cy]]), left: await gesture((k) => [[cx - 80 * k, cy]]) };
  await b.close();
  console.log(JSON.stringify(r));
  // Dragged to the right, the front goes right: anticlockwise seen from above.
  const ok = Math.abs(r.clockwise - 40) < 4 && Math.abs(r.anticlockwise + 40) < 4 && r.right < -20 && r.left > 20 && !errs.length;
  if (errs.length) console.log(errs);
  console.log(ok ? 'OK' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
