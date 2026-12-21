# Codices: in-app navigation

Decided with Michal (2026-12): the whole `/codices` area is one page that swaps its content like an
editor with tabs. A move from one `/codices*` URL to another never reaches Turbo: no body swap, no
Alpine re-init, no fade or reveal, no view transition. Leaving `/codices` for Home, Games or
Characters (and arriving) stays a normal Turbo visit. Code: `static/codex.js` (helpers at the top,
`navigate`, `commitRoute`, `resetScreen`, tabs), `codex.html` (tab markup), `codex.css`
(`.cx-ink`, `.cx-tab--in`, `.cx-head--draw`), `codex-graph.js` (`unmountCodexGraph`).

## Why

Going from a page to its neighbour re-ran the whole document: header, Turbo fetch, body swap, Alpine
re-init, reveal fade, then the codex's own two API calls. For a tool that is used by opening many
small pages one after another that was the slow part. Doing it in place also lets the old page stay
on screen until the next one is ready, and gives tabs a real meaning.

## What counts as in-app

`codexInApp(url)`: same origin, path `/codices` or under `/codices/`. Every such navigation takes the
same road: tree and nav links, tabs, breadcrumbs, the codex picker, search results and Enter in the
search box, `[[wiki links]]`, graph cards, the `window.waystoneGo` calls after save, rename, move,
delete, copy and create, and Back/Forward. A same-page `#hash` link is handled without a fetch
(`followHash`: a heading, `#folder-...`, `#wanted`, `#ev-...`). Anything else (another area, `/api`,
`/files`, `download`, `target=_blank`, a modified click) is left to the browser or Turbo.

## The commit-after-fetch rule

`navigate(url)` pushes the history entry (so `location` is already the new URL for the code that
reads `location.search`), then `load(r)` fetches the screen's data. **The old screen stays until the
data is in**: only then `commitRoute(r)` runs `resetScreen(r)` and sets `route`, synchronously, and
the new data is applied right after. There is no "Loading..." flash; `<main aria-busy>` is the only
sign. On a 404 or a network error the route is committed anyway (so the screen matches the address)
and shows the usual not-found or error text. A newer load wins (`loadSeq`); a plain `load()` reload
while a navigation is pending does nothing (the navigation fetches fresh data anyway). Same-route
reloads (after a dialog, a move, ...) pass the same route object and never reset.

Edit of a map or without the Edit right redirects with `navigate(pageUrl, {replace: true})`.

## resetScreen

Everything that belongs to the screen being left is reset in one place, just before `route`
changes: the editor (draft written first if its timer runs, CodeMirror destroyed, draft, conflict,
`saved`), History (revisions, bodies, deltas, `diffSeq++`), the graph (`unmountCodexGraph`, which aborts
its document listeners and stops the simulation), the local graph and mentions (their sequence
numbers bump so late answers are dropped), `navSeq++` (a late `loadNav` must not overwrite the next
codex), the inbox and attachments lists, the map (viewer removed, mode, open pin, full screen and
`body.mp-full-on`, ruler, history; an upload under way keeps `mapUp`), the page and codex body state
(contents, filters, folder reveal, drag, tag filter from the new `?tag=`, timeline state, `pageData`
for non-page routes), and the shell (dialogs, the confirm dialog (answered no), the lightbox, picker,
More menu, link preview, nav drawer and the body scroll lock, search, the toast).
Kept across screens: `users`, `allCodices`, `codexChoices`, `tplBuiltin`, `pageWidth`, `helpLang`,
the short-list pagers and `home`. A page in another codex sets `codex = null` until `loadNav` brings
that codex's tree; one in the same codex keeps the tree. When adding per-screen state, reset it here.

Async work that outlives a click is bound to the page it started on (`uploadBatch`, `setCover`,
`removeAttachment`, the map image upload, `linkAllMentions`) and stops writing to `pageData` when
`this.page.id` differs. Loaders for a screen (`loadGraph`, `loadInbox`, `loadAttachments`,
`loadHistory`) compare the route they started on after every await.

## Leaving with unsaved work

