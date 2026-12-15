// node test/shared-retry.js — a card with layout_from recovers by itself when the plan could not be fetched.
const { chromium } = require('/opt/npm-tools/node_modules/playwright');
const fs = require('fs');
const cfg = JSON.parse(fs.readFileSync(__dirname + '/example.json', 'utf8'));
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.clock.install();
  await p.goto('about:blank');
  await p.addScriptTag({ path: __dirname + '/../glow-floorplan-card.js' });
  await p.evaluate((cfg) => {
    window.calls = 0;
    window.down = true;
    const callWS = async () => {
      window.calls++;
      if (window.down) throw new Error('restarting');
      return { views: [{ cards: [{ type: 'custom:glow-floorplan-card', ...cfg }] }] };
    };
    window.card = document.createElement('glow-floorplan-card');
    card.setConfig({ type: 'custom:glow-floorplan-card', layout_from: 'home' });
    document.body.appendChild(card);
    card.hass = { states: {}, callWS };
  }, cfg);
  const look = () => p.evaluate(() => ({ calls, warn: !!card.shadowRoot.querySelector('.warn'), rooms: card._config.floors[0].rooms.length }));
  const wait = async (ms) => { await p.clock.runFor(ms); await p.evaluate(() => Promise.resolve()); return look(); };
  const out = { failed: await wait(100), after5s: await wait(5000), after10s: await wait(10000) };
  await p.evaluate(() => card.remove());
  out.removed = await wait(300000); // nothing runs for a card that is gone
  await p.evaluate(() => { down = false; document.body.appendChild(card); });
  out.back = await wait(100);
  out.settled = await wait(300000);
  const ok = !errs.length && out.failed.calls === 1 && out.failed.warn && out.after5s.calls === 2 && out.after10s.calls === 3 &&
    out.removed.calls === 3 && out.back.calls === 4 && !out.back.warn && out.back.rooms > 0 && out.settled.calls === 4;
  console.log(ok ? 'ok' : 'FAIL', JSON.stringify(out), errs);
  await b.close();
  process.exit(ok ? 0 : 1);
})();
