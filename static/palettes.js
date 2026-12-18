/* Palette lab data (see STYLE_GUIDE.md, "Trying palettes"). Loaded lazily by palette-lab.js, never by pages.
 *
 * A palette is { id, name, note?, light: {token: value}, dark: {token: value} }. Token keys have no leading
 * "--"; values are any CSS colour (hex, rgba, color-mix, var(...)). A palette may be partial: a missing token
 * keeps the site default. The first entry, `site`, holds every default copied from styles.css, codex.css and
 * codex-books.css; the lab uses it as the base for "differs from default". A new palette goes at the END of
 * the list (keep ids unique, lower-case, no spaces).
 */
(function () {
    const L = (o) => o;
    const SITE_LIGHT = L({
        'bg': '#F2EAD8', 'cloth': '#F2EAD8', 'folio': '#E6DBC2', 'ink': '#2B241C', 'muted': '#6B5E4B',
        'line': 'rgba(43, 36, 28, 0.4)', 'ctl': 'rgba(43, 36, 28, 0.64)',
        'rubric': '#8E2A1E', 'verdigris': '#355E52', 'ochre': '#7A5A12',
        'backdrop': 'var(--folio)',
        'btn-gilt': '#A97D1E', 'btn-hot': '#FFF6D6', 'btn-orn': '#E0BC62', 'btn-orn-hi': '#F0CE78',
        'btn-ink-hi': '#473B2D', 'btn-press': '#120E0A', 'btn-rub-press': '#6C1D14', 'btn-rub-press-fg': '#F2EAD8',
        'shadow': 'rgba(43, 36, 28, 0.24)', 'scrim': 'rgba(43, 36, 28, 0.55)', 'flash-lift': '#fff',
        'cx-backdrop': 'rgba(10, 8, 6, 0.78)',
        'logo-glow': '#B8470E', 'logo-ember': '#C2410C', 'logo-edge': '#B8860B',
        'cx-bar': 'var(--folio)', 'cx-bar-text': 'var(--ink)', 'cx-bar-accent': 'var(--rubric)',
        'cx-bar-line': 'var(--line)', 'cx-bar-fill': 'var(--bg)',
        'bk-dye-1': '#46545C', 'bk-dye-2': '#5B4634', 'bk-dye-3': '#5A4450', 'bk-dye-4': '#4F5B42',
        'bk-dye-5': '#8A6642', 'bk-dye-6': '#6E5B3A', 'bk-dye-7': '#3C4761', 'bk-dye-8': '#5F5A55',
        'bk-dye-mix': '100%', 'bk-dye-ground': '#16120E', 'bk-tool': '#F2EAD8', 'bk-paper': '#F8F2E4',
    });
    const SITE_DARK = L({
        'bg': '#16120E', 'cloth': '#160D0D', 'folio': '#2A231B', 'ink': '#E8DCC4', 'muted': '#A8997F',
        'line': 'rgba(232, 220, 196, 0.3)', 'ctl': 'rgba(232, 220, 196, 0.5)',
        'rubric': '#D9735C', 'verdigris': '#7FB09E', 'ochre': '#D4A94A',
        'backdrop': 'rgba(0, 0, 0, 0.6)',
        'btn-gilt': '#8C6516', 'btn-hot': '#FFE08A', 'btn-orn': '#8C6516', 'btn-orn-hi': '#7A5410',
        'btn-ink-hi': '#F7EEDA', 'btn-press': '#CBBD9F', 'btn-rub-press': '#8F3524', 'btn-rub-press-fg': '#F7EEDA',
        'shadow': 'rgba(0, 0, 0, 0.7)', 'scrim': 'rgba(0, 0, 0, 0.74)', 'flash-lift': '#fff',
        'cx-backdrop': 'rgba(10, 8, 6, 0.78)',
        'logo-glow': '#E0912F', 'logo-ember': '#FF8A3D', 'logo-edge': 'transparent',
        'cx-bar': '#0C0A07', 'cx-bar-text': '#E8DCC4', 'cx-bar-accent': '#D9735C',
        'cx-bar-line': 'rgba(232, 220, 196, 0.2)', 'cx-bar-fill': '#2A231B',
        'bk-dye-1': '#46545C', 'bk-dye-2': '#5B4634', 'bk-dye-3': '#5A4450', 'bk-dye-4': '#4F5B42',
        'bk-dye-5': '#8A6642', 'bk-dye-6': '#6E5B3A', 'bk-dye-7': '#3C4761', 'bk-dye-8': '#5F5A55',
        'bk-dye-mix': '58%', 'bk-dye-ground': '#16120E', 'bk-tool': '#E8DCC4', 'bk-paper': '#1D1812',
    });

    window.WAYSTONE_PALETTE_GROUPS = [
        { name: 'Surfaces', tokens: ['bg', 'cloth', 'folio', 'backdrop'] },
        { name: 'Text & lines', tokens: ['ink', 'muted', 'line', 'ctl'] },
        { name: 'Accents', tokens: ['rubric', 'verdigris', 'ochre'] },
        { name: 'Buttons', tokens: ['btn-gilt', 'btn-hot', 'btn-orn', 'btn-orn-hi', 'btn-ink-hi', 'btn-press', 'btn-rub-press', 'btn-rub-press-fg'] },
        { name: 'Shadows & overlays', tokens: ['shadow', 'scrim', 'flash-lift', 'cx-backdrop'] },
        { name: 'Logo', tokens: ['logo-glow', 'logo-ember', 'logo-edge'] },
        { name: 'Codex top bar', tokens: ['cx-bar', 'cx-bar-text', 'cx-bar-accent', 'cx-bar-line', 'cx-bar-fill'] },
        { name: 'Books', tokens: ['bk-dye-1', 'bk-dye-2', 'bk-dye-3', 'bk-dye-4', 'bk-dye-5', 'bk-dye-6', 'bk-dye-7', 'bk-dye-8', 'bk-dye-mix', 'bk-dye-ground', 'bk-tool', 'bk-paper'] },
    ];

    window.WAYSTONE_PALETTES = [
        { id: 'site', name: 'Site default (Scriptorium)', light: SITE_LIGHT, dark: SITE_DARK },
        {
            id: 'night-ledger', name: 'Night ledger',
            note: 'Cool slate and blue-grey with a brass accent.',
            light: {
                'bg': '#EDEFF2', 'cloth': '#E3E7EC', 'folio': '#DAE0E8', 'ink': '#1A2230', 'muted': '#52607A',
                'line': 'rgba(26, 34, 48, 0.4)', 'ctl': 'rgba(26, 34, 48, 0.64)',
                'rubric': '#7F5B10', 'verdigris': '#2F5F6B', 'ochre': '#7A5A12',
                'btn-gilt': '#9A7A2E', 'btn-hot': '#FFF3CC', 'btn-orn': '#D2B56A', 'btn-orn-hi': '#E3C985',
                'btn-ink-hi': '#2A3548', 'btn-press': '#0B0F16', 'btn-rub-press': '#5E430C', 'btn-rub-press-fg': '#F4EFE0',
                'shadow': 'rgba(26, 34, 48, 0.24)', 'scrim': 'rgba(26, 34, 48, 0.55)',
            },
            dark: {
                'bg': '#10151D', 'cloth': '#0C1118', 'folio': '#1B2432', 'ink': '#DCE3EE', 'muted': '#93A0B5',
                'line': 'rgba(220, 227, 238, 0.3)', 'ctl': 'rgba(220, 227, 238, 0.5)',
                'rubric': '#D6AE55', 'verdigris': '#7FB3C4', 'ochre': '#D4A94A',
                'btn-gilt': '#8A6C22', 'btn-hot': '#FFE9A8', 'btn-orn': '#8A6C22', 'btn-orn-hi': '#75591A',
                'btn-ink-hi': '#EEF2F8', 'btn-press': '#B8C2D3', 'btn-rub-press': '#8A6A1E', 'btn-rub-press-fg': '#F4EFE0',
                'cx-bar': '#080B10', 'cx-bar-text': '#DCE3EE', 'cx-bar-accent': '#D6AE55',
                'cx-bar-line': 'rgba(220, 227, 238, 0.2)', 'cx-bar-fill': '#1B2432',
                'bk-dye-ground': '#10151D', 'bk-tool': '#DCE3EE', 'bk-paper': '#161D29',
            },
        },
        {
            id: 'moss-vellum', name: 'Moss & vellum',
            note: 'Greener: mossy surfaces, vellum paper, clay accent.',
            light: {
                'bg': '#EEF0E2', 'cloth': '#EEF0E2', 'folio': '#DFE4CE', 'ink': '#1F2A1C', 'muted': '#566349',
                'line': 'rgba(31, 42, 28, 0.4)', 'ctl': 'rgba(31, 42, 28, 0.64)',
                'rubric': '#7A3B22', 'verdigris': '#2F6B3C', 'ochre': '#7A5A12',
                'btn-gilt': '#8E8A2A', 'btn-hot': '#F6F6D0', 'btn-orn': '#C9CC7A', 'btn-orn-hi': '#D9DC92',
                'btn-ink-hi': '#33432F', 'btn-press': '#0C120A', 'btn-rub-press': '#5C2B17', 'btn-rub-press-fg': '#EEF0E2',
                'shadow': 'rgba(31, 42, 28, 0.24)', 'scrim': 'rgba(31, 42, 28, 0.55)',
            },
            dark: {
                'bg': '#11160F', 'cloth': '#0D120B', 'folio': '#1E281B', 'ink': '#DDE6CC', 'muted': '#9AA888',
                'line': 'rgba(221, 230, 204, 0.3)', 'ctl': 'rgba(221, 230, 204, 0.5)',
                'rubric': '#D98A5C', 'verdigris': '#8CC28F', 'ochre': '#CFB052',
                'btn-gilt': '#6E7418', 'btn-hot': '#EEF0A0', 'btn-orn': '#6E7418', 'btn-orn-hi': '#5C6112',
                'btn-ink-hi': '#F1F5E4', 'btn-press': '#C3CFA9', 'btn-rub-press': '#8A4426', 'btn-rub-press-fg': '#F1F5E4',
                'cx-bar': '#090D08', 'cx-bar-text': '#DDE6CC', 'cx-bar-accent': '#D98A5C',
                'cx-bar-line': 'rgba(221, 230, 204, 0.2)', 'cx-bar-fill': '#1E281B',
                'bk-dye-ground': '#11160F', 'bk-tool': '#DDE6CC', 'bk-paper': '#171E14',
            },
        },
        {
            // From Michal's screenshot of cloth rolls: navy, olive, beige, terracotta, charcoal.
            id: 'tailors-cloth', name: "Tailor's cloth",
            note: 'Navy, olive, beige, terracotta, charcoal: beige paper by day, navy night, terracotta accent.',
            light: {
                'bg': '#EFE6D8', 'cloth': '#EFE6D8', 'folio': '#E2D3BE', 'ink': '#141B2B', 'muted': '#5A554F',
                'line': 'rgba(20, 27, 43, 0.4)', 'ctl': 'rgba(20, 27, 43, 0.64)',
                'rubric': '#9A3B1E', 'verdigris': '#545030', 'ochre': '#7A5A36',
                'btn-gilt': '#A8805A', 'btn-hot': '#F7E9D2', 'btn-orn': '#CBAB8A', 'btn-orn-hi': '#DCC09E',
                'btn-ink-hi': '#1F3050', 'btn-press': '#0D1424', 'btn-rub-press': '#813419', 'btn-rub-press-fg': '#EFE6D8',
                'shadow': 'rgba(13, 20, 36, 0.24)', 'scrim': 'rgba(13, 20, 36, 0.55)',
                'logo-glow': '#A54424', 'logo-ember': '#C0562E', 'logo-edge': '#B48A62',
                'bk-dye-1': '#1F3050', 'bk-dye-2': '#68603B', 'bk-dye-3': '#813419', 'bk-dye-4': '#555354',
                'bk-dye-5': '#B48A62', 'bk-dye-6': '#3C371A', 'bk-dye-7': '#182034', 'bk-dye-8': '#5E2513',
                'bk-dye-ground': '#0D1424', 'bk-tool': '#EFE6D8', 'bk-paper': '#F6EFE3',
            },
            dark: {
                'bg': '#0D1424', 'cloth': '#0B1120', 'folio': '#182034', 'ink': '#E9DCC8', 'muted': '#A8998A',
                'line': 'rgba(233, 220, 200, 0.3)', 'ctl': 'rgba(233, 220, 200, 0.5)',
                'rubric': '#D9784F', 'verdigris': '#ABA476', 'ochre': '#CBAB8A',
                'btn-gilt': '#8A6A44', 'btn-hot': '#F3DDB8', 'btn-orn': '#8A6A44', 'btn-orn-hi': '#765A38',
                'btn-ink-hi': '#F4EADB', 'btn-press': '#CBAB8A', 'btn-rub-press': '#813419', 'btn-rub-press-fg': '#F4EADB',
                'shadow': 'rgba(0, 0, 0, 0.7)', 'scrim': 'rgba(5, 8, 16, 0.74)',
                'logo-glow': '#D9784F', 'logo-ember': '#E8834F', 'logo-edge': 'transparent',
                'cx-bar': '#080D18', 'cx-bar-text': '#E9DCC8', 'cx-bar-accent': '#D9784F',
                'cx-bar-line': 'rgba(233, 220, 200, 0.2)', 'cx-bar-fill': '#182034',
                'bk-dye-1': '#1F3050', 'bk-dye-2': '#68603B', 'bk-dye-3': '#813419', 'bk-dye-4': '#555354',
                'bk-dye-5': '#B48A62', 'bk-dye-6': '#3C371A', 'bk-dye-7': '#2A3A5C', 'bk-dye-8': '#5E2513',
                'bk-dye-ground': '#0D1424', 'bk-tool': '#E9DCC8', 'bk-paper': '#141B2B',
            },
        },
    ];

    // CSS for an override: every declaration is !important so it wins whatever the stylesheet order, and the
    // dark selectors (0,2,0+) outrank the light ones (0,1,0) among important declarations.
    window.waystonePaletteCss = function (light, dark) {
        const block = (map) => Object.keys(map || {})
            .filter((k) => /^[a-z0-9-]+$/i.test(k) && typeof map[k] === 'string' && map[k].trim() && !/[;{}<]/.test(map[k]))
            .map((k) => `--${k}: ${map[k].trim()} !important;`).join(' ');
        const sel = (root) => `${root}, ${root} .codex-page, ${root} .page-game`;
        const l = block(light), d = block(dark);
        let css = '';
        if (l) css += `${sel(':root')} { ${l} }\n`;
        if (d) {
            css += `@media (prefers-color-scheme: dark) { ${sel(':root:not([data-theme="light"])')} { ${d} } }\n`;
            css += `${sel(':root[data-theme="dark"]')} { ${d} }\n`;
        }
        return css;
    };
})();
