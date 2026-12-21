# Codices: edits kept in tabs, adjustable side panels

Decided with Michal (2026-12-21). Builds on `codex-in-app-nav.md` (tabs, commit-after-fetch, scroll memo).
Code: `static/codex.js`, `codex.html`, `codex.css`, `codex-editor.js`. No backend change.

## Missing pages after a save

The dialog (`createMissing`) already had a checkbox per row, but at 14 px, clickable only itself, it was
easy to miss. Now:

- The checkbox is bigger and the page's name is its label, so a click on either ticks the row.
- Every row starts ticked. An unticked row is muted, hides its folder and template and says "Stays a wanted page".
- The button counts: "Save and create 2". With nothing ticked it is disabled; "Just save" is the way out.

## Side panels

The page list (left) and the side panel (right), only where they stand beside the text: the page list from
901 px, the side panel from 1181 px. On a phone the page list stays a drawer and the side panel stays under the
text; a panel hidden on a computer changes nothing there.

- **Width:** drag the panel's inner edge. Page list 11 to 32 rem, side panel 13 to 34 rem, and never so
  wide that the text gets under 24 rem. A double click on the edge brings the default width back. The edge is a focusable
  `role="separator"`: arrow keys move it by 1 rem, Home and End go to the limits, Enter hides the panel.
- **Hide:** a small arrow tab on the edge, or dragging the edge well past the narrowest width. A hidden panel leaves
  a narrow strip at the window's edge with an arrow and the panel's name; a click on it brings the panel back at
  its last width.
- **Memory:** one setting for all codices and screens, per browser (localStorage `codex-panels`), like the page width.

## Unsaved edits in tabs

**A page has unsaved changes exactly when it has a local draft** (`codex-draft:{pageId}:{base}`). There is no
other flag, so the asterisk, what a click opens and what is asked all follow from the same fact, and it survives a
reload.

- **Asterisk:** the tab of a page with unsaved changes shows `*` (and "unsaved changes" for screen readers), at once
  while typing. Undoing back to the saved text removes it.
- **Leaving for another page in Codices never asks.** The draft is written before the navigation. A tab with
  unsaved changes is never replaced: the page opens in a new tab next to it. An editor in which nothing
  was changed is replaced as before.
- **Coming back** through the tab, the tree, a link or search opens the editor with the unsaved text, the cursor, the
  undo history (this visit) and the scroll position. There is no "Restore them" banner any more: the text is simply
  there, with "Unsaved changes from {time}" above the editor. **Read** shows the saved page and keeps the asterisk; Edit
  goes back to the unsaved text. Back and Forward and an address opened directly show what the address says.
- **Closing the tab** (x or middle click) asks "Discard your changes?"; Yes deletes the draft, No keeps the tab.
- **Six tabs:** a tab with unsaved changes is never dropped for the limit; with six of them a seventh tab opens.
- **Leaving Codices** (another area, reload, closing the browser) asks as long as any tab, in any codex, has
  unsaved changes. The text stays either way, and the question says so (the browser's own dialog on
  a reload has fixed words).
- **What still asks inside Codices:** a running upload, and unsaved text when the browser refuses to store the draft.
- **Someone else saved meanwhile:** as before, Save answers with the conflict panel.
- **Save, then leave before it is finished:** the save still counts for the page it started on; a toast says how it ended.
  Text typed while a save runs stays in the editor as unsaved.
- **The same page in two windows:** they share one draft. Saving or cancelling in one window drops only the draft that
  window wrote or loaded, and leaving the editor writes the draft again if it is gone. When the other window wrote a newer
  text, that one is shown and Undo brings back this window's.
- **A codex that is gone:** its tabs are no longer asked about; the text stays at the page's address for its 30 days.
- **The page was deleted, or the right to edit it lost:** the unsaved text is shown read-only with Copy text and Discard, and
  its tab stays until then.
- **Lifetime:** as before, 30 days and the 20 newest drafts, per browser.

## Scroll per tab

- **The tab strip stays on screen** (sticky under the top bar, on phones too). It used to scroll away with the page, so
  switching a tab meant going to the top first, and the top is then what was remembered. What lands under a jump (headings,
  timeline years, boxes, the editor's caret) keeps clear of both bars through `--cx-stick` and CodeMirror's `scrollMargins`.
- Each tab remembers its position separately for reading and for editing, also over a reload (sessionStorage
  `codex-tab-scroll`). Before, it was only reading, only through a click on the tab, and lost on a reload.
- A click in the tree, on a link or in search on a page that is open in another tab switches to that tab, so it
  brings its position back too. A link with a `#heading` still goes to the heading, and a page that is not open starts at the top.
- The editor draws long text only around the visible part, so its position is kept as the line at the top of the
  window, not as pixels alone. While the editor isn't in yet the page is too short for the remembered position, and the
  restore waits at the top: scrolling to the end of a short page that then grows leaves Firefox with the visible area
  shifted from the page (`visualViewport.offsetTop` not 0) and both bars out of sight.
