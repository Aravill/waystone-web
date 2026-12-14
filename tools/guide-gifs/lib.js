// Recording helpers: a browser logged in as Roy, a visible cursor, a frame grabber and a GIF encoder.
// How to re-record the writing guide's GIFs (static/img/guide) is at the top of scenes.js.
const { chromium } = require('playwright');
const { GIFEncoder, quantize, applyPalette } = require('gifenc');
const { PNG } = require('pngjs');
const fs = require('fs');
const BASE = 'http://localhost:18090';
const OUT_DIR = require('path').join(__dirname, '.out'); // state.json, the map image and sample frames
fs.mkdirSync(OUT_DIR, { recursive: true });

const CURSOR_JS = `
window.addEventListener('DOMContentLoaded', () => {
  const c = document.createElement('div');
  c.id = '__cursor';
  c.innerHTML = '<svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2 L2 21 L7 16.5 L10.5 24 L14 22.5 L10.6 15.2 L17 15 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  Object.assign(c.style, { position: 'fixed', left: '-40px', top: '-40px', zIndex: 2147483647, pointerEvents: 'none', transition: 'none' });
  document.documentElement.appendChild(c);
  const ring = document.createElement('div');
  Object.assign(ring.style, { position: 'fixed', width: '28px', height: '28px', margin: '-14px 0 0 -14px', borderRadius: '50%', border: '3px solid rgba(178,34,34,.75)', zIndex: 2147483646, pointerEvents: 'none', opacity: 0 });
  document.documentElement.appendChild(ring);
  const pos = JSON.parse(sessionStorage.getItem('__cur') || 'null');
  if (pos) { c.style.left = pos[0] - 2 + 'px'; c.style.top = pos[1] - 2 + 'px'; }
  document.addEventListener('mousemove', (e) => { c.style.left = e.clientX - 2 + 'px'; c.style.top = e.clientY - 2 + 'px'; sessionStorage.setItem('__cur', JSON.stringify([e.clientX, e.clientY])); }, true);
  document.addEventListener('mousedown', (e) => {
    ring.style.left = e.clientX + 'px'; ring.style.top = e.clientY + 'px';
    ring.animate([{ opacity: 1, transform: 'scale(.5)' }, { opacity: 0, transform: 'scale(1.6)' }], { duration: 450 });
  }, true);
});`;

async function open({ width = 1180, height = 760 } = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width, height }, deviceScaleFactor: 1, colorScheme: 'light' });
  await ctx.addInitScript(CURSOR_JS);
  await ctx.addInitScript(() => { try { localStorage.setItem('waystone-theme', 'light'); localStorage.setItem('waystone-push-nudge', 'dismissed'); } catch (e) {} });
  const res = await ctx.request.post('/auth/login', { data: { username: 'roy', password: 'ohgoditsacat' } });
  if (!res.ok()) throw new Error('login ' + res.status());
  const page = await ctx.newPage();
  return { browser, ctx, page };
}

// Moves the mouse in visible steps from where it is to (x, y).
let cur = [600, 380];
async function moveTo(page, x, y, ms = 450) {
  const steps = Math.max(6, Math.round(ms / 25));
  const [x0, y0] = cur;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    await page.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e);
    await page.waitForTimeout(ms / steps);
  }
  cur = [x, y];
}
async function center(locator) {
  await locator.scrollIntoViewIfNeeded();
  await locator.page().waitForTimeout(250);
  const b = await locator.boundingBox();
  if (!b) throw new Error('no box');
  return [b.x + b.width / 2, b.y + b.height / 2];
}
async function clickOn(page, locator, { pause = 250, ms } = {}) {
  const [x, y] = await center(locator);
  await moveTo(page, x, y, ms);
  await page.waitForTimeout(pause);
  await page.mouse.down();
  await page.mouse.up();
}
async function typeSlow(page, text, delay = 70) {
  for (const ch of text) {
    if (ch === '\n') await page.keyboard.press('Enter');
    else await page.keyboard.type(ch);
    await page.waitForTimeout(delay);
  }
}

