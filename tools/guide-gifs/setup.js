// Seeds a codex for the writing-guide recordings. Writes ids to state.json.
const { chromium, request } = require('playwright');
const fs = require('fs');
const { BASE, OUT_DIR } = require('./lib.js');

const MAP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000">
<defs>
 <radialGradient id="pg" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#efe2c2"/><stop offset="1" stop-color="#d6c094"/></radialGradient>
 <pattern id="waves" width="60" height="24" patternUnits="userSpaceOnUse"><path d="M0 12 q15 -8 30 0 t30 0" fill="none" stroke="#8aa3a3" stroke-width="1.4" opacity=".55"/></pattern>
</defs>
<rect width="1600" height="1000" fill="#a9c0bd"/>
<rect width="1600" height="1000" fill="url(#waves)"/>
<path d="M0 0 H1600 V420 C1520 440 1480 520 1400 540 C1320 560 1300 640 1220 660 C1140 690 1120 780 1030 800 C960 820 900 900 820 920 C760 940 700 1000 640 1000 H0 Z" fill="url(#pg)" stroke="#6b5233" stroke-width="4"/>
<path d="M1310 760 c40 -30 110 -20 130 20 c20 40 -30 80 -80 70 c-50 -10 -80 -60 -50 -90z" fill="url(#pg)" stroke="#6b5233" stroke-width="3"/>
<path d="M1480 860 c30 -20 70 -10 80 15 c10 30 -30 50 -60 40 c-30 -10 -40 -40 -20 -55z" fill="url(#pg)" stroke="#6b5233" stroke-width="3"/>
<path d="M300 80 C380 220 340 320 460 420 C560 500 640 520 720 640 C780 730 900 760 1000 790" fill="none" stroke="#5f8790" stroke-width="7" stroke-linecap="round"/>
<path d="M460 420 C520 380 600 360 650 300" fill="none" stroke="#5f8790" stroke-width="4" stroke-linecap="round"/>
<g fill="#cbb487" stroke="#6b5233" stroke-width="3" stroke-linejoin="round">
 ${[[860,180],[930,150],[1000,190],[1070,140],[1140,180],[1210,150],[960,260],[1040,240],[1120,260]].map(([x,y])=>`<path d="M${x-45} ${y+40} L${x} ${y-40} L${x+45} ${y+40} Z"/><path d="M${x} ${y-40} L${x+12} ${y+40}" fill="none"/>`).join('')}
