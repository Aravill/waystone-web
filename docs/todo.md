# TODO

Open items that aren't scheduled yet. Remove an item once it's done.

## Firefox: the whole page flashes black between pages

Reported 2026-12-17 while testing the smooth nav (`feat/smooth-nav`): in Firefox, clicking a tab (or any link to another page) makes the whole page, header included, flash black for a moment. Chrome and Safari use cross-document view transitions and don't do it; Firefox gets the JS fallback in `theme.js` (`page-leaving` fade-out, then a normal navigation).

To check first:
- Does it happen on `main` too, or only with this branch (`page-loading` hides the content until its data is in)?
- Firefox paints its own background in the gap between two documents; with a dark Firefox theme or dark system theme that is near black. Does it go away with a light Firefox theme?
- `styles.css` sets `color-scheme` (light, or dark under `prefers-color-scheme: dark`/`data-theme="dark"`) and the pages have a fixed `<meta name="theme-color" content="#F2EAD8">`; the canvas colour before the CSS applies may come from these.
- Anything that delays the new page's first paint (the sync `theme.js`, render-blocking CSS) makes the gap longer.

A full fix may need the page not to be replaced at all (Turbo Drive or a similar body swap), see the discussion behind `feat/smooth-nav`.
