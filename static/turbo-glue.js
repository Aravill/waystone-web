// Turbo Drive: a link to another page of the app fetches it and swaps <body> instead of loading a
// new document, so the header stays and the change can animate (docs/design/turbo-drive.md).
// Pages that must load whole (login, invite, blocked, jukebox, change password) carry
// <meta name="turbo-visit-control" content="reload">.
//
// What a swap needs here:
// - The header (#site-header, data-turbo-permanent) is kept as is, with the inbox, jukebox and theme
//   toggle that notifications.js and theme.js put in it once. It has its own Alpine scope
//   (headerUser) instead of reading the page component's displayName.
// - Page scripts sit in <head> (deferred, /static/ URLs) so each runs once; Turbo adds a new page's
//   head scripts (in order) but doesn't wait for them, so the render waits here until they've run.
// - The old body's Alpine components are destroyed (each component's destroy() runs) and the new
//   body's initialised by hand after the swap.
// - The tab underline and the content reveal (theme.js) are redone inside the render, so the
//   view transition (meta view-transition) sees the old tab before and the new one after.
(function () {
    if (!window.Turbo) return;

    // Links the browser must follow itself: API and auth routes, files and downloads (Turbo would
    // fetch a 100 MB attachment only to load it again).
    document.addEventListener('turbo:click', (event) => {
        const url = new URL(event.detail.url);
        const link = event.target instanceof Element ? event.target.closest('a') : null;
        if (/^\/(api|auth|static|files)\//.test(url.pathname) || link?.hasAttribute('download')) event.preventDefault();
    });

    // Pages guard unsaved work with beforeunload, which a Turbo visit never fires: ask them the same
    // question first (their handlers call preventDefault when something would be lost, and may put their own
    // question into detail.text).
    document.addEventListener('turbo:before-visit', (event) => {
        const probe = new CustomEvent('beforeunload', { cancelable: true, detail: { text: 'Leave this page? Changes you made may not be saved.' } });
        window.dispatchEvent(probe);
        if (probe.defaultPrevented && !window.confirm(probe.detail.text)) {
            event.preventDefault();
        }
    });

    // Pages tidy their address with history.replaceState(null, ...); a null state would wipe Turbo's
    // own entry state, and Back to that entry would then change the address but not the page.
    const replaceState = history.replaceState.bind(history);
    history.replaceState = function (state, title, url) {
        if (state == null && history.state && history.state.turbo) state = history.state;
        return replaceState(state, title, url);
    };

    // Scripts Turbo adds to <head> for the next page: the render waits until they have run, so the
    // page's Alpine component (window.xxxPage) exists when its body is initialised.
    const pendingScripts = new Set();
    new MutationObserver((records) => {
        for (const record of records) {
            for (const node of record.addedNodes) {
                if (node.tagName !== 'SCRIPT' || !node.src) continue;
                const done = new Promise((resolve) => {
                    node.addEventListener('load', resolve, { once: true });
                    node.addEventListener('error', resolve, { once: true });
                });
                pendingScripts.add(done);
                done.then(() => pendingScripts.delete(done));
            }
        }
    }).observe(document.head, { childList: true });

    // header is the permanent element itself: during the render Turbo parks it outside the document
    // (a placeholder stands in), so it can't be looked up there.
    const setActiveTab = (header, page) => {
        header?.querySelectorAll('.nav-bar .nav-item').forEach((a) => {
            const on = a.dataset.page === page;
            a.classList.toggle('active', on);
            if (on) a.setAttribute('aria-current', 'page');
            else a.removeAttribute('aria-current');
        });
    };

    // Moving the header across cancels its CSS animations, so the logo's smouldering would start over at
    // every page change (and a 13 s flare would never come round for someone who clicks around). Note where
    // each one was before the swap and put it back after.
    const logoClock = (header) => (header ? header.getAnimations({ subtree: true }).filter((a) => /^logo-/.test(a.animationName)) : []);

    let oldBody = null;
    let logoSaved = [];
    document.addEventListener('turbo:before-render', (event) => {
        const page = event.detail.newBody.querySelector('.nav-bar .nav-item.active')?.dataset.page || '';
        const header = document.getElementById('site-header');
        const render = event.detail.render;
        event.detail.render = (current, next) => {
            logoSaved = logoClock(header).map((a) => [a.animationName, a.currentTime, performance.now()]);
            window.waystoneRevealAgain?.();
            oldBody = current;
            // Turbo swaps the body first and moves the header across only afterwards; Alpine, seeing
            // the old body (header still inside) go, would destroy the header and then initialise it
            // again (a second inbox timer, jukebox channel...). So the swap is hidden from Alpine and
            // turbo:render below destroys the old body and initialises the new one by hand.
            if (window.Alpine) window.Alpine.mutateDom(() => render(current, next));
            else render(current, next);
            setActiveTab(header, page);
        };
        if (pendingScripts.size) {
            event.preventDefault();
            Promise.all([...pendingScripts]).then(() => event.detail.resume());
        }
    });

    // By now the header is in the new body: already initialised, so initTree leaves it alone, while
    // the old body holds only Turbo's plain copy of it.
    document.addEventListener('turbo:render', () => {
        const now = performance.now();
        logoClock(document.getElementById('site-header')).forEach((a) => {
            const was = logoSaved.find((x) => x[0] === a.animationName);
            if (was) a.currentTime = was[1] + (now - was[2]);
        });
        logoSaved = [];
        if (!oldBody || !window.Alpine) return;
        window.Alpine.destroyTree(oldBody);
        oldBody = null;
        window.Alpine.initTree(document.body);
    });

    // The header's own Alpine scope: the name (theme.js's cache, then the server's answer) and Log out.
    window.headerUser = function () {
        return {
            displayName: window.waystoneCachedName || '',
            init() {
                window.addEventListener('waystone:user', (event) => { this.displayName = event.detail.name; });
            },
            async handleLogout() {
                try {
                    const response = await fetch('/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' } });
                    if (response.ok) window.location.href = '/login.html';
                } catch (error) {
                    console.error('Error logging out:', error);
                }
            },
        };
    };
})();