</g>
<g fill="#7f8f5a" stroke="#4e5a33" stroke-width="2.5">
 ${[[160,520],[200,560],[240,520],[130,600],[180,640],[230,610],[280,580],[110,680],[170,720],[230,700],[290,660],[320,620]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="26"/><path d="M${x} ${y+24} v18" fill="none"/>`).join('')}
</g>
<g font-family="Georgia, serif" fill="#4a3720" text-anchor="middle">
 <text x="1000" y="90" font-size="40" font-style="italic" letter-spacing="6">THE GREYSPINE</text>
 <text x="210" y="800" font-size="34" font-style="italic" letter-spacing="4">Hollow Wood</text>
 <text x="1330" y="720" font-size="40" font-style="italic" letter-spacing="8" fill="#3e5a5c">The Sundered Sea</text>
 <text x="560" y="560" font-size="24" font-style="italic" transform="rotate(32 560 560)">River Ashe</text>
</g>
<g transform="translate(1460 300)" stroke="#4a3720" fill="none" stroke-width="2.5">
 <circle r="60"/><path d="M0 -80 L14 0 L0 80 L-14 0 Z" fill="#4a3720"/><path d="M-80 0 L0 -12 L80 0 L0 12 Z" fill="#cbb487"/>
 <text y="-88" text-anchor="middle" font-family="Georgia, serif" font-size="26" fill="#4a3720" stroke="none">N</text>
</g>
<rect x="8" y="8" width="1584" height="984" fill="none" stroke="#4a3720" stroke-width="6"/>
<rect x="20" y="20" width="1560" height="960" fill="none" stroke="#4a3720" stroke-width="2"/>
</svg>`;

(async () => {
  const api = await request.newContext({ baseURL: BASE });
  const ok = async (res, what) => { if (!res.ok()) throw new Error(what + ' ' + res.status() + ' ' + await res.text()); return res.json(); };
  await ok(await api.post('/auth/login', { data: { username: 'roy', password: 'ohgoditsacat' } }), 'login');
  const codex = (await ok(await api.post('/api/codices', { data: { name: 'The Shattered Coast', language: 'en' } }), 'codex')).codex;
  const cid = codex.id;
  const folder = async (name) => (await ok(await api.post(`/api/codices/c/${cid}/folders`, { data: { name } }), 'folder ' + name)).folder.id;
  const places = await folder('Places');
  const people = await folder('People');
  const events = await folder('Events');
  const page = async (title, folder_id, body, kind) => (await ok(await api.post('/api/codices/pages', { data: { title, codex_id: cid, folder_id, body: body || '', kind: kind || 'lore' } }), 'page ' + title)).page.id;
  const ids = {};
  ids.stag = await page('The Gilded Stag', places, 'A crooked inn on the harbour, run by [[Brindle the Innkeeper]]. Sailors trade rumours here for ale.\n\n## Rooms\nSix rooms upstairs, one with a lock that works.');
  ids.brindle = await page('Brindle the Innkeeper', people, 'A retired smuggler who keeps the [[The Gilded Stag|Stag]] and knows every boat in the bay.');
  ids.mara = await page('Mara Voss', people, 'Harbourmaster of [[Port Aster]]. Owes Brindle a favour she would rather forget.');
  ids.aster = await page('Port Aster', places, '# Port Aster\nA walled harbour town where the River Ashe meets the Sundered Sea.\n\n## Landmarks\n');
  ids.siege = await page('The Siege of Port Aster', events, 'Raiders from the Greyspine held the river mouth for forty days.');
  ids.lighthouse = await page('The Old Lighthouse', places, 'Dark for a century. Lately someone has been lighting it again.');
  // The timeline.
  ids.timeline = await page('History of the Coast', '', 'The years of the coast as the scholars of [[Port Aster]] count them.', 'timeline');
  await ok(await api.put(`/api/codices/pages/${ids.timeline}/timeline/calendar`, { data: { months: ['Thaw', 'Seedfall', 'Highsun', 'Harvest', 'Mists', 'Deepwinter'], era: 'AR', before_era: 'BR' } }), 'calendar');
  const ev = async (d) => ok(await api.post(`/api/codices/pages/${ids.timeline}/timeline/events`, { data: d }), 'event ' + d.title);
  await ev({ title: 'The Sundering', year: -40 });
  await ev({ title: 'Founding of Port Aster', linked_page_id: ids.aster, year: 12, month: 1 });
  await ev({ title: 'The Old Lighthouse goes dark', linked_page_id: ids.lighthouse, year: 1102 });
  await ev({ title: 'The Siege of Port Aster', linked_page_id: ids.siege, year: 1187, month: 5, day: 3 });
  await ev({ title: 'Mara Voss becomes harbourmaster', linked_page_id: ids.mara, year: 1236, month: 2 });
  // The map, with its image drawn in a browser.
  ids.map = await page('Map of the Coast', places, '', 'map');
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  await p.setContent(`<body style="margin:0">${MAP_SVG}</body>`);
  const png = await p.screenshot();
  fs.writeFileSync(OUT_DIR + '/map.png', png);
  await browser.close();
  await ok(await api.post(`/api/codices/pages/${ids.map}/images`, { data: png, headers: { 'Content-Type': 'image/png', 'X-File-Name': 'coast.png' } }), 'image');
  const pin = async (d) => ok(await api.post(`/api/codices/pages/${ids.map}/pins`, { data: d }), 'pin');
  await pin({ x: 0.64, y: 0.77, linked_page_id: ids.aster, icon: 'port', color: 'red' });
  await pin({ x: 0.868, y: 0.515, linked_page_id: ids.lighthouse, icon: 'tower', color: 'gold' });
  await pin({ x: 0.36, y: 0.33, name: 'Ferry crossing', description: 'Two copper a head, five for a horse.', icon: 'bridge', color: 'blue' });
  await pin({ x: 0.15, y: 0.62, name: 'Witch’s clearing', description: 'Nobody goes here twice.', icon: 'danger', color: 'purple' });
  ids.codex = cid;
  fs.writeFileSync(OUT_DIR + '/state.json', JSON.stringify(ids, null, 2));
  console.log(ids);
  await api.dispose();
})().catch((e) => { console.error(e); process.exit(1); });