// Grabs screenshots of `clip` until stop() is called.
function recorder(page, clip) {
  const frames = [];
  let running = true;
  const loop = (async () => {
    while (running) {
      const t = Date.now();
      try { frames.push({ t, buf: await page.screenshot({ clip, animations: 'allow', caret: 'initial' }) }); } catch (e) { /* navigation */ }
      const left = 90 - (Date.now() - t);
      if (left > 0) await new Promise((r) => setTimeout(r, left));
    }
  })();
  return {
    async stop(hold = 1800) {
      running = false;
      await loop;
      frames.push({ t: frames[frames.length - 1].t + hold, buf: null });
      return frames;
    }
  };
}

// Writes the frames as a GIF: one palette for all, unchanged pixels transparent (so frames compress).
function downscale(d, w, h, w2, h2) {
  const out = new Uint8Array(w2 * h2 * 4);
  const sx = w / w2, sy = h / h2;
  for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let yy = Math.floor(y * sy); yy < Math.min(h, Math.ceil((y + 1) * sy)); yy++)
      for (let xx = Math.floor(x * sx); xx < Math.min(w, Math.ceil((x + 1) * sx)); xx++) {
        const k = (yy * w + xx) * 4; r += d[k]; g += d[k + 1]; b += d[k + 2]; n++;
      }
    const o = (y * w2 + x) * 4; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 255;
  }
  return out;
}
function writeGif(frames, file, scale = 1) {
  const imgs = frames.filter((f) => f.buf).map((f) => PNG.sync.read(f.buf));
  let { width, height } = imgs[0];
  let datas = imgs.map((p) => new Uint8Array(p.data));
  if (scale !== 1) {
    const w2 = Math.round(width * scale), h2 = Math.round(height * scale);
    datas = datas.map((d) => downscale(d, width, height, w2, h2));
    width = w2; height = h2;
  }
  const step = Math.max(1, Math.floor(datas.length / 16));
  const sample = [];
  for (let i = 0; i < datas.length; i += step) sample.push(Buffer.from(datas[i]));
  sample.push(Buffer.from(datas[datas.length - 1]));
  const palette = quantize(new Uint8Array(Buffer.concat(sample)), 255, { format: 'rgb565' });
  while (palette.length < 255) palette.push([0, 0, 0]);
  const full = palette.concat([[255, 0, 255]]); // index 255 is transparent
  // Index each frame, merging runs of identical frames into one longer frame.
  const list = [];
  for (let i = 0; i < datas.length; i++) {
    const idx = applyPalette(datas[i], palette, 'rgb565');
    const delay = frames[i + 1].t - frames[i].t;
    const last = list[list.length - 1];
    if (last && Buffer.compare(Buffer.from(idx), Buffer.from(last.idx)) === 0) { last.delay += delay; continue; }
    list.push({ idx, delay });
  }
  const gif = GIFEncoder();
  let prev = null;
  for (const f of list) {
    let out = f.idx;
    if (prev) { out = new Uint8Array(f.idx); for (let j = 0; j < out.length; j++) if (out[j] === prev[j]) out[j] = 255; }
    gif.writeFrame(out, width, height, { palette: full, delay: Math.max(20, f.delay), repeat: 0, transparent: !!prev, transparentIndex: 255, dispose: 1 });
    prev = f.idx;
  }
  gif.finish();
  fs.writeFileSync(file, gif.bytes());
  return { width, height, frames: list.length, kb: Math.round(gif.bytes().length / 1024) };
}

// A keycap badge, so a shortcut shows in the recording.
async function showKeys(page, text, x, y, ms = 1400) {
  await page.evaluate(([text, x, y, ms]) => {
    const d = document.createElement('div');
    d.textContent = text;
    Object.assign(d.style, { position: 'fixed', left: x + 'px', top: y + 'px', zIndex: 2147483645, padding: '6px 12px', background: '#2b211b', color: '#f3e9d2', font: '600 15px Inter, sans-serif', borderRadius: '4px', boxShadow: '0 2px 6px rgba(0,0,0,.3)', pointerEvents: 'none' });
    document.body.appendChild(d);
    setTimeout(() => d.remove(), ms);
  }, [text, x, y, ms]);
}
module.exports = { OUT_DIR, showKeys, writeGif, open, moveTo, clickOn, typeSlow, recorder, center, BASE, state: () => JSON.parse(fs.readFileSync(OUT_DIR + '/state.json')) };
