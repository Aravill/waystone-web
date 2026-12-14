// Records the writing guide's GIFs (static/img/guide, shown by static/codex-help.js).
//
// 1. npm ci here, and in the repo root for Playwright (npx playwright install chromium once).
// 2. Start a throwaway server from the repo root with demo data, for example
//      PORT=18090 DB_PATH=/tmp/gg/w.db UPLOAD_DIR=/tmp/gg/uploads SEED_DEMO_DATA=1 \
//      SESSION_SECRET=<32+ chars> SESSION_COOKIE_SECURE=false go run main.go
// 3. node setup.js once (makes the codex "The Shattered Coast"), then node scenes.js <scene> or
//    node scenes.js all. Each scene resets what it changes first, so it can be re-run.
// Sample frames of each recording land in .out/ for a quick look.
const L = require('./lib.js');
const fs = require('fs');
const s = L.state();
const OUT = require('path').join(__dirname, '../../static/img/guide');
require('fs').mkdirSync(OUT, { recursive: true });

const ASTER_BODY = '# Port Aster\nA walled harbour town where the River Ashe meets the Sundered Sea.\n\n## Landmarks\n';

async function api(ctx, method, url, data) {
  const res = await ctx.request.fetch(url, { method, data });
  const txt = await res.text();
  let json = null;
  try { json = JSON.parse(txt); } catch (e) { /* none */ }
  return { status: res.status(), json };
}
async function resetBody(ctx, id, body) {
  const p = (await api(ctx, 'GET', `/api/codices/pages/${id}`)).json.page;
  if (p.body !== body) await api(ctx, 'PUT', `/api/codices/pages/${id}`, { body, base_revision: p.current_revision, note: 'reset' });
}
async function deletePageTitled(ctx, title) {
  const c = (await api(ctx, 'GET', `/api/codices/c/${s.codex}`)).json;
  for (const p of c.pages || []) if (p.title === title) await api(ctx, 'DELETE', `/api/codices/pages/${p.id}`);
}
// The rectangle of the codex content column (right of the page tree), from y0 down, h tall.
async function contentClip(page, y0, h) {
  const b = await page.locator('main, .cx-main').first().boundingBox();
  return { x: Math.round(b.x), y: y0, width: Math.round(Math.min(b.width, 1180 - b.x)), height: h };
}
async function editorEnd(page) {
  await L.clickOn(page, page.locator('.cm-content'), { ms: 500 });
  await page.keyboard.press('Control+End');
}

