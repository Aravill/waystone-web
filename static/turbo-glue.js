// Turbo Drive spike (Home, Games, Characters only). Turbo fetches the next page and swaps <body>
// instead of loading a new document. Drive is off by default: only links with data-turbo="true"
// go through it, so every other page keeps loading as before.
//
// What a swap needs here:
// - The header (#site-header, data-turbo-permanent) is kept as is, with the inbox, jukebox and theme
//   toggle that notifications.js and theme.js put in it once. It has its own Alpine scope
//   (headerUser) instead of reading the page component's displayName.
// - Page scripts sit in <head> (deferred, absolute URLs) so each runs once; Turbo adds a new page's
//   head scripts but never runs one twice. The old body's Alpine components are destroyed (each
//   component's destroy() runs) and the new body's initialised by hand after the swap.
// - The tab underline and the content reveal (theme.js) are redone inside the render, so the
//   view transition (meta view-transition) sees the old tab before and the new one after.
(function () {
    if (!window.Turbo) return;
    Turbo.session.drive = false;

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

    document.addEventListener('turbo:before-render', (event) => {
        const page = event.detail.newBody.querySelector('.nav-bar .nav-item.active')?.dataset.page || '';
        const header = document.getElementById('site-header');
        const render = event.detail.render;
        event.detail.render = (current, next) => {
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
    });

    // By now the header is in the new body: already initialised, so initTree leaves it alone, while
    // the old body holds only Turbo's plain copy of it.
    let oldBody = null;
    document.addEventListener('turbo:render', () => {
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
