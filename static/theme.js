// Theme toggle (see STYLE_GUIDE.md, Colour). Loaded non-deferred in <head> so the saved theme
// applies before first paint; the header button is added once the DOM is ready.
(function () {
    const KEY = 'waystone-theme';
    const root = document.documentElement;

    try {
        const saved = localStorage.getItem(KEY);
        if (saved === 'light' || saved === 'dark') root.dataset.theme = saved;
    } catch (e) { /* storage unavailable: follow the system theme */ }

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
    // loading state after REVEAL_CAP ms. Never before REVEAL_MIN ms, so the fade-in can be seen and
    // doesn't run under the cross-fade from the previous page. Off under reduced motion and on the
    // login pages.
    const REVEAL_MIN = 200; // the old page's fade-out (styles.css, vt-fade-out)
    const REVEAL_CAP = 900;
    let loadStart = performance.now();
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
            const wait = REVEAL_MIN - (performance.now() - loadStart);
            if (wait > 0) {
                setTimeout(() => reveal(g), wait);
                return;
            }
            revealed = true;
            root.classList.remove('page-loading');
            root.classList.add('page-reveal');
            setTimeout(() => { if (g === gen) root.classList.remove('page-reveal'); }, 400);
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
            loadStart = performance.now();
            root.classList.remove('page-reveal');
            root.classList.add('page-loading');
            setTimeout(() => reveal(g), REVEAL_CAP);
            check();
        };

        // Browsers without cross-document view transitions (Firefox for now) get the same leave in
        // JS: a plain left click on a link to another page of the app moves the tab underline at
        // once, fades the content out (page-leaving, styles.css) and only then navigates. Runs on
        // window, after every other click handler, so links the page handles itself are left alone.
        if (!('CSSViewTransitionRule' in window)) {
            const LEAVE_MS = 200; // the fade-out in styles.css
            let movedFrom = null;
            window.addEventListener('click', (event) => {
                if (event.defaultPrevented || event.button !== 0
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

    const SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>';
    const MOON = '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>';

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

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-toggle';

        const render = () => {
            const dark = isDark();
            // Show the theme you would switch to: sun while dark, moon while light.
            btn.innerHTML = '<svg viewBox="0 0 24 24" width="1.25rem" height="1.25rem" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">' + (dark ? SUN : MOON) + '</svg>';
            btn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
        };

        btn.addEventListener('click', () => {
            const next = isDark() ? 'light' : 'dark';
            root.dataset.theme = next;
            try { localStorage.setItem(KEY, next); } catch (e) { /* not persisted */ }
            render();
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
