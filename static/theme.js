// Theme toggle (see STYLE_GUIDE.md, Colour). Loaded non-deferred in <head> so the saved theme
// applies before first paint; the header button is added once the DOM is ready.
(function () {
    const KEY = 'waystone-theme';
    const root = document.documentElement;

    try {
        const saved = localStorage.getItem(KEY);
        if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
    } catch (e) { /* storage unavailable: follow the system theme */ }

    // Palettes (STYLE_GUIDE.md, Colour and "Trying palettes"): the palettes in palettes.css are picked by
    // <html data-palette> (none = the default); a lab palette is an override in <head>. Both go in before first
    // paint (Turbo keeps <html>'s attributes and untracked head elements); palette-lab.js loads only when asked for
    // or while a palette other than the default is on.
    let palette = null;
    try {
        palette = JSON.parse(localStorage.getItem('waystone-palette') || 'null');
        if (palette && palette.css === undefined && /^[a-z0-9-]+$/.test(palette.id || '')) {
            root.dataset.palette = palette.id;
        } else if (palette && typeof palette.css === 'string') {
            const st = document.createElement('style');
            st.id = 'ws-palette';
            st.textContent = palette.css;
            document.head.appendChild(st);
        } else palette = null;
    } catch (e) { palette = null; }
    let labLoading = false;
    const loadLab = () => {
        if (labLoading || window.waystonePaletteLab) return;
        labLoading = true;
        const sc = document.createElement('script');
        sc.src = '/static/palette-lab.js?v=6';
        document.head.appendChild(sc);
    };
    let labWanted = !!palette;
    try {
        labWanted = labWanted || new URLSearchParams(location.search).has('palette')
            || localStorage.getItem('waystone-palette-lab') === '1';
    } catch (e) { /* storage unavailable */ }
    if (labWanted) loadLab();
    window.addEventListener('keydown', (e) => {
        if (e.altKey && e.shiftKey && e.code === 'KeyP') { window.waystoneLabAsked = true; loadLab(); }
    });

    // A Codices screen with side columns (/codices/c/..., /codices/p/...) has a full-width header band (styles.css);
    // until Alpine sets the screen class, cx-sides says so from the address, so the band doesn't flick out on load.
    const cxSides = (path) => root.classList.toggle('cx-sides', /^\/codices\/[cp]\/[^/]/.test(path));
    cxSides(location.pathname);
    document.addEventListener('turbo:visit', (e) => { try { cxSides(new URL(e.detail.url).pathname); } catch (err) { /* keep */ } });

    // The nav's Codices and Admin tabs and the header name depend on /auth/current-user. The last
    // answer is kept in localStorage and applied here, before first paint, so the tabs don't jump in
    // on every page; refreshHeaderAvatar corrects it. Cleared on the login page (another user may log in).
    const NAV_KEY = 'waystone-nav';
    const applyNav = (nav) => {
        root.classList.toggle('nav-codex', !!nav.codex);
        root.classList.toggle('nav-admin', !!nav.admin);
        // The header avatar's upload, drawn by styles.css over the first letter the page renders.
        const avatar = typeof nav.avatar === 'string' ? nav.avatar : '';
        root.classList.toggle('has-avatar', !!avatar);
        if (avatar) root.style.setProperty('--header-avatar', `url("${encodeURI(avatar)}")`);
        else root.style.removeProperty('--header-avatar');

        // The name and its letter, shown by styles.css until the page's Alpine fills the header in.
        const name = typeof nav.name === 'string' ? nav.name : '';
        const cssString = (text) => '"' + text.replace(/[\\"]/g, '\\$&').replace(/[\r\n]+/g, ' ') + '"';
        root.style.setProperty('--header-name', cssString(name));
        root.style.setProperty('--header-initial', cssString((name || '?').charAt(0).toUpperCase()));
    };
    try {
        if (location.pathname.startsWith('/login')) {
            localStorage.removeItem(NAV_KEY);
        } else {
            const nav = JSON.parse(localStorage.getItem(NAV_KEY) || 'null');
            if (nav && typeof nav === 'object') {
                applyNav(nav);
                // Pages start their displayName from this, so the header doesn't flash "User".
                if (typeof nav.name === 'string') window.waystoneCachedName = nav.name;
            }
        }
    } catch (e) { /* no cache: the tabs appear once the server answers */ }

    // Everything under the header stays hidden (styles.css, page-loading) until the page's first
    // requests have settled, then fades in at once instead of filling in piece by piece. "Settled"
    // is no fetch in flight for two frames after DOMContentLoaded (a page's init chains its fetches
    // in microtasks, so a gap between them never lasts a frame); a slow server shows the page's own
    // loading state after REVEAL_CAP ms. There is no lower bound: a page whose data is in shows at
    // once, under the old page's fade-out. Off under reduced motion and on the login pages.
    const REVEAL_CAP = 900;
    // How long page-reveal stays on: the longest animation (Home's last section rising) must finish first.
    const REVEAL_PLAY = 1300;
    if (!location.pathname.startsWith('/login')
        && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        root.classList.add('page-loading');
        // gen tells one page's reveal from the next when Turbo swaps the body (waystoneRevealAgain).
        let gen = 0;
        let inflight = 0;
        let domReady = false;
        let revealed = false;
        const reveal = (g) => {
            if (g !== gen || revealed) return;
            revealed = true;
            root.classList.remove('page-loading');
            root.classList.add('page-reveal');
            setTimeout(() => { if (g === gen) root.classList.remove('page-reveal'); }, REVEAL_PLAY);
        };
        const check = () => {
            if (revealed || !domReady || inflight > 0) return;
            const g = gen;
            requestAnimationFrame(() => requestAnimationFrame(() => {
                if (inflight === 0) reveal(g);
            }));
        };
        const realFetch = window.fetch;
        window.fetch = function (...args) {
            const req = realFetch.apply(this, args);
            if (!revealed) {
                const g = gen;
                inflight++;
                const done = () => { if (g !== gen) return; inflight--; check(); };
                req.then(done, done);
            }
            return req;
        };
        document.addEventListener('DOMContentLoaded', () => {
            domReady = true;
            check();
        });
        setTimeout(() => reveal(0), REVEAL_CAP);
        // Turbo spike (turbo-glue.js): hide the new body's content again and reveal it once its data is in.
        window.waystoneRevealAgain = () => {
            const g = ++gen;
            revealed = false;
            inflight = 0;
            domReady = true;
            root.classList.remove('page-reveal');
            root.classList.add('page-loading');
            setTimeout(() => reveal(g), REVEAL_CAP);
            check();
        };

        // Browsers without cross-document view transitions (Firefox for now) get the same leave in
        // JS: a plain left click on a link to another page of the app moves the tab underline at
        // once, fades the content out (page-leaving, styles.css) and only then navigates. Runs on
        // window, after every other click handler, so links the page handles itself are left alone.
        // Not where Turbo Drive runs: Turbo listens on window too and re-adds its listener on every
        // click so it runs last, so this one would cancel the click first and turn every visit into a
        // full document load (turbo-glue.js handles the leave there).
        if (!('CSSViewTransitionRule' in window)) {
            const LEAVE_MS = 200; // the fade-out in styles.css
            let movedFrom = null;
            window.addEventListener('click', (event) => {
                if (window.Turbo?.session?.drive || event.defaultPrevented || event.button !== 0
                    || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
                if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
                const url = new URL(link.href, location.href);
                if (url.origin !== location.origin || /^\/(api|auth|static|files)\//.test(url.pathname)) return;
                if (url.pathname === location.pathname && url.search === location.search) return; // same page or #hash
                if (!document.querySelector('.header')) return;
                event.preventDefault();
                if (link.classList.contains('nav-item')) {
                    movedFrom = document.querySelector('.nav-bar .nav-item.active');
                    const from = movedFrom?.querySelector('.nav-ink')?.getBoundingClientRect();
                    movedFrom?.classList.remove('active');
                    link.classList.add('active');
                    // Slide the mark across: start the new tab's ink where the old one was.
                    const ink = link.querySelector('.nav-ink');
                    const to = ink?.getBoundingClientRect();
                    if (from && to && to.width) {
                        ink.animate([
                            { transformOrigin: 'left', transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` },
                            { transformOrigin: 'left', transform: 'none' },
                        ], { duration: LEAVE_MS, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
                    }
                }
                root.classList.add('page-leaving');
                setTimeout(() => location.assign(url.href), LEAVE_MS);
            });
            // Back to this page from the history cache: show it as it was.
            window.addEventListener('pageshow', (event) => {
                if (!event.persisted) return;
                root.classList.remove('page-leaving');
                if (movedFrom) {
                    document.querySelector('.nav-bar .nav-item.active')?.classList.remove('active');
                    movedFrom.classList.add('active');
                    movedFrom = null;
                }
            });
        }
    }

    // Navigation from code: a Turbo visit where Turbo Drive runs (turbo-glue.js), else a normal load.
    window.waystoneGo = (url) => {
        if (window.Turbo && window.Turbo.session.drive) window.Turbo.visit(url);
        else window.location.assign(url);
    };

    const isDark = () => root.dataset.theme
        ? root.dataset.theme === 'dark'
        : window.matchMedia('(prefers-color-scheme: dark)').matches;

    // One SVG for both icons: data-icon on the button drives the morph in styles.css.
    const ICON = '<svg viewBox="0 0 24 24" width="1.25rem" height="1.25rem" aria-hidden="true" focusable="false">'
        + '<defs><mask id="tt-mask"><rect x="-4" y="-4" width="32" height="32" fill="#fff"/><circle class="tt-cut" cx="12" cy="12" r="7" fill="#000"/></mask></defs>'
        + '<g class="tt-spin"><g class="tt-rays"><g class="tt-rays-loop" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">'
        + '<path d="M12 2.2v2.6M12 19.2v2.6M2.2 12h2.6M19.2 12h2.6M5.1 5.1l1.8 1.8M17.1 17.1l1.8 1.8M5.1 18.9l1.8-1.8M17.1 6.9l1.8-1.8"/></g></g>'
        + '<circle class="tt-core" cx="12" cy="12" r="8" fill="currentColor" mask="url(#tt-mask)"/></g>'
        + '<g class="tt-stars" fill="currentColor"><circle class="tt-star" cx="19" cy="4.5" r="1"/><circle class="tt-star" cx="21.5" cy="10" r=".7"/><circle class="tt-star" cx="14.5" cy="3" r=".6"/></g></svg>';

    // Theme switch as dusk or dawn: the new theme spreads from the toggle as a circle with a feathered edge
    // (a view transition animating ::view-transition-new(root), see styles.css). Instant without view
    // transitions or with reduced motion.
    const SWITCH_MS = 850;
    const FEATHER = 140;
    const EASE = 'cubic-bezier(.45,0,.3,1)';
    const MASK_STEPS = 60;
    const switchTheme = (btn, next, apply) => {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!document.startViewTransition || reduce) { apply(); return; }
        const rect = btn.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + FEATHER;
        root.classList.add('theme-switching');
        // Light at dawn, a shadow at dusk, riding the edge; kept live above the snapshots, gone afterwards.
        const veil = document.createElement('div');
        veil.className = 'theme-veil';
        const tint = next === 'dark' ? 'rgba(0,0,0,.35)' : 'rgba(246,196,107,.55)';
        veil.style.background = 'radial-gradient(circle at ' + x + 'px ' + y + 'px, transparent calc(var(--r) - 150px), '
            + tint + ' calc(var(--r) - 60px), transparent var(--r))';
        veil.style.opacity = '0';
        document.body.appendChild(veil);
        const transition = document.startViewTransition(apply);
        transition.ready.then(() => {
            veil.style.opacity = '1';
            const anim = veil.animate([{ '--r': '0px' }, { '--r': end + 'px' }], { duration: SWITCH_MS, easing: EASE });
            // The circle itself: stepped mask keyframes, not a var(--r) mask animated in CSS, because Firefox
            // doesn't re-read var() inside the mask image of a view-transition pseudo while --r animates.
            const at = 'circle at ' + x + 'px ' + y + 'px, ';
            const frames = [];
            for (let i = 0; i <= MASK_STEPS; i++) {
                const r = (end * i) / MASK_STEPS;
                const mask = 'radial-gradient(' + at + '#000 ' + (r - FEATHER) + 'px, transparent ' + r + 'px)';
                frames.push({ maskImage: mask, webkitMaskImage: mask });
            }
            root.animate(frames, { duration: SWITCH_MS, easing: EASE, fill: 'both', pseudoElement: '::view-transition-new(root)' });
            anim.onfinish = () => { veil.style.opacity = '0'; };
        }).catch(() => { /* skipped */ });
        transition.finished.finally(() => {
            root.classList.remove('theme-switching');
            veil.remove();
        });
    };

    // The header's user menu is a native <details>: close it on an outside click or Escape.
    document.addEventListener('click', (event) => {
        document.querySelectorAll('details.user-menu[open]').forEach((menu) => {
            if (!menu.contains(event.target)) menu.removeAttribute('open');
        });
    });
    document.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape') return;
        document.querySelectorAll('details.user-menu[open]').forEach((menu) => {
            menu.removeAttribute('open');
            menu.querySelector('summary')?.focus();
        });
    });

    // Refreshes the nav cache, the Codices/Admin tabs and the header avatar from the server.
    // Failures keep what is shown.
    window.refreshHeaderAvatar = async function () {
        const avatars = document.querySelectorAll('.user-menu-avatar');
        const codexLinks = document.querySelectorAll('[data-codex]');
        const adminLinks = document.querySelectorAll('[data-admin]');
        if (avatars.length === 0 && codexLinks.length === 0 && adminLinks.length === 0) return;
        try {
            const response = await fetch('/auth/current-user');
            if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) return;
            const user = await response.json();
            const nav = {
                codex: !!user.codex_access,
                admin: (user.roles || []).includes('admin'),
                name: user.display_name || user.username || '',
                avatar: user.avatar_url || '',
            };
            applyNav(nav);
            try { localStorage.setItem(NAV_KEY, JSON.stringify(nav)); } catch (e) { /* not cached */ }
            window.dispatchEvent(new CustomEvent('waystone:user', { detail: nav }));
            // Codex links start hidden and show only when the server allows it (the See Codices right, or admin).
            codexLinks.forEach((el) => { el.hidden = !nav.codex; });
            adminLinks.forEach((el) => { el.hidden = !nav.admin; });
        } catch (e) { /* keep what is shown */ }
    };

    document.addEventListener('DOMContentLoaded', () => {
        window.refreshHeaderAvatar();
        const header = document.querySelector('.header-right');
        if (!header) return;

        if (header.querySelector('.theme-toggle')) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-toggle';
        btn.innerHTML = ICON;

        // Shows the theme you would switch to: sun while dark, moon while light. Set before the button is
        // in the page, so the first paint plays no morph.
        const render = () => {
            const dark = isDark();
            btn.dataset.icon = dark ? 'sun' : 'moon';
            const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
            btn.setAttribute('aria-label', label);
            btn.title = label;
        };

        btn.addEventListener('click', () => {
            const next = isDark() ? 'light' : 'dark';
            switchTheme(btn, next, () => {
                root.dataset.theme = next;
                try { localStorage.setItem(KEY, next); } catch (e) { /* not persisted */ }
                render();
            });
        });

        render();
        header.prepend(btn);

        // Version footer: decorative, so any failure (e.g. 403 during a forced password change) is ignored.
        fetch('/api/version')
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (!data || !data.version) return;
                const p = document.createElement('p');
                p.className = 'app-version';
                p.textContent = data.version;
                document.body.appendChild(p);
            })
            .catch(() => { /* no version footer */ });
    });
})();

// Dialogs (STYLE_GUIDE.md, Modals). Every dialog of the app is a `.modal` toggled with `modal-open`
// (or an admin `.modal-overlay` shown with x-show), so one watcher gives them all the same keyboard
// behaviour: focus moves to the first field (or the safe default button) on open, Tab stays inside,
// Esc closes by pressing the dialog's own x, focus returns to the opener, and a dialog whose fields
// the user changed asks "Discard your changes?" before Esc, the x, the backdrop or Cancel closes it.
// A dialog with its own discard logic (or a draft of its own) carries `data-own-discard`.
(function () {
    const states = []; // the open dialogs, the one on top last
    let lastTrigger = null;

    const isOpen = (el) => el.isConnected
        && (el.classList.contains('modal') ? el.classList.contains('modal-open') : getComputedStyle(el).display !== 'none');
    const shown = (n) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden';
    const FOCUSABLE = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]';
    const focusables = (el) => [...el.querySelectorAll(FOCUSABLE)].filter((n) => !n.disabled && n.tabIndex >= 0 && shown(n));
    const top = () => {
        for (let i = states.length - 1; i >= 0; i--) {
            if (isOpen(states[i].el)) return states[i];
        }
        return null;
    };

    const serialize = (el) => [...el.querySelectorAll('input, select, textarea')]
        .filter((n) => !['hidden', 'file', 'button', 'submit'].includes(n.type))
        .map((n) => (n.type === 'checkbox' || n.type === 'radio' ? (n.checked ? '1' : '0') : n.value))
        .join('\u0001');
    const dirty = (s) => s.touched && !s.el.classList.contains('confirm-modal') && !s.el.hasAttribute('data-own-discard')
        && serialize(s.el) !== s.snap;

    const firstFocus = (el) => {
        const field = [...el.querySelectorAll('.modal-form input:not([type="hidden"]):not([type="file"]):not([type="button"]):not([type="submit"]), .modal-form select, .modal-form textarea')]
            .find((n) => !n.disabled && !n.readOnly && shown(n));
        if (field) return field;
        const btns = [...el.querySelectorAll('.modal-actions .btn, .card .btn')].filter((n) => !n.disabled && shown(n));
        return btns.find((n) => n.classList.contains('btn--action'))
            || [...btns].reverse().find((n) => !n.classList.contains('btn--danger'))
            || el.querySelector('.modal-close') || el;
    };
    const closeButton = (el) => {
        const x = el.querySelector('.modal-close');
        if (x) return x;
        return [...el.querySelectorAll('.btn')].find((n) => n.classList.contains('btn--action')) || null;
    };

    function opened(el) {
        const a = document.activeElement;
        const s = {
            el, touched: false, discardOK: false, snap: '',
            opener: a && a !== document.body && !el.contains(a) ? a : lastTrigger,
        };
        states.push(s);
        requestAnimationFrame(() => {
            if (!states.includes(s) || !isOpen(el)) return;
            s.snap = serialize(el);
            if (!el.contains(document.activeElement)) {
                const f = firstFocus(el);
                if (f === el) el.tabIndex = -1;
                f.focus({ preventScroll: true });
            }
        });
    }
    function closed(s) {
        states.splice(states.indexOf(s), 1);
        const a = document.activeElement;
        if (s.opener && s.opener.isConnected && (!a || a === document.body || s.el.contains(a))) s.opener.focus({ preventScroll: true });
    }
    function sync(el) {
        const s = states.find((x) => x.el === el);
        const open = isOpen(el);
        if (open && !s) opened(el);
        else if (!open && s) closed(s);
    }

    // The in-app "Discard your changes?" confirm: Yes (danger) on the left, No (action, focused) on the right.
    function askDiscard() {
        return new Promise((resolve) => {
            const m = document.createElement('div');
            m.id = 'discardModal';
            m.className = 'modal confirm-modal';
            m.setAttribute('role', 'dialog');
            m.setAttribute('aria-modal', 'true');
            m.setAttribute('aria-labelledby', 'discardModalTitle');
            m.innerHTML = '<div class="modal-content confirm-modal-content"><div class="modal-header">'
                + '<h2 id="discardModalTitle">Discard your changes?</h2>'
                + '<button type="button" class="modal-close" aria-label="Close">&times;</button></div>'
                + '<div class="modal-form"><p class="confirm-modal-message">What you changed in this dialog is not saved.</p>'
                + '<div class="modal-actions"><button type="button" class="btn btn--danger" data-yes>Yes</button>'
                + '<button type="button" class="btn btn--action" data-no>No</button></div></div></div>';
            const done = (result) => {
                if (!m.isConnected) return;
                m.classList.remove('modal-open');
                sync(m);
                setTimeout(() => m.remove());
                resolve(result);
            };
            m.addEventListener('click', (e) => {
                if (e.target.closest('[data-yes]')) done(true);
                else if (e.target === m || e.target.closest('[data-no], .modal-close')) done(false);
            });
            document.body.appendChild(m);
            m.classList.add('modal-open');
            sync(m);
        });
    }

    // Runs `act` (which presses the dialog's own close control) at once, or after the user agrees to drop changes.
    async function guardedClose(s, act) {
        if (s.discardOK || !dirty(s)) { act(); return; }
        if (!(await askDiscard()) || !states.includes(s)) return;
        s.discardOK = true;
        try { act(); } finally { s.discardOK = false; }
    }

    document.addEventListener('click', (e) => {
        const t = e.target;
        if (!(t instanceof Element)) return;
        const trigger = t.closest('button, a, summary, [tabindex]');
        if (trigger && !states.some((x) => x.el.contains(trigger))) lastTrigger = trigger;
        const s = top();
        if (!s || s.discardOK || !s.el.contains(t) || !dirty(s)) return;
        const cancel = t.closest('.modal-actions .btn--plain');
        const control = t.closest('.modal-close') || (cancel && cancel.textContent.trim() === 'Cancel' ? cancel : null)
            || (t === s.el && s.el.classList.contains('modal') ? s.el : null);
        if (!control) return;
        e.preventDefault();
        e.stopPropagation();
        guardedClose(s, () => control.click());
    }, true);

    document.addEventListener('input', (e) => {
        if (!e.isTrusted) return;
        const s = states.find((x) => x.el.contains(e.target));
        if (s) s.touched = true;
    }, true);
    document.addEventListener('change', (e) => {
        if (!e.isTrusted) return;
        const s = states.find((x) => x.el.contains(e.target));
        if (s) s.touched = true;
    }, true);

    // Bubbling, on the document, so a widget inside the dialog that uses Esc itself (a menu, a list) gets it first.
    document.addEventListener('keydown', (e) => {
        const s = top();
        if (!s) return;
        if (e.key === 'Tab') {
            const list = focusables(s.el);
            const a = document.activeElement;
            if (!list.length) { e.preventDefault(); return; }
            const edge = e.shiftKey ? list[0] : list[list.length - 1];
            if (!s.el.contains(a) || a === edge) {
                e.preventDefault();
                list[e.shiftKey ? list.length - 1 : 0].focus();
            }
        } else if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing) {
            const t = e.target;
            if (t instanceof Element && (t.matches('[aria-expanded="true"]') || t.closest('[role="listbox"]'))) return;
            const x = closeButton(s.el);
            if (!x) return;
            e.preventDefault();
            e.stopPropagation();
            guardedClose(s, () => x.click());
        }
    });

    new MutationObserver((records) => {
        for (const r of records) {
            const t = r.target;
            if (t.nodeType === 1 && t.matches('.modal, .modal-overlay')) sync(t);
        }
        for (const s of [...states]) if (!s.el.isConnected) closed(s);
    }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
})();

// Dates and times as the whole site writes them, whatever the browser's language: DD.MM.YYYY and the 24-hour clock
// (STYLE_GUIDE.md, Dates and times). v is a Date, a timestamp or a YYYY-MM-DD day; text that is no date comes back as it is.
// fmtDay's Go mirror is dayDate in api/dates.go.
function toDate(v) {
    const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
    return day ? new Date(+day[1], day[2] - 1, +day[3]) : new Date(v);
}
// "25.12.2026"
function fmtDate(v) {
    const d = toDate(v);
    if (isNaN(d)) return String(v ?? '');
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}
// "19:00"
function fmtTime(v) {
    const d = toDate(v);
    return isNaN(d) ? String(v ?? '') : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
// "25.12.2026 19:00"
function fmtStamp(v) {
    return isNaN(toDate(v)) ? String(v ?? '') : `${fmtDate(v)} ${fmtTime(v)}`;
}
// "Fri 25.12.2026", or "Friday 25.12.2026" with weekday 'long'
function fmtDay(v, weekday = 'short') {
    const d = toDate(v);
    return isNaN(d) ? String(v ?? '') : `${d.toLocaleDateString('en-US', { weekday })} ${fmtDate(d)}`;
}
