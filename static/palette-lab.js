// Palette lab panel (STYLE_GUIDE.md, "Trying palettes"). Loaded lazily by theme.js. The panel is appended to
// <html>, not <body>, so Turbo Drive's body swaps leave it alone; its colours are fixed, not site tokens.
(function () {
    if (window.waystonePaletteLab) return;
    window.waystonePaletteLab = true;

    const K_PAL = 'waystone-palette', K_CUSTOM = 'waystone-palette-custom', K_LAB = 'waystone-palette-lab', K_COL = 'waystone-palette-collapsed';
    const store = {
        get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
        set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } },
        del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
    };
    const json = (k) => { try { return JSON.parse(store.get(k) || 'null'); } catch (e) { return null; } };

    function loadScript(src) {
        return new Promise((res, rej) => {
            const s = document.createElement('script');
            s.src = src; s.onload = res; s.onerror = rej;
            document.head.appendChild(s);
        });
    }

    async function start() {
        if (!window.WAYSTONE_PALETTES) {
            try { await loadScript('/static/palettes.js?t=' + Date.now()); } catch (e) { return; }
        }
        run();
    }

    // The site's palettes, read from palettes.css: 'site' (the default, plain :root) and one per [data-palette="id"].
    // Light maps are complete; a dark map is the light one with the dark block on top.
    const CSS_NAMES = { site: 'Bordeaux velvet (site default)', tailor: "Tailor's cloth (earlier default)", scriptorium: 'Scriptorium (first default)' };
    function cssPalettes() {
        const sheet = [...document.styleSheets].find((sh) => sh.href && sh.href.includes('/static/palettes.css'));
        if (!sheet) return [];
        const found = {};
        const walk = (rules) => [...rules].forEach((r) => {
            if (r.cssRules && !r.selectorText) { if (!(r.media && r.media.mediaText)) walk(r.cssRules); return; }
            if (!r.selectorText || !r.style) return;
            const m = r.selectorText.match(/\[data-palette="([a-z0-9-]+)"\]/);
            const id = m ? m[1] : 'site';
            const mode = r.selectorText.includes('data-theme="dark"') ? 'dark' : 'light';
            const p = found[id] || (found[id] = { light: {}, dark: {} });
            for (let i = 0; i < r.style.length; i++) {
                const name = r.style[i];
                if (name.startsWith('--')) p[mode][name.slice(2)] = r.style.getPropertyValue(name).trim();
            }
        });
        try { walk(sheet.cssRules); } catch (e) { return []; }
        return Object.keys(found).sort((a, b) => (a === 'site' ? -1 : b === 'site' ? 1 : 0)).map((id) => ({
            id, name: CSS_NAMES[id] || id, css: true,
            light: found[id].light, dark: Object.assign({}, found[id].light, found[id].dark),
        }));
    }

    function run() {
        const root = document.documentElement;
        const FROM_CSS = cssPalettes();
        if (!FROM_CSS.length || FROM_CSS[0].id !== 'site') return;
        const PALETTES = FROM_CSS.concat(window.WAYSTONE_PALETTES.filter((p) => !FROM_CSS.some((c) => c.id === p.id)));
        const GROUPS = window.WAYSTONE_PALETTE_GROUPS;
        const SITE = PALETTES[0];
        // The experiments in palettes.js were made on Scriptorium: their missing tokens keep its values.
        const BASE = FROM_CSS.find((p) => p.id === 'scriptorium') || SITE;
        const clone = (o) => JSON.parse(JSON.stringify(o));
        const merged = (p, base) => { const b = base || (p.css ? SITE : BASE); return { light: Object.assign({}, b.light, p.light), dark: Object.assign({}, b.dark, p.dark) }; };
        const isCss = (id) => FROM_CSS.some((p) => p.id === id);

        // ---- state
        let cur = null; // {id, name, base?, light, dark} with full maps
        const saved = json(K_PAL);
        const custom = json(K_CUSTOM);
        if (saved && saved.id === 'custom' && custom) cur = custom;
        else if (saved && PALETTES.find((p) => p.id === saved.id)) { const p = PALETTES.find((x) => x.id === saved.id); cur = Object.assign({ id: p.id, name: p.name }, merged(p)); }
        else cur = Object.assign({ id: SITE.id, name: SITE.name }, clone(merged(SITE)));
        // A named lab palette's saved CSS is a snapshot: rebuild it from the current palettes.js, so edits there
        // show up (a palette that is gone falls back to the default).
        if (saved && saved.id !== 'custom') apply();

        function apply() {
            let st = document.getElementById('ws-palette');
            if (cur.id === 'site' || isCss(cur.id)) {
                // A palette of palettes.css is only the attribute; theme.js sets it again on the next page.
                if (cur.id === 'site') { store.del(K_PAL); delete root.dataset.palette; }
                else { store.set(K_PAL, JSON.stringify({ id: cur.id, name: cur.name })); root.dataset.palette = cur.id; }
                if (st) st.remove();
            } else {
                delete root.dataset.palette;
                const css = window.waystonePaletteCss(cur.light, cur.dark);
                store.set(K_PAL, JSON.stringify({ id: cur.id, name: cur.name, css }));
                if (!st) { st = document.createElement('style'); st.id = 'ws-palette'; document.head.appendChild(st); }
                st.textContent = css;
            }
        }

        // ---- UI shell
        const style = document.createElement('style');
        style.id = 'ws-lab-style';
        style.textContent = `
#ws-lab, #ws-lab * { box-sizing: border-box; }
#ws-lab { position: fixed; right: 12px; bottom: 12px; z-index: 2147483000; width: 340px; max-height: 80vh; overflow: auto;
  background: #22252b; color: #e6e8ec; font: 12px/1.4 system-ui, sans-serif; border: 1px solid #50555f; border-radius: 8px;
  padding: 10px; box-shadow: 0 6px 24px rgba(0,0,0,.5); text-align: left; }
#ws-lab.ws-pill { width: auto; max-height: none; overflow: visible; padding: 6px 12px; border-radius: 999px; cursor: pointer; }
#ws-lab h4 { margin: 10px 0 4px; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #9aa0ab; font-weight: 600; }
#ws-lab select, #ws-lab input[type=text], #ws-lab button { font: inherit; color: #e6e8ec; background: #30343c; border: 1px solid #50555f; border-radius: 4px; padding: 3px 6px; }
#ws-lab button { cursor: pointer; } #ws-lab button:hover { background: #3b404a; }
#ws-lab select { width: 100%; }
#ws-lab .ws-row { display: flex; align-items: center; gap: 6px; margin: 3px 0; }
#ws-lab .ws-row label { width: 96px; flex: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #c3c7d0; }
#ws-lab .ws-row input[type=text] { flex: 1; min-width: 0; font-family: ui-monospace, monospace; font-size: 11px; }
#ws-lab .ws-row input[type=color] { width: 28px; height: 22px; padding: 0; border: 1px solid #50555f; background: none; flex: none; }
#ws-lab .ws-bar { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px; }
#ws-lab .ws-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; font-weight: 600; }
#ws-lab .ws-dim { color: #9aa0ab; font-size: 11px; margin-top: 4px; }`;
        document.head.appendChild(style);

        const el = document.createElement('div');
        el.id = 'ws-lab';
        el.setAttribute('role', 'region');
        el.setAttribute('aria-label', 'Palette lab');
        root.appendChild(el);

        let collapsed = store.get(K_COL) === '1';
        let hidden = false; // lab flag off: only the pill (if an override is on)
        // ?palette or Alt+Shift+P opens the panel; a lab left on keeps its collapsed state across pages.
        const asked = new URLSearchParams(location.search).has('palette') || window.waystoneLabAsked;
        if (asked) { store.set(K_LAB, '1'); collapsed = false; store.set(K_COL, '0'); }
        else if (store.get(K_LAB) !== '1') { hidden = true; collapsed = true; }
        let note = '';
        const mode = () => (root.dataset.theme === 'dark' || (root.dataset.theme !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light');

        const mk = (tag, props, kids) => {
            const n = document.createElement(tag);
            if (props) for (const k in props) { if (k === 'text') n.textContent = props[k]; else if (k.startsWith('on')) n.addEventListener(k.slice(2), props[k]); else n[k] = props[k]; }
            (kids || []).forEach((c) => n.appendChild(c));
            return n;
        };

        // value -> {hex, alpha|null} for the swatch
        const probe = mk('span');
        probe.style.cssText = 'position:fixed;left:-99px;top:-99px;visibility:hidden';
        const toHex = (v) => {
            probe.style.color = '';
            probe.style.color = v;
            root.appendChild(probe);
            const c = getComputedStyle(probe).color;
            probe.remove();
            const m = c.match(/rgba?\(([^)]+)\)/);
            if (!m) return { hex: '#000000', alpha: null };
            const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number);
            const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
            return { hex: '#' + h(p[0]) + h(p[1]) + h(p[2]), alpha: p.length > 3 && p[3] < 1 ? p[3] : null };
        };

        let timer = null;
        function edit(tok, val) {
            const m = mode();
            if (cur.id !== 'custom') {
                const base = cur.name.replace(/^Custom \(from (.*)\)$/, '$1');
                cur = { id: 'custom', name: 'Custom (from ' + base + ')', light: clone(cur.light), dark: clone(cur.dark) };
                refreshSelect();
            }
            cur[m][tok] = val;
            clearTimeout(timer);
            timer = setTimeout(() => { store.set(K_CUSTOM, JSON.stringify(cur)); apply(); }, 100);
        }

        let select = null;
        function refreshSelect() {
            if (!select) return;
            select.textContent = '';
            PALETTES.forEach((p) => select.appendChild(mk('option', { value: p.id, text: p.name })));
            if (cur.id === 'custom' || json(K_CUSTOM)) select.appendChild(mk('option', { value: 'custom', text: cur.id === 'custom' ? cur.name : 'Custom' }));
            select.value = cur.id;
        }

        function choose(id) {
            if (id === 'custom') { const c = json(K_CUSTOM); if (c) cur = c; }
            else { const p = PALETTES.find((x) => x.id === id) || SITE; cur = Object.assign({ id: p.id, name: p.name }, clone(merged(p))); }
            apply();
            render();
        }

        const diff = () => {
            const out = { name: cur.name, light: {}, dark: {} };
            ['light', 'dark'].forEach((m) => Object.keys(cur[m]).forEach((k) => { if (cur[m][k] !== SITE[m][k]) out[m][k] = cur[m][k]; }));
            return out;
        };
        const flash = (t) => { note = t; render(); setTimeout(() => { if (note === t) { note = ''; render(); } }, 2500); };

        function render() {
            el.textContent = '';
            el.classList.toggle('ws-pill', hidden || collapsed);
            if (hidden || collapsed) {
                if (hidden && cur.id === 'site') { el.style.display = 'none'; return; }
                el.style.display = '';
                el.textContent = note || ('Palette: ' + cur.name);
                el.title = hidden ? 'Palette override is on. Click to open the lab (or add ?palette to the address).' : 'Open the palette lab (Alt+Shift+P)';
                // The click that collapsed the panel bubbles here after the re-render: only a click on the pill itself opens it.
                el.onclick = (e) => { if (e.target !== el) return; hidden = false; collapsed = false; store.set(K_LAB, '1'); store.set(K_COL, '0'); render(); };
                return;
            }
            el.style.display = '';
            el.onclick = null;
            const m = mode();
            el.appendChild(mk('div', { className: 'ws-head' }, [
                mk('span', { text: 'Palette lab' }),
                mk('button', { text: 'Collapse', onclick: () => { collapsed = true; store.set(K_COL, '1'); render(); } }),
            ]));
            select = mk('select', { onchange: (e) => choose(e.target.value) });
            el.appendChild(select);
            refreshSelect();
            const p = PALETTES.find((x) => x.id === cur.id);
            if (p && p.note) el.appendChild(mk('div', { className: 'ws-dim', text: p.note }));
            el.appendChild(mk('div', { className: 'ws-dim', text: 'Editing: ' + m + '. The site\'s theme toggle (header) switches mode.' }));
            GROUPS.forEach((g) => {
                el.appendChild(mk('h4', { text: g.name }));
                g.tokens.forEach((tok) => {
                    const val = cur[m][tok] != null ? cur[m][tok] : '';
                    const sw = toHex(val);
                    const text = mk('input', { type: 'text', value: val, spellcheck: false, oninput: () => { edit(tok, text.value); color.value = toHex(text.value).hex; } });
                    const color = mk('input', { type: 'color', value: sw.hex, title: 'Pick a colour (replaces the value with hex' + (sw.alpha != null ? ', keeping alpha' : '') + ')', oninput: () => {
                        const keep = toHex(text.value).alpha;
                        const v = keep != null ? 'rgba(' + parseInt(color.value.slice(1, 3), 16) + ', ' + parseInt(color.value.slice(3, 5), 16) + ', ' + parseInt(color.value.slice(5, 7), 16) + ', ' + keep + ')' : color.value;
                        text.value = v; edit(tok, v);
                    } });
                    el.appendChild(mk('div', { className: 'ws-row' }, [mk('label', { text: tok, title: '--' + tok }), color, text]));
                });
            });
            el.appendChild(mk('div', { className: 'ws-bar' }, [
                mk('button', { text: 'Copy JSON', onclick: async () => { try { await navigator.clipboard.writeText(JSON.stringify(diff(), null, 2)); flash('Copied'); } catch (e) { flash('Copy failed'); } } }),
                mk('button', { text: 'Paste JSON', onclick: () => {
                    const s = prompt('Paste palette JSON ({ name, light, dark })');
                    if (!s) return;
                    try {
                        const o = JSON.parse(s);
                        if (!o || typeof o !== 'object' || (o.light && typeof o.light !== 'object') || (o.dark && typeof o.dark !== 'object')) throw new Error('bad');
                        const mm = merged(o, SITE);
                        cur = { id: 'custom', name: o.name ? String(o.name).slice(0, 60) : 'Custom (pasted)', light: mm.light, dark: mm.dark };
                        store.set(K_CUSTOM, JSON.stringify(cur)); apply(); render();
                    } catch (e) { flash('Invalid JSON'); }
                } }),
                mk('button', { text: 'Reset to site', onclick: () => choose('site') }),
                mk('button', { text: 'Hide lab', onclick: () => { store.set(K_LAB, '0'); hidden = true; collapsed = true; render(); flash('Lab hidden. Add ?palette to reopen'); } }),
            ]));
            if (note) el.appendChild(mk('div', { className: 'ws-dim', text: note }));
        }

        new MutationObserver(() => { if (!hidden && !collapsed) render(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
        matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!hidden && !collapsed) render(); });
        window.addEventListener('keydown', (e) => {
            if (e.altKey && e.shiftKey && e.code === 'KeyP') {
                if (hidden) { hidden = false; collapsed = false; store.set(K_LAB, '1'); } else collapsed = !collapsed;
                store.set(K_COL, collapsed ? '1' : '0');
                render();
            }
        });
        // theme.js's own Alt+Shift+P listener runs first and loads the lab; this one is added after, so the
        // key press that loaded the lab is not seen here. Nothing else to do.
        render();
    }

    start();
})();