const scenes = {
  // Typing [[ and picking a page from the suggestions.
  async link(page, ctx) {
    await resetBody(ctx, s.aster, ASTER_BODY);
    await page.goto(`/codices/p/${s.aster}/x/edit`);
    await page.locator('.cm-content').waitFor();
    await page.waitForTimeout(800);
    const clip = await contentClip(page, 370, 400);
    const rec = L.recorder(page, clip);
    await page.waitForTimeout(500);
    await editorEnd(page);
    await L.typeSlow(page, '\nThe best rooms are at [[Gil');
    await page.waitForTimeout(1300);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(500);
    await L.typeSlow(page, ', run by [[bri');
    await page.waitForTimeout(1100);
    await page.keyboard.press('Enter');
    await L.typeSlow(page, '.');
    await page.waitForTimeout(600);
    return rec.stop(2600);
  },
  // Selecting words and pressing the Link button (or Ctrl+K).
  async select(page, ctx) {
    await resetBody(ctx, s.aster, ASTER_BODY);
    await page.goto(`/codices/p/${s.aster}/x/edit`);
    await page.locator('.cm-content').waitFor();
    await page.waitForTimeout(800);
    const clip = await contentClip(page, 370, 400);
    const rec = L.recorder(page, clip);
    await page.waitForTimeout(500);
    await editorEnd(page);
    await L.typeSlow(page, '\nThe harbourmaster, Mara Voss, keeps the keys.', 55);
    await page.waitForTimeout(400);
    for (let i = 0; i < 17; i++) { await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(25); }
    for (let i = 0; i < 9; i++) { await page.keyboard.press('Shift+ArrowLeft'); await page.waitForTimeout(70); }
    await page.waitForTimeout(700);
    await L.clickOn(page, page.getByRole('button', { name: 'Link', exact: true }), { ms: 600, pause: 400 });
    await page.waitForTimeout(400);
    // Then a word that has no page yet.
    await L.clickOn(page, page.locator('.cm-content'), { ms: 400 });
    await page.keyboard.press('Control+End');
    await L.typeSlow(page, ' Ask about the Drowned Bell.', 55);
    for (let i = 0; i < 1; i++) await page.keyboard.press('ArrowLeft');
    for (let i = 0; i < 12; i++) { await page.keyboard.press('Shift+ArrowLeft'); await page.waitForTimeout(60); }
    await page.waitForTimeout(500);
    await L.showKeys(page, 'Ctrl + K', 560, 720);
    await page.waitForTimeout(350);
    await page.keyboard.press('Control+k');
    await page.waitForTimeout(900);
    await page.waitForTimeout(500);
    return rec.stop(2600);
  },
  // Saving a page with a link to a page that does not exist yet, and creating it.
  async missing(page, ctx) {
    await resetBody(ctx, s.aster, ASTER_BODY);
    await deletePageTitled(ctx, 'The Drowned Bell');
    await page.goto(`/codices/p/${s.aster}/x/edit`);
    await page.locator('.cm-content').waitFor();
    await page.waitForTimeout(800);
    await page.evaluate(() => window.scrollTo(0, 230));
    await page.waitForTimeout(300);
    const clip = { x: 0, y: 150, width: 1180, height: 610 };
    const rec = L.recorder(page, clip);
    await page.waitForTimeout(400);
    await editorEnd(page);
    await L.typeSlow(page, '\nBeneath the docks hangs [[The Drowned Bell]].', 60);
    await page.waitForTimeout(700);
    const save = page.getByRole('button', { name: 'Save changes' });
    const box = await save.boundingBox();
    await L.moveTo(page, box.x + box.width / 2, 700, 400);
    for (let y = 0; y < 4; y++) { await page.mouse.wheel(0, 120); await page.waitForTimeout(80); }
    await page.waitForTimeout(300);
    await L.clickOn(page, save, { ms: 500 });
    await page.getByRole('button', { name: /Save and create/ }).waitFor();
    await page.waitForTimeout(1600);
    await L.clickOn(page, page.getByRole('button', { name: /Save and create/ }), { ms: 600, pause: 400 });
    await page.waitForURL(/port-aster(\?|$)/);
    await page.waitForTimeout(900);
    await L.moveTo(page, 700, 600, 400);
    for (let y = 0; y < 5; y++) { await page.mouse.wheel(0, 100); await page.waitForTimeout(90); }
    await page.waitForTimeout(700);
    await L.moveTo(page, ...(await L.center(page.locator('.codex-text a.wikilink', { hasText: 'The Drowned Bell' }))), 800);
    await page.waitForTimeout(2400);
    return rec.stop(2200);
  },
  // Hovering and following a link, then the target's "Linked from" box.
  async follow(page) {
    await page.goto(`/codices/p/${s.brindle}/x`);
    await page.waitForTimeout(1000);
    const clip = await contentClip(page, 165, 560);
    const rec = L.recorder(page, clip);
    await page.waitForTimeout(500);
    await L.clickOn(page, page.locator('.codex-text a.wikilink', { hasText: 'Stag' }), { ms: 800, pause: 1600 });
    await page.waitForURL(/the-gilded-stag/);
    await page.waitForTimeout(1000);
    const box = page.locator('section[aria-label="Linked from"]');
    const [bx] = await L.center(box).catch(() => [800]);
    await L.moveTo(page, 700, 500, 400);
    for (let y = 0; y < 8; y++) { await page.mouse.wheel(0, 100); await page.waitForTimeout(70); }
    await page.waitForTimeout(900);
    await L.moveTo(page, ...(await L.center(box.locator('a').first())), 700);
    await page.waitForTimeout(1500);
    return rec.stop(1500);
  },
  // Adding an event to a timeline.
  async timeline(page, ctx) {
    await resetBody(ctx, s.aster, ASTER_BODY);
    const tl = (await api(ctx, 'GET', `/api/codices/pages/${s.timeline}/timeline`)).json;
    for (const e of tl.events) if (/Drowned Bell|Gilded Stag/.test(e.title)) await api(ctx, 'DELETE', `/api/codices/pages/${s.timeline}/timeline/events/${e.id}`);
    await deletePageTitled(ctx, 'The Drowned Bell rings');
    await page.goto(`/codices/p/${s.timeline}/x`);
    await page.waitForTimeout(1000);
    await page.evaluate(() => window.scrollTo(0, 120));
    await page.waitForTimeout(300);
    const clip = await contentClip(page, 58, 760);
    const rec = L.recorder(page, clip);
    await page.waitForTimeout(500);
    await L.clickOn(page, page.getByRole('button', { name: 'Add event' }).first(), { ms: 700 });
    await page.locator('#dEvTitle').waitFor();
    await page.waitForTimeout(600);
    await L.typeSlow(page, 'gild', 120);
    await page.waitForTimeout(1000);
    await L.clickOn(page, page.locator('#dEvList li', { hasText: 'The Gilded Stag' }), { ms: 600, pause: 300 });
    await page.waitForTimeout(900);
    await L.clickOn(page, page.locator('#dEvYear'), { ms: 500 });
    await L.typeSlow(page, '1243', 110);
    await L.clickOn(page, page.locator('#dEvMonth'), { ms: 400 });
    await page.locator('#dEvMonth').selectOption('5');
    await page.waitForTimeout(400);
    await L.clickOn(page, page.locator('#dEvDay'), { ms: 400 });
    await L.typeSlow(page, '9', 100);
    await page.waitForTimeout(900);
    await L.clickOn(page, page.locator('.modal-open .submit-btn'), { ms: 600, pause: 300 });
    await page.waitForTimeout(800);
    await L.moveTo(page, 700, 600, 400);
    for (let y = 0; y < 5; y++) { await page.mouse.wheel(0, 90); await page.waitForTimeout(90); }
    await page.waitForTimeout(800);
    await L.moveTo(page, ...(await L.center(page.locator('.tl a', { hasText: 'The Gilded Stag' }).first())), 700);
    await page.waitForTimeout(2200);
    return rec.stop(1500);
  },
  // Adding a pin to a map, then opening its preview.
  async map(page, ctx) {
    const m = (await api(ctx, 'GET', `/api/codices/pages/${s.map}/map`)).json.map;
    for (const p of m.pins || []) if (/Smugglers/.test(p.name)) await api(ctx, 'DELETE', `/api/codices/pages/${s.map}/pins/${p.id}`);
    await page.goto(`/codices/p/${s.map}/x`);
    await page.locator('.leaflet-image-layer').waitFor();
    await page.waitForTimeout(800);
    const stage = page.locator('#cxMap');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.evaluate((y) => window.scrollTo(0, y), (await stage.boundingBox()).y - 260);
    await page.waitForTimeout(400);
    const b = await stage.boundingBox();
    const clip = { x: Math.round(b.x) - 90, y: 58, width: Math.round(b.width) + 180, height: 1000 - 58 };
    const rec = L.recorder(page, clip);
    await page.waitForTimeout(500);
    await L.clickOn(page, page.getByRole('button', { name: 'Add pin' }), { ms: 700 });
    await page.waitForTimeout(700);
    await L.moveTo(page, b.x + b.width * 0.80, b.y + b.height * 0.66, 900);
    await page.waitForTimeout(500);
    await page.mouse.down(); await page.mouse.up();
    await page.getByLabel('Name').waitFor();
    await page.waitForTimeout(700);
    await L.clickOn(page, page.getByLabel('Name'), { ms: 400 });
    await L.typeSlow(page, 'Smugglers’ cove', 60);
    await L.clickOn(page, page.getByLabel('Description'), { ms: 400 });
    await L.typeSlow(page, 'Brindle’s old landing. Mind the tide.', 40);
    await L.clickOn(page, page.getByRole('radio', { name: /^Cave/ }), { ms: 600 });
    await page.waitForTimeout(300);
    await L.clickOn(page, page.getByRole('radio', { name: 'Teal' }), { ms: 500 });
    await page.waitForTimeout(500);
    await L.clickOn(page, page.locator('.modal-open .submit-btn'), { ms: 600, pause: 300 });
    await page.waitForTimeout(1200);
    await L.clickOn(page, page.locator('.mp-marker[aria-label^="Smugglers"] .mp-tile'), { ms: 700 });
    await page.waitForTimeout(1800);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(500);
    await L.clickOn(page, page.locator('.mp-marker[aria-label^="Port Aster"] .mp-tile'), { ms: 800 });
    await page.waitForTimeout(2200);
    return rec.stop(1200);
  }
};

