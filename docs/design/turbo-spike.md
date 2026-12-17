# Turbo Drive spike

Branch `feat/turbo-spike` (on top of `feat/smooth-nav`), 2026-12-17. Question: can Turbo Drive give
page changes without a full reload (header stays, no flash, transitions in Firefox too) without a
build step and without rewriting the frontend?

## What was done

Turbo 8.0.23 (MIT, `static/vendor/turbo/`) on Home, Games and Characters only. Drive is off by
default (`Turbo.session.drive = false`); the nav links between those three pages carry
`data-turbo="true"`, every other link loads a page as before. Glue: `static/turbo-glue.js`.

- **Scripts move to `<head>`** (deferred, absolute `/static/...` URLs, the same set on all three
  pages). Turbo adds a new page's head scripts but never runs one twice; scripts in `<body>` would run
  again on every visit and fail on their top-level `const`s.
- **Header is permanent** (`id="site-header" data-turbo-permanent`) with its own Alpine scope
  (`headerUser`: name and Log out), so the inbox, jukebox and theme toggle are set up once.
- **Alpine and the swap:** Turbo swaps the body first and moves the permanent header across only
  afterwards. Left to its mutation observer, Alpine destroys the header with the old body and then
  initialises it again (a second inbox timer, jukebox channel, ...). The swap runs inside
  `Alpine.mutateDom`, and on `turbo:render` the glue destroys the old body (`destroyTree`, which runs
  each component's `destroy()`) and initialises the new one (`initTree`).
- **Active tab and reveal** are redone inside the custom render (`turbo:before-render` ->
  `detail.render`), so Turbo's view transition (`<meta name="view-transition" content="same-origin">`)
  sees the old tab before and the new one after: the underline slides, also in Firefox (same-document
  view transitions). During the render the permanent header is parked outside the document, so it is
  captured beforehand. `theme.js` got `waystoneRevealAgain()` for the content reveal after a swap.
- `<meta name="turbo-cache-control" content="no-cache">`: no snapshot previews (they would show stale
  Alpine state); Back fetches the page again.

## What each page needed

- **Top-level code that looks at the DOM once** (when the script runs) must run per page instead:
  the Games banners (`#campaignsList` listeners, the frame loop) became `startBanners()`, called on
  load and on `turbo:load`, and the frame loop stops when the list is gone.
- **Listeners and timers on `window`/`document` need a `destroy()`**: Home (interval, four listeners)
  and Games (three handlers). Without it they keep firing after the page is gone, and Games' document
  click handler would catch clicks on other pages.
- Characters needed nothing.

## Results

- Same document across the three pages, header kept, banners move after a swap, Home's listeners are
  gone once it's left, header components initialised once (checked by counting `setInterval`,
  `BroadcastChannel` and component `init` calls over five swaps). No console errors.
- E2E: 100/100 pass (they run with reduced motion, so without the transitions).
- Not checked: real Firefox (only Chromium; Firefox gets same-document view transitions from 144),
  bfcache/Back in depth, a slow network (Turbo's progress bar shows after 500 ms).

## Cost of doing all pages

Per page: move scripts to the head (one shared set, or one bundle of the page components), give
DOM-at-load code a per-page start, add `destroy()` where a page adds window/document listeners or
timers, and check its links (forms, `location.href` redirects and pop-ups need a look). The bigger
pages (`codex.js`, `game.js`, `calendar.js`) have the most of this. Head styles: Turbo adds a page's
stylesheets and keeps them, so page CSS must not leak onto other pages.