Since `codex-tab-edits.md` unsaved text stays in its tab, so moving inside Codices asks only for what can't
be kept: `leaveBusy` (an upload, an attachment or a map image upload under way) or a draft the browser
refuses to store. `navigate` calls `confirmLeave` (`confirm('Leave this page? Changes you made may not be
saved.')`) before it touches history. `leaveBlocked` is wider, for leaving Codices: it also counts any page with
a draft (`dirtyPages`). Back/Forward cannot be stopped, so a refused one is undone with `history.go(delta)`
(`undoPop`, using the entries' indexes) and the follow-up popstate is swallowed (`_ignorePop`). The
`beforeunload` listener (a real unload) uses `leaveBlocked`. Leaving for another area by Back asks
too; by link the existing `turbo:before-visit` confirm does, with the text from `leaveText()`. The draft is
written before leaving, so Leave keeps it.

## Scroll and focus

Scroll is remembered per history entry (`codexScrollMemo`, entry key = Turbo's restoration id, mirrored
to sessionStorage `codex-scroll`, 100 entries) and per page, apart for reading and editing (`codexTabScroll`, sessionStorage `codex-tab-scroll`; an
editor's position is the line at the top of the window). The
memo follows the window's scroll (rAF-throttled) and is also written when a navigation starts; while a
swap is being committed (`_scrollHold`) it is not written, or the restored position would be
overwritten by the clamped one. After the commit, in a `requestAnimationFrame` (the new content needs
its height first): Back/Forward restore the entry's position, a click on a tab restores that tab's, a
fresh link goes to the top unless the URL has a `#hash` (the heading/folder logic then scrolls), and a
Back/Forward with a remembered position skips the hash scroll. Nothing is written into
`history.state`.

Focus goes to the page's `h1` (they have `tabindex="-1"`, no ring) after every in-app navigation except
a middle click and a hash-only move; the arrival toasts (`?saved=`, `?renamed=`, ...) are shown after
the commit (`showArrivalMessage`) and the query is stripped with `replaceState`.

## Tabs

Per codex in localStorage `codex-tabs:{id}`, at most 6. How a page opens decides what happens to the
tabs (`applyTab`, `intent.tab`):

| Gesture | Effect |
| --- | --- |
| Left click on a page link (body, tree, search result, graph card, crumb) | the tab of the page being left is **replaced**; with none (codex screen), or when that page has unsaved changes, a tab is added |
| Page is already open in another tab | switch to that tab (no new one), and to its scroll |
| Any of these to a page with unsaved changes | its editor opens with the unsaved text (`draftUrl`) |
| Left click on a tab | switch (that tab's scroll comes back) |
| Middle click on a link to a page of this codex | an **additional** tab in the background, no navigation (a brief highlight); a link elsewhere keeps the browser's behaviour |
| Middle click on a tab, or its x | close it; with unsaved changes ask "Discard your changes?" first |
| Back/Forward | switch if the page is a tab, else replace the page left, else add |
| Created, copied, moved, programmatic | add (or update the title if it is open) |

At 6 tabs the oldest that is neither the current page nor the one just added is dropped, but never one with
unsaved changes. Closing the
active tab navigates (history **replaced**) to its neighbour at once, not after the animation.

### Animations (none delays the swap; all off under `prefers-reduced-motion`; none on the first load)

- **Open**: a new tab grows in over 250 ms (`.cx-tab--in`); a background tab also flashes.
- **Close**: the tab collapses to width 0 and fades over 200 ms (WAAPI on the element) while it stays in
  `tabsClosing`, so Alpine keeps the element; neighbours slide in. Also used for a tab dropped by the limit.
- **a. Sliding indicator**: the rubric bar (`.cx-ink`, absolutely placed by `placeInk`) slides between
  tabs with a CSS transition (200 ms). It lights up at click time (`tabHi`, before the data) and
  `trackInk` follows tabs that resize or close. Without it (reduced motion) the tab keeps its inset
  bar.
- **b. Label swap on replace**: the replaced tab keeps its element (stable key `k` per tab slot); the old
  label slides up and out (a ghost span), the new one comes up from below, and the width animates
  to the new label (180 ms), measured before Alpine writes it (`cueRelabel`).
- **d. Title underline**: a rubric line draws left to right under `h1.cx-title`'s header over 450 ms
  on every navigation that changes the content (`drawTitle`; the header's own border dims to 30 %
  meanwhile).

(Option c from the mock-up, a content "settle", was not chosen.)

## Trade-offs

- The component never reloads on navigation, so a bug that leaves state behind now survives a click
  instead of being wiped by a document load. `resetScreen` is the safeguard.
- Back/Forward between `/codices*` entries bypasses Turbo, so it depends on Turbo's `History` internals
  (`push`, `replace`, `currentIndex`, `restorationIdentifier`, `onPopState`) and on `Turbo.session.view`.
  They are all used in the helpers at the top of `codex.js` and degrade to plain `history.pushState`
  (with our own key and index) if Turbo is absent; a Turbo upgrade needs these re-checked.
- Our popstate listener is put in front of Turbo's by removing and re-adding Turbo's `onPopState`.
- `npm run test:e2e` runs with reduced motion, so the cues are checked by hand (Chromium and
  Firefox), not by the suite.

## Checked

The e2e suite, a new spec (`Codices in-app navigation`: a `window.__m` marker survives tree, tab,
crumb, search, Back and Forward; left click replaces, middle click adds a background tab; Back
restores the scroll; an unsaved edit stays in its tab, see `codex-tab-edits.md`), and a browser run
in Chromium and Firefox: no document load while navigating, Back/Forward into and out of the area, no
console errors, global listeners flat over 20 navigations.
