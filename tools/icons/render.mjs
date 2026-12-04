// Renders the app icons from the favicon's standing stone (static/img/favicon.svg), light colours only.
// Run once from the repo root: node tools/icons/render.mjs (needs @playwright/test and its chromium).
import { chromium } from '@playwright/test';

const TILE = '#F2EAD8', INK = '#2B241C', RUNE = '#8E2A1E';

function svg({ tile = true, glyphTransform = '', ink = INK, rune = RUNE, sw = 2.5 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="100%" height="100%">
  ${tile ? `<rect width="32" height="32" fill="${TILE}"/>` : ''}
  <g ${glyphTransform ? `transform="${glyphTransform}"` : ''} fill="none" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round">
    <path stroke="${ink}" d="M9.5 27L10.5 10Q16 2.5 21.5 10L22.5 27Z"/>
    <path stroke="${ink}" d="M4 27H28"/>
    <path stroke="${rune}" d="M16 12V22M12.75 15.5L16 18.75L19.25 15.5"/>
  </g>
</svg>`;
}

const icons = [
  { file: 'icon-192.png', size: 192, svg: svg({}) },
  { file: 'icon-512.png', size: 512, svg: svg({}) },
  { file: 'apple-touch-icon.png', size: 180, svg: svg({}) },
  { file: 'icon-maskable-512.png', size: 512, svg: svg({ glyphTransform: 'translate(16 16) scale(0.7) translate(-16 -15.5)' }) },
  { file: 'badge-96.png', size: 96, transparent: true, svg: svg({ tile: false, ink: '#fff', rune: '#fff', sw: 3 }) },
];

const browser = await chromium.launch();
for (const i of icons) {
  const page = await browser.newPage({ viewport: { width: i.size, height: i.size } });
  await page.setContent(`<html><body style="margin:0;background:transparent;overflow:hidden">${i.svg}</body></html>`);
  await page.screenshot({ path: `static/img/${i.file}`, omitBackground: !!i.transparent });
  await page.close();
}
await browser.close();
