# Turbo Drive

Every page with the main nav changes through Turbo Drive (Turbo 8.0.23, MIT, `static/vendor/turbo/`):
a link to another page of the app fetches it and swaps `<body>` instead of loading a new document, so
the header stays, nothing flashes (Firefox flashed black between documents) and the change animates
in every browser with same-document view transitions. Glue: `static/turbo-glue.js`. Started as a spike
on Home, Games and Characters (2026-12-17), then extended to all nav pages.

## How it fits together

- **Drive is on everywhere.** Pages that must load whole carry
  `<meta name="turbo-visit-control" content="reload">`: login, invite, blocked, jukebox, index and
  change password (its header hides the nav during a forced change). `turbo:click` leaves `/api/`,
  `/auth/`, `/static/`, `/files/` and `download` links to the browser (an attachment would otherwise
  be fetched twice).
- **Scripts live in `<head>`**, deferred, at `/static/...` URLs, in order: Turbo, the glue,
  `notifications.js`, the page's scripts, Alpine last. Turbo adds a new page's head scripts (in order)
  but never runs one twice, and doesn't wait for them; the glue holds the render
  (`turbo:before-render` -> `resume()`) until they have run, so `window.xxxPage` exists when Alpine
  initialises the body. A file must have **one URL and one `?v=` on every page**, or Turbo sees two
  scripts and runs it twice (top-level `const`s then throw).
- **Page CSS** (`admin.css`, `codex.css`, `dashboard.css`, inline head `<style>`) is
  `data-turbo-track="dynamic"`, so Turbo removes it when leaving the page. `styles.css` and
  `notifications.css` stay.
- **The header is permanent** (`id="site-header" data-turbo-permanent`) with its own Alpine scope
  (`headerUser`: name and Log out), so the inbox, jukebox and theme toggle are set up once.
- **Alpine and the swap:** Turbo swaps the body first and moves the permanent header across only
  afterwards. Left to its mutation observer, Alpine destroys the header with the old body and then
  initialises it again (a second inbox timer, jukebox channel, ...). The swap runs inside
  `Alpine.mutateDom`, and on `turbo:render` the glue destroys the old body (`destroyTree`, which runs
  each component's `destroy()`) and initialises the new one (`initTree`).
- **Active tab and reveal** are redone inside the custom render (`detail.render`), so the view
  transition (`<meta name="view-transition" content="same-origin">`) sees the old tab before and the
  new one after: the mark slides. During the render the permanent header is parked outside the
  document, so it is captured beforehand. `theme.js`'s `waystoneRevealAgain()` hides the new content
  until its data is in.
- **History:** pages tidy the address with `history.replaceState(null, ...)`; the glue keeps Turbo's
  entry state when the new state is null, or Back would change the address but not the page.
- **Unsaved work:** a Turbo visit fires no `beforeunload`, so `turbo:before-visit` dispatches one and
  asks "Leave this page?" when a handler called `preventDefault` (the codex editor, consent topics). A page may
  set its own question in the event's `detail.text` (the codex does, for unsaved text kept in tabs).
- `<meta name="turbo-cache-control" content="no-cache">`: no snapshot previews (they would show stale
  Alpine state); Back fetches the page again.

## Rules for page scripts

- No `DOMContentLoaded` for page setup: put it in the Alpine component's `init()`, or listen for
  `turbo:load` (fires after the first load and after every Turbo change; `admin-tabs.js`).
- Code that looks at the DOM when the script runs runs once only: make it a function called on load
  and on `turbo:load` (the Games banners, `startBanners()` in `campaigns.js`).
- Listeners and timers on `window`/`document` (and observers, channels, sockets) need removing in the
  component's `destroy()`: Home, Games, the game page, consent topics and the codex
  (`listen()` there keeps them; its `destroy()` also writes the editor draft, as `pagehide` does,
  and removes the map). Alpine's own `.window`/`.document` listeners clean up by themselves.
- Top-level names share one global scope across all page scripts (no clash today; `IIFE` files add
  none).

## Checked

- A crawl through all 20 nav pages by link: one document throughout, no console errors, the right
  tab, title and stylesheets; Back works.
- The codex editor with unsaved text asks before a Turbo visit (Cancel stays, OK leaves and keeps
  the draft); global listeners don't grow over codex round trips; the header's components are
  initialised once.
- E2E 100/100 (they run with reduced motion, so without the transitions).

## Navigation from code

`window.waystoneGo(url)` (`theme.js`) is a `Turbo.visit` where Drive runs, else a normal load; the
pages use it instead of `window.location.href = ...` (after a save, rename, move or delete in the
codex, a game banner click, ...). Redirects to the login page and the reload-only pages (invite,
change password) still assign `location`.

## Codices: in-app navigation

The one exception to "every nav page changes through Turbo": between two `/codices*` URLs there is
no Turbo visit and no document load at all. The Codices area behaves like an editor with tabs, so
`static/codex.js` moves the history itself and swaps its own screen (design and rules:
`docs/design/codex-in-app-nav.md`).

- Turbo's `LinkClickObserver` runs on `window` in the bubble phase and skips a click that is
  `defaultPrevented`, so the component's click listener on the body (`onLinkClick`) is enough; no
  `data-turbo="false"`. The Firefox leave handler in `theme.js` skips defaulted clicks too.
- `window.waystoneGo` is wrapped while the component lives: `/codices*` goes to `navigate()`, all
  else to Turbo (restored in `destroy()`).
- History entries are written through `Turbo.session.history` (`push`/`replace`) so Turbo's entry
  index and restoration id stay right; Back from a codex entry to Home, and Back into one, is then an
  ordinary Turbo restore. A popstate between two `/codices*` entries is taken before Turbo (our
  listener is put ahead of Turbo's, `codexListenPopFirst`), Turbo's history is moved in step
  (`codexTurboFollow`) and the move is a `navigate(..., {pop: true})`.
- Turbo prefetch is cancelled for in-app links (`turbo:before-prefetch`), and `history.scrollRestoration`
  is `manual` while the page lives (the component restores scroll itself).
- Leaving `/codices` (Home, Games, ...) and arriving at it are normal Turbo visits, including the
  unsaved-edit confirm from `turbo:before-visit`.