// Scene: [file name, viewport height, scale]. A scene that changes a page puts it back first.
const FILES = {
  link: ['wiki-link-type', 860, 1],
  select: ['wiki-link-selection', 860, 1],
  missing: ['wiki-missing-pages', 860, 1],
  follow: ['wiki-follow-link', 860, 1],
  timeline: ['timeline-add-event', 860, 1],
  map: ['map-add-pin', 1000, 0.8]
};

async function record(name) {
  const [file, height, scale] = FILES[name];
  const { browser, ctx, page } = await L.open({ width: 1180, height });
  try {
    const frames = await scenes[name](page, ctx);
    const real = frames.filter((f) => f.buf);
    [0.2, 0.4, 0.55, 0.7, 0.85, 0.999].forEach((k, i) => fs.writeFileSync(`${L.OUT_DIR}/${name}-${i}.png`, real[Math.floor(real.length * k)].buf));
    console.log(name, L.writeGif(frames, `${OUT}/${file}.gif`, scale));
  } finally {
    await page.screenshot({ path: `${L.OUT_DIR}/${name}-last.png` }).catch(() => {});
    await browser.close();
  }
}

(async () => {
  const name = process.argv[2];
  for (const n of name === 'all' ? Object.keys(FILES) : [name]) {
    if (!FILES[n]) throw new Error('scenes: ' + Object.keys(FILES).join(', ') + ' or all');
    await record(n);
  }
})().catch((e) => { console.error(e); process.exit(1); });
