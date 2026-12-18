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
        'dye-pitch': 'var(--rubric)', 'dye-ongoing': 'var(--verdigris)', 'dye-hiatus': 'var(--ochre)', 'dye-finished': 'var(--muted)', 'dye-cancelled': 'var(--muted)',
        'bg': '#F2EAD8', 'cloth': '#FBF6EC', 'folio': '#E6DBC2', 'ink': '#2B241C', 'muted': '#6B5E4B',
        'desk': '#DCCDB0', 'surface': '#FBF6EC',
        'head': '#2F2219', 'head-ink': '#F2EAD8', 'head-muted': '#C8B693', 'head-accent': '#E8936C', 'head-rule': '#A97D1E',
        'dye-1': '#3358A8', 'dye-2': '#2A8A72', 'dye-3': '#C8901E', 'dye-4': '#6E8A22', 'dye-5': '#8A4A90', 'dye-6': '#1E7E98', 'dye-7': '#A8582A', 'dye-8': '#5A6AB8', 'dye-mix': '22%', 'dye-muted': '45%',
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
        'dye-pitch': 'var(--rubric)', 'dye-ongoing': '#4E9A72', 'dye-hiatus': 'var(--ochre)', 'dye-finished': 'var(--muted)', 'dye-cancelled': 'var(--muted)',
        'bg': '#16120E', 'cloth': '#221414', 'folio': '#2A231B', 'ink': '#E8DCC4', 'muted': '#A8997F',
        'desk': '#0B0907', 'surface': '#1F1913',
        'head': '#2A1D14', 'head-ink': '#E8DCC4', 'head-muted': '#B5A486', 'head-accent': '#E08A6A', 'head-rule': '#8C6516',
        'dye-1': '#3358A8', 'dye-2': '#2A8A72', 'dye-3': '#9A7020', 'dye-4': '#5E7A1E', 'dye-5': '#8A4A90', 'dye-6': '#1E7E98', 'dye-7': '#A8582A', 'dye-8': '#5A6AB8', 'dye-mix': '20%', 'dye-muted': '35%',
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
        { name: 'Surfaces', tokens: ['bg', 'desk', 'surface', 'cloth', 'folio', 'backdrop'] },
        { name: 'Header band', tokens: ['head', 'head-ink', 'head-muted', 'head-accent', 'head-rule'] },
        { name: 'Game dyes', tokens: ['dye-pitch', 'dye-ongoing', 'dye-hiatus', 'dye-finished', 'dye-cancelled', 'dye-1', 'dye-2', 'dye-3', 'dye-4', 'dye-5', 'dye-6', 'dye-7', 'dye-8', 'dye-mix', 'dye-muted', 'state-mix', 'who-mix', 'codex-mix'] },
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
                'bg': '#EDEFF2', 'cloth': '#F8F9FB', 'folio': '#DAE0E8', 'ink': '#1A2230', 'muted': '#52607A',
                'desk': '#D3D9E2', 'surface': '#F8F9FB',
                'head': '#1B2432', 'head-ink': '#EDEFF2', 'head-muted': '#AEB8C7', 'head-accent': '#D6AE55', 'head-rule': '#9A7A2E',
                'line': 'rgba(26, 34, 48, 0.4)', 'ctl': 'rgba(26, 34, 48, 0.64)',
                'rubric': '#7F5B10', 'verdigris': '#2F5F6B', 'ochre': '#7A5A12',
                'btn-gilt': '#9A7A2E', 'btn-hot': '#FFF3CC', 'btn-orn': '#D2B56A', 'btn-orn-hi': '#E3C985',
                'btn-ink-hi': '#2A3548', 'btn-press': '#0B0F16', 'btn-rub-press': '#5E430C', 'btn-rub-press-fg': '#F4EFE0',
                'shadow': 'rgba(26, 34, 48, 0.24)', 'scrim': 'rgba(26, 34, 48, 0.55)',
            },
            dark: {
                'bg': '#10151D', 'cloth': '#182030', 'folio': '#1B2432', 'ink': '#DCE3EE', 'muted': '#93A0B5',
                'desk': '#080B10', 'surface': '#182030',
                'head': '#1B2432', 'head-ink': '#DCE3EE', 'head-muted': '#9AA6B8', 'head-accent': '#D6AE55', 'head-rule': '#8A6C22',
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
                'bg': '#EEF0E2', 'cloth': '#F7F8EF', 'folio': '#DFE4CE', 'ink': '#1F2A1C', 'muted': '#566349',
                'desk': '#CDD3BA', 'surface': '#F7F8EF',
                'head': '#26331F', 'head-ink': '#EEF0E2', 'head-muted': '#B7C2A3', 'head-accent': '#E0A070', 'head-rule': '#8E8A2A',
                'line': 'rgba(31, 42, 28, 0.4)', 'ctl': 'rgba(31, 42, 28, 0.64)',
                'rubric': '#7A3B22', 'verdigris': '#2F6B3C', 'ochre': '#7A5A12',
                'btn-gilt': '#8E8A2A', 'btn-hot': '#F6F6D0', 'btn-orn': '#C9CC7A', 'btn-orn-hi': '#D9DC92',
                'btn-ink-hi': '#33432F', 'btn-press': '#0C120A', 'btn-rub-press': '#5C2B17', 'btn-rub-press-fg': '#EEF0E2',
                'shadow': 'rgba(31, 42, 28, 0.24)', 'scrim': 'rgba(31, 42, 28, 0.55)',
            },
            dark: {
                'bg': '#11160F', 'cloth': '#1A2117', 'folio': '#1E281B', 'ink': '#DDE6CC', 'muted': '#9AA888',
                'desk': '#090C08', 'surface': '#1A2117',
                'head': '#1E281B', 'head-ink': '#DDE6CC', 'head-muted': '#9AA888', 'head-accent': '#D98A5C', 'head-rule': '#6E7418',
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
                'bg': '#EFE6D8', 'cloth': '#F8F3EA', 'folio': '#E2D3BE', 'ink': '#141B2B', 'muted': '#5A554F',
                'desk': '#C9B79E', 'surface': '#F8F3EA',
                'head': '#1F3050', 'head-ink': '#EFE6D8', 'head-muted': '#B9C0CE', 'head-accent': '#E39A74', 'head-rule': '#B48A62',
                'dye-1': '#1F3050', 'dye-2': '#68603B', 'dye-3': '#B48A62', 'dye-4': '#A54424', 'dye-5': '#555354', 'dye-6': '#2A3A5C', 'dye-7': '#813419', 'dye-8': '#3C371A', 'dye-mix': '20%', 'dye-muted': '45%',
                'line': 'rgba(20, 27, 43, 0.4)', 'ctl': 'rgba(20, 27, 43, 0.64)',
                'rubric': '#9A3B1E', 'verdigris': '#2A6630', 'ochre': '#7A5A36',
                'btn-gilt': '#A8805A', 'btn-hot': '#F7E9D2', 'btn-orn': '#CBAB8A', 'btn-orn-hi': '#DCC09E',
                'btn-ink-hi': '#1F3050', 'btn-press': '#0D1424', 'btn-rub-press': '#813419', 'btn-rub-press-fg': '#EFE6D8',
                'shadow': 'rgba(13, 20, 36, 0.24)', 'scrim': 'rgba(13, 20, 36, 0.55)',
                'logo-glow': '#A54424', 'logo-ember': '#C0562E', 'logo-edge': '#B48A62',
                'bk-dye-1': '#1F3050', 'bk-dye-2': '#68603B', 'bk-dye-3': '#813419', 'bk-dye-4': '#555354',
                'bk-dye-5': '#B48A62', 'bk-dye-6': '#3C371A', 'bk-dye-7': '#182034', 'bk-dye-8': '#5E2513',
                'bk-dye-ground': '#0D1424', 'bk-tool': '#EFE6D8', 'bk-paper': '#F6EFE3',
            },
            dark: {
                'bg': '#0D1424', 'cloth': '#1F1E14', 'folio': '#182034', 'ink': '#E9DCC8', 'muted': '#A8998A',
                'desk': '#070B15', 'surface': '#152038',
                'head': '#1F3050', 'head-ink': '#E9DCC8', 'head-muted': '#A9B3C7', 'head-accent': '#E39A74', 'head-rule': '#8A6A44',
                'dye-1': '#2A4270', 'dye-2': '#68603B', 'dye-3': '#9A7650', 'dye-4': '#A54424', 'dye-5': '#555354', 'dye-6': '#3A4E78', 'dye-7': '#813419', 'dye-8': '#5A5228', 'dye-mix': '22%', 'dye-muted': '35%',
                'line': 'rgba(233, 220, 200, 0.3)', 'ctl': 'rgba(233, 220, 200, 0.5)',
                'rubric': '#D9784F', 'verdigris': '#94C072', 'ochre': '#CBAB8A',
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
        {
            // Same screenshot, no beige: neutral grey paper and charcoal night.
            id: 'charcoal-terracotta', name: 'Charcoal & terracotta',
            note: 'Neutral grey paper, charcoal night, terracotta accent, silver instead of gilt.',
            light: {
                'bg': '#ECEBE9', 'cloth': '#F7F6F4', 'folio': '#DEDCD9', 'ink': '#1C1C1C', 'muted': '#55534F',
                'desk': '#CFCDCA', 'surface': '#F7F6F4',
                'head': '#813419', 'head-ink': '#F7EEE8', 'head-muted': '#E3C2B2', 'head-accent': '#FFD2B8', 'head-rule': '#3B3A39',
                'line': 'rgba(28, 28, 28, 0.4)', 'ctl': 'rgba(28, 28, 28, 0.64)',
                'rubric': '#A0401F', 'verdigris': '#4F5A3A', 'ochre': '#6E5A3E',
                'btn-gilt': '#7A7774', 'btn-hot': '#FFFFFF', 'btn-orn': '#B9B6B2', 'btn-orn-hi': '#CFCCC8',
                'btn-ink-hi': '#353535', 'btn-press': '#111111', 'btn-rub-press': '#813419', 'btn-rub-press-fg': '#ECEBE9',
                'shadow': 'rgba(20, 20, 20, 0.24)', 'scrim': 'rgba(20, 20, 20, 0.55)',
                'logo-glow': '#A54424', 'logo-ember': '#C0562E', 'logo-edge': '#8E8A86',
                'bk-dye-1': '#353535', 'bk-dye-2': '#555354', 'bk-dye-3': '#813419', 'bk-dye-4': '#1F3050',
                'bk-dye-5': '#68603B', 'bk-dye-6': '#5E2513', 'bk-dye-7': '#2A2A2A', 'bk-dye-8': '#8E8A86',
                'bk-dye-ground': '#1A1A1A', 'bk-tool': '#ECEBE9', 'bk-paper': '#F5F4F2',
            },
            dark: {
                'bg': '#1A1A1A', 'cloth': '#2A1C17', 'folio': '#2A2A2A', 'ink': '#E6E3DF', 'muted': '#A19D98',
                'desk': '#0E0E0E', 'surface': '#242424',
                'head': '#3A1A10', 'head-ink': '#F0E6DE', 'head-muted': '#D0B5A6', 'head-accent': '#F2A07A', 'head-rule': '#A54424',
                'line': 'rgba(230, 227, 223, 0.3)', 'ctl': 'rgba(230, 227, 223, 0.5)',
                'rubric': '#E07B55', 'verdigris': '#A9A57E', 'ochre': '#C9B49A',
                'btn-gilt': '#6A6764', 'btn-hot': '#F2EEE8', 'btn-orn': '#6A6764', 'btn-orn-hi': '#5A5754',
                'btn-ink-hi': '#F4F1EC', 'btn-press': '#CFCAC3', 'btn-rub-press': '#813419', 'btn-rub-press-fg': '#F4F1EC',
                'shadow': 'rgba(0, 0, 0, 0.7)', 'scrim': 'rgba(0, 0, 0, 0.74)',
                'logo-glow': '#E07B55', 'logo-ember': '#F08A5A', 'logo-edge': 'transparent',
                'cx-bar': '#0F0F0F', 'cx-bar-text': '#E6E3DF', 'cx-bar-accent': '#E07B55',
                'cx-bar-line': 'rgba(230, 227, 223, 0.2)', 'cx-bar-fill': '#2A2A2A',
                'bk-dye-1': '#353535', 'bk-dye-2': '#555354', 'bk-dye-3': '#813419', 'bk-dye-4': '#1F3050',
                'bk-dye-5': '#68603B', 'bk-dye-6': '#5E2513', 'bk-dye-7': '#3A3A3A', 'bk-dye-8': '#8E8A86',
                'bk-dye-ground': '#1A1A1A', 'bk-tool': '#E6E3DF', 'bk-paper': '#222222',
            },
        },
        {
            // Same screenshot, olive dominant: sage paper by day, olive drab at night.
            id: 'olive-drab', name: 'Olive drab',
            note: 'Olive everywhere: sage paper by day, deep olive at night, terracotta accent.',
            light: {
                'bg': '#E2E1CF', 'cloth': '#EFEEE1', 'folio': '#D0CEB4', 'ink': '#1E1D10', 'muted': '#4F4C33',
                'desk': '#C9C7AE', 'surface': '#EFEEE1',
                'head': '#3C371A', 'head-ink': '#EEEAD2', 'head-muted': '#C3BD95', 'head-accent': '#E8A47A', 'head-rule': '#8A7F4A',
                'line': 'rgba(30, 29, 16, 0.4)', 'ctl': 'rgba(30, 29, 16, 0.64)',
                'rubric': '#8E3A1C', 'verdigris': '#45542A', 'ochre': '#655328',
                'btn-gilt': '#8A7F4A', 'btn-hot': '#F5F1D6', 'btn-orn': '#B8AE7A', 'btn-orn-hi': '#CABF8C',
                'btn-ink-hi': '#3C371A', 'btn-press': '#14130A', 'btn-rub-press': '#6E2A14', 'btn-rub-press-fg': '#E2E1CF',
                'shadow': 'rgba(30, 29, 16, 0.24)', 'scrim': 'rgba(30, 29, 16, 0.55)',
                'logo-glow': '#8E3A1C', 'logo-ember': '#B8502A', 'logo-edge': '#8A7F4A',
                'bk-dye-1': '#3C371A', 'bk-dye-2': '#68603B', 'bk-dye-3': '#813419', 'bk-dye-4': '#4F5B42',
                'bk-dye-5': '#8A7F4A', 'bk-dye-6': '#1F3050', 'bk-dye-7': '#555354', 'bk-dye-8': '#5E2513',
                'bk-dye-ground': '#1C1B10', 'bk-tool': '#E2E1CF', 'bk-paper': '#ECEBDC',
            },
            dark: {
                'bg': '#1E1D11', 'cloth': '#2A2818', 'folio': '#312F1F', 'ink': '#E8E3CC', 'muted': '#A8A386',
                'desk': '#0F0E07', 'surface': '#2A2818',
                'head': '#3C371A', 'head-ink': '#E8E3CC', 'head-muted': '#BDB68E', 'head-accent': '#EE9A70', 'head-rule': '#6B6236',
                'line': 'rgba(232, 227, 204, 0.3)', 'ctl': 'rgba(232, 227, 204, 0.5)',
                'rubric': '#E0845A', 'verdigris': '#B5AE78', 'ochre': '#D4BC86',
                'btn-gilt': '#6B6236', 'btn-hot': '#EDE3B0', 'btn-orn': '#6B6236', 'btn-orn-hi': '#5A522C',
                'btn-ink-hi': '#F4F0DC', 'btn-press': '#C9C29C', 'btn-rub-press': '#813419', 'btn-rub-press-fg': '#F4F0DC',
                'shadow': 'rgba(0, 0, 0, 0.7)', 'scrim': 'rgba(10, 10, 4, 0.74)',
                'logo-glow': '#D9784F', 'logo-ember': '#E8834F', 'logo-edge': 'transparent',
                'cx-bar': '#121108', 'cx-bar-text': '#E8E3CC', 'cx-bar-accent': '#D9784F',
                'cx-bar-line': 'rgba(232, 227, 204, 0.2)', 'cx-bar-fill': '#312F1F',
                'bk-dye-1': '#3C371A', 'bk-dye-2': '#68603B', 'bk-dye-3': '#813419', 'bk-dye-4': '#4F5B42',
                'bk-dye-5': '#8A7F4A', 'bk-dye-6': '#1F3050', 'bk-dye-7': '#555354', 'bk-dye-8': '#5E2513',
                'bk-dye-ground': '#1E1D11', 'bk-tool': '#E8E3CC', 'bk-paper': '#25240F',
            },
        },
        {
            // Same screenshot, crisp: near-white paper, navy ink and brass, terracotta for "you".
            id: 'navy-brass', name: 'Navy & brass',
            note: 'Near-white paper, navy ink and buttons, beige as brass; navy night.',
            light: {
                'bg': '#F7F7F4', 'cloth': '#FFFFFF', 'folio': '#E9EBEF', 'ink': '#0D1424', 'muted': '#4A5468',
                'desk': '#DDE2EA', 'surface': '#FFFFFF',
                'head': '#1F3050', 'head-ink': '#F7F7F4', 'head-muted': '#B9C3D6', 'head-accent': '#E8A07A', 'head-rule': '#B48A62',
                'line': 'rgba(13, 20, 36, 0.35)', 'ctl': 'rgba(13, 20, 36, 0.6)',
                'rubric': '#A54424', 'verdigris': '#1F3050', 'ochre': '#7A5A36',
                'btn-gilt': '#B48A62', 'btn-hot': '#FBEFDF', 'btn-orn': '#CBAB8A', 'btn-orn-hi': '#DCC09E',
                'btn-ink-hi': '#1F3050', 'btn-press': '#0D1424', 'btn-rub-press': '#813419', 'btn-rub-press-fg': '#F7F7F4',
                'shadow': 'rgba(13, 20, 36, 0.2)', 'scrim': 'rgba(13, 20, 36, 0.55)',
                'logo-glow': '#1F3050', 'logo-ember': '#A54424', 'logo-edge': '#B48A62',
                'bk-dye-1': '#1F3050', 'bk-dye-2': '#182034', 'bk-dye-3': '#813419', 'bk-dye-4': '#2A3A5C',
                'bk-dye-5': '#B48A62', 'bk-dye-6': '#3C371A', 'bk-dye-7': '#0D1424', 'bk-dye-8': '#555354',
                'bk-dye-ground': '#0D1424', 'bk-tool': '#F7F7F4', 'bk-paper': '#FFFFFF',
            },
            dark: {
                'bg': '#0F1A30', 'cloth': '#172440', 'folio': '#1C2A46', 'ink': '#EEF0F4', 'muted': '#A3ADC2',
                'desk': '#08101F', 'surface': '#172440',
                'head': '#1F3050', 'head-ink': '#EEF0F4', 'head-muted': '#A9B6CF', 'head-accent': '#E8A07A', 'head-rule': '#9A7650',
                'line': 'rgba(238, 240, 244, 0.28)', 'ctl': 'rgba(238, 240, 244, 0.5)',
                'rubric': '#E08A62', 'verdigris': '#9FB4D8', 'ochre': '#CBAB8A',
                'btn-gilt': '#9A7650', 'btn-hot': '#FBE6C4', 'btn-orn': '#9A7650', 'btn-orn-hi': '#866642',
                'btn-ink-hi': '#FFFFFF', 'btn-press': '#CBAB8A', 'btn-rub-press': '#813419', 'btn-rub-press-fg': '#FFFFFF',
                'shadow': 'rgba(0, 0, 0, 0.7)', 'scrim': 'rgba(4, 8, 18, 0.74)',
                'logo-glow': '#CBAB8A', 'logo-ember': '#E08A62', 'logo-edge': 'transparent',
                'cx-bar': '#08101F', 'cx-bar-text': '#EEF0F4', 'cx-bar-accent': '#E08A62',
                'cx-bar-line': 'rgba(238, 240, 244, 0.2)', 'cx-bar-fill': '#1C2A46',
                'bk-dye-1': '#1F3050', 'bk-dye-2': '#2A3A5C', 'bk-dye-3': '#813419', 'bk-dye-4': '#3C4761',
                'bk-dye-5': '#B48A62', 'bk-dye-6': '#3C371A', 'bk-dye-7': '#182034', 'bk-dye-8': '#555354',
                'bk-dye-ground': '#0F1A30', 'bk-tool': '#EEF0F4', 'bk-paper': '#131F38',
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
