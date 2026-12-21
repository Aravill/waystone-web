# Waystone Web Style Guide

The visual conventions for Waystone Web. Every page and feature follows them. Reference mock-ups live in `docs/design/mockups/`:

| Mock-up | Shows |
|---------|-------|
| `style-sheet.png` | Inks, letters, seals, instruments: the source for this guide |
| `login.png` | Narrow framed form |
| `campaigns-parchment.png` | Header, nav, page title, game card grid (light) |
| `type-icons.png` | The three game-type marks, light and dark |
| `campaigns-candlelight.png` | The same page in the dark theme |
| `calendar.png` | Calendar grid, reply buttons, drawn when the calendar was a modal sheet (its session chips are superseded by `calendar-days.html`) |
| `calendar-days.html` | Calendar redesign: the Ledger day cell, the Roll call panel, the strong candidate frame (variant A and panel 2 are the chosen ones) |
| `game-detail.dc.html` | The game page as a modal sheet: the tale, the chronicle (Ahead cells, Played rows) and the session panel. The sheet and the Ahead cells are superseded by `ux-game-calendar.dc.html`; Played rows and the panel still apply |
| `game-journal.html` | The game journal: the Played rows' entry line, the panel block, the entry page, editor, "Combine your changes" and history (plan: `game-journal-plan.md`) |
| `banners.dc.html` | The banner redesign: three variants, see `BANNER_DESIGN_GUIDE.md` |
| `ux-reading.dc.html` | The reading pass: type scale, IBM Plex Mono, dates, red means you, contrast (board 1, Today against Proposed) |
| `ux-home-games.dc.html` | Home, the Games page sections, the user menu header and the toast (board 2). Its blue `.tag` labels are review notes and never ship |
| `ux-game-calendar.dc.html` | The game page as a normal page, Ahead as ledger rows and the calendar (board 3). Its two-number calendar cells are superseded: the cells keep the four-column tally (see Session replies) |
| `modals.html` | Modal redesign (built): every dialog in the app in the folio-banded sheet, filled field cells and one button order, with a Today toggle for comparison |
| `timeline.html` | Timeline pages (built): the Alternating layout B, sticky year boxes, gap notes, Jump to and On the timeline boxes, the Add event, page type and Calendar dialogs. Layout A (Ledger) was not chosen |
| `codex-map.html` | Map pages (built): the map stage with pins, preview, tools, ruler and scale, full screen, the Pins and Icons boxes, the pin dialog, the empty map and its History |
| `codex-books.html` | The Codices home with each codex a bound book that opens on hover (built), see `CODEX_BOOK_DESIGN_GUIDE.md` |
| `consent-form.html` | Consent form (design, not built yet): the player's form, the Home nudge, an applicant's form in Sign-ups, the game page's Content & consent tab (content list and the table grid), the content list dialog and the admin topic editor (spec: `consent-form.md`) |

## Design Philosophy

**"Scriptorium": typewritten text on a manuscript page.**

- A calm parchment page with iron-gall ink, and a single red accent. Red means you: things that need the viewer's action
- Inter for everything you read, Barlow Condensed for headings, IM Fell English SC for page titles and the main nav, blackletter only for the brand. Markdown is written in IBM Plex Mono. Dates are never set in the title face: its old-style zero reads like a letter o
- Minimal: square corners, hairline and double rules, no textures, gradients or glows, and no shadows except the one under a modal sheet
- Decoration is typographic and sparse: `§`, `❦`, `✦`, `♛`. Never images of parchment, wax seals or scrolls
- Copy is plain, modern English ("Your reply", "Yes / Maybe / No"). The medieval feel comes from the visuals, never from archaic wording ("thy", "aye", "well met")
- Mobile-first and responsive

---

## Colour

All colours are CSS custom properties, and every value lives in `static/palettes.css`, one block of tokens per palette. Never hard-code a hex value in a component. Use the token.

**Palettes.** Bordeaux velvet (Michal's Medieval core set: soil maroon, bordeaux, dull amber, dusty taupe, forest moss) is the default since Dec 2026, on the plain `:root` selectors. Each game status dyes with its own set colour (pitch bordeaux, ongoing forest moss, hiatus dull amber, finished and cancelled dusty taupe), and the state colours stay clearly red (`--rubric`, no), green (`--verdigris`, yes) and amber (`--ochre`, maybe) at any cost to the set. Tailor's cloth (navy, olive, beige, terracotta, charcoal), the default before it, applies with `<html data-palette="tailor">`, and Scriptorium, the first one, with `<html data-palette="scriptorium">`; Scriptorium's values are the ones in the tables below (the token roles are the same in all). A palette has a light block and a dark block over it, on `:root` (the Codices' `--cx-bar*` and `--bk-*` tokens included). Keep every palette's token list the same: a new token goes into all of them.

### Parchment (light, default)

| Token | Name | Hex | Usage |
|-------|------|-----|-------|
| `--bg` | Vellum | `#F2EAD8` | Page background, cards, inputs |
| `--cloth` | Cloth | `#FBF6EC` | Banner fill (`--bg` is remapped to it inside `.campaign-item`) |
| `--folio` | Folio | `#E6DBC2` | Selected / hover fill, modal backdrop page, raised areas |
| `--ink` | Iron-gall | `#2B241C` | Text, strong rules, Action button fill |
| `--muted` | Faded ink | `#6B5E4B` | Metadata, labels, inactive nav, finished/cancelled |
| `--line` | Hairline | `rgba(43, 36, 28, 0.4)` | Card borders and dividers |
| `--ctl` | Control | `rgba(43, 36, 28, 0.64)` | Control borders: Plain buttons, the Nay button |
| `--rubric` | Rubric | `#8E2A1E` | The accent, reserved for: things needing the viewer's action, text links, the small `§` marks, the Pitch status, destructive actions, errors, the active nav underline |
| `--verdigris` | Verdigris | `#355E52` | Success, Ongoing, accepted, confirmed sessions |
| `--ochre` | Ochre | `#7A5A12` | Tentative, On Hiatus |
| `--shadow` | Shadow | `rgba(43, 36, 28, 0.24)` | Banner drop-shadow colour |
| `--desk` | Desk | `#DCCDB0` | The window around the page column (`body`); the column itself is `--bg` (`body::before`, as wide as `.container`), and the header band matches it. On a Codices screen with side columns both open out to the window edges, animated |
| `--surface` | Surface | `#FBF6EC` | Cards and boxes (`.card`, `.modal-content`, Home's boxes, `.profile-card`); inside one `--bg` is remapped to it |
| `--head` | Header band | `#2F2219` | The header's full-width band. Inside `.header` the base tokens are remapped to `--head-ink`, `--head-muted`, `--head-accent` (rubric), and its drop-down panels get the page's back (`--pg-*`) |
| `--head-rule` | Header rule | `#A97D1E` | The double rule under the band |
| `--dye-pitch`, `--dye-ongoing`, `--dye-hiatus`, `--dye-finished`, `--dye-cancelled` | Game dyes | rubric, green `#3D7A4C` (dark `#4E9A72`), ochre, muted, muted | A game's colour is its status (`gameDye(status)` in `campaigns.js`), the colour of its status badge: mixed by `--dye-mix` into its banner's cloth, its page's head (`.game-head`, the tabs under it, a 3px dye rule on top), its calendar head and Home's cards about it. A confirmed day in the calendar (`.frame-Confirmed`, the legend swatch) is in `--dye-ongoing` too, at 18%. On the tint `--muted` takes the dye's hue and rubric, verdigris and ochre move a fifth toward the ink. |
| `--dye-1` … `--dye-8`, `--dye-mix`, `--dye-muted` | Person dyes | indigo, verdigris, gold, moss, plum, teal, rust, periwinkle; 22% / 45% | Person dyes: a letter avatar's colour (`userDye(id)`), and the strengths of every dye wash (`--dye-mix` 22%, `--dye-muted` 45%). Dark: gold `#9A7020`, moss `#5E7A1E`, 20% / 35% |
| `--game-1` … `--game-6` | Calendar game colours | cobalt `#2E5AA8`, petrol `#0E6E80`, violet `#6A44A0`, mulberry `#923A7A`, slate `#4F5B6B`, indigo `#41418F`; dark `#93B4F0`, `#74C6D4`, `#BBA3EE`, `#D98FE0`, `#AEB8C6`, `#A9AAF0` | A game's colour in the user calendar (`gameColour(id)` in `campaigns.js`: a hash of the game id picks one of six). Unlike a game's status dye these are meant to differ from each other, so they keep clear of rubric, ochre and verdigris; `--bg` text on each is at least 4.5:1 in every palette. |
| `--state-mix`, `--who-mix`, `--codex-mix` | Where colour goes | 12% / 26% / 14%; dark 16% / 30% / 16% | The "tavern" rule: colour marks what a thing *is*, never decoration, and always as a low wash over the paper. A game's (status) dye also tints the cards about it (Home's next session, open games and characters: `.dyed` with `--dye`) and the calendar's head; a person's dye (`userDye(id)`, hashed apart from games) tints their letter avatar everywhere (`--who`); a codex's book dye tints its page list (`codexDye(id)` in `codex-books.js`, `--dye` on `.cx-shell`); status badges and session chips sit on a wash of their own state colour (Suggested on ochre); unread notifications on a gilt wash. |

### Candlelight (dark)

The same tokens redefined (tuned for reading: see Typography, Reading in dark mode). Applied with `[data-theme="dark"]` on `<html>`, and by default under `@media (prefers-color-scheme: dark)`. A sun/moon button in the header (`static/theme.js`, loaded non-deferred in `<head>` so it applies before paint) flips the theme and stores the choice in `localStorage` under `waystone-theme`; until the user picks one, the system preference wins.

| Token | Hex |
|-------|-----|
| `--bg` | `#16120E` |
| `--folio` | `#2A231B` |
| `--ink` | `#E8DCC4` |
| `--muted` | `#A8997F` |
| `--line` | `rgba(232, 220, 196, 0.3)` |
| `--ctl` | `rgba(232, 220, 196, 0.5)` |
| `--rubric` | `#D9735C` |
| `--verdigris` | `#7FB09E` |
| `--ochre` | `#D4A94A` |
| `--shadow` | `rgba(0, 0, 0, 0.7)` |
| `--desk` | `#0B0907` |
| `--surface` | `#1F1913` |
| `--cloth` | `#221414` |
| `--head` / `--head-ink` / `--head-muted` / `--head-accent` / `--head-rule` | `#2A1D14` / `#E8DCC4` / `#B5A486` / `#E08A6A` / `#8C6516` |

```css
:root {
    --bg: #F2EAD8; --cloth: #F2EAD8; --folio: #E6DBC2; --ink: #2B241C; --muted: #6B5E4B;
    --line: rgba(43, 36, 28, 0.4); --ctl: rgba(43, 36, 28, 0.64);
    --rubric: #8E2A1E; --verdigris: #355E52; --ochre: #7A5A12;
    --shadow: rgba(43, 36, 28, 0.24);
}
@media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
        --bg: #16120E; --cloth: #160D0D; --folio: #2A231B; --ink: #E8DCC4; --muted: #A8997F;
        --line: rgba(232, 220, 196, 0.3); --ctl: rgba(232, 220, 196, 0.5);
        --rubric: #D9735C; --verdigris: #7FB09E; --ochre: #D4A94A;
        --shadow: rgba(0, 0, 0, 0.7);
    }
}
:root[data-theme="dark"] { /* same values as the media query block */ }
```

### Rules

- One accent. `--rubric` is the only "look here" colour, and red means you: h2 words are ink with only the `§` rubric, avatar letters are ink, DM names are ink with a rubric crown (`♛`), and other players' "no reply yet" is muted. Rubric is the viewer's own awaited reply ("Your reply?"), a text link, the Pitch status, a destructive action, an error or the active nav underline. Verdigris and ochre are only for state (success / tentative), never decoration.
- The disabled look is a dashed outline with muted text, never a fade (`opacity` drops text below 4.5:1).
- Every token pair used for text meets 4.5:1 contrast on `--bg` in both themes. Check any new pairing.
- Inverse elements (Action buttons) use `background: var(--ink); color: var(--bg)`, which flips correctly in dark mode.
- State is never shown by colour alone: pair it with a glyph (`✓ ? ✗ ✦ ● ◐`), a border style (solid / dashed / dotted) or strikethrough.

---

### Trying palettes (palette lab)

To try colours on the real site, open any page with `?palette` (or press Alt+Shift+P). A floating panel (fixed neutral colours, appended to `<html>` so Turbo Drive keeps it) lets you pick a palette, edit every token live for the current mode (light or dark, following the theme toggle), copy or paste a palette as JSON, and reset. Nothing is stored server-side: the choice is in localStorage (`waystone-palette`, `waystone-palette-custom`, `waystone-palette-lab`), and while an override is on a "Palette: name" pill stays in the corner.

- The site's palettes (Bordeaux velvet, Tailor's cloth, Scriptorium) are in `static/palettes.css`; the lab reads their values from that stylesheet, and picking one only sets `data-palette` on `<html>` (`theme.js` sets it again before first paint on every page).
- `static/palettes.js` holds the experiments: `{ id, name, note?, light: {token: value}, dark: {...} }`, token keys without `--`, any CSS colour as value. Partial palettes are fine; a missing token keeps Scriptorium's value. `theme.js` puts the chosen one in `<style id="ws-palette">` before first paint (`!important` declarations, including the `.codex-page` and `.page-game` scopes). `static/palette-lab.js` is the lazy panel.
- Workflow: send a screenshot of colours, a new entry is appended to `static/palettes.js` with light and dark values, pick it in the lab and browse. One that should stay becomes a `[data-palette="id"]` block in `palettes.css` (and a name in `CSS_NAMES` in `palette-lab.js`).

## Typography

Five families, vendored as woff2 under `static/vendor/fonts/` (SIL Open Font License, latin and latin-ext subsets) and declared with `@font-face` at the top of `styles.css`. Pages need no font link, and nothing loads from a third party at runtime.

| Role | Family | Use for |
|------|--------|---------|
| Text (`--font-text`) | `'Inter', system-ui, sans-serif` (upright as one variable file, weights 100–900; 400 italic) | Everything by default: body, labels, buttons, badges, inputs, dates |
| Title (`--font-title`) | `'IM Fell English SC', 'Waystone Fell', serif` | Page titles (`.page-title`, h1), the main navigation (`.nav-item`) and codex book covers. Waystone Fell holds the Latin Extended letters IM Fell lacks, composed from it by `tools/fell` |
| Display (`--font-display`) | `'Barlow Condensed', 'Arial Narrow', sans-serif` (one 600 file, declared for 400–700 so nothing gets faux bold) | Card titles, modal titles, section headings, the month name, Codices titles |
| Mono (`--font-mono`) | `'IBM Plex Mono', 'Courier New', monospace` | Only where Markdown is written: the journal editor and its conflict text, the Codices editor and template text |
| Blackletter | `'UnifrakturMaguntia', serif` | The "Waystone" wordmark and the drop cap on fixed page titles. Never for a whole word other than the brand, never below 32px |

Inter and Barlow Condensed came from the Codices mock-up (D in `docs/design/mockups/codex-wiki.html`) and replaced IBM Plex Mono across the site because they read better; IM Fell English SC stayed for page titles and the main nav. The mock-ups drawn before that still show the old faces.

The drop cap goes only on fixed page titles (the Home greeting, Games, Profile, User Management, Change Password and similar). Never on anything that shows user content or a date: game and journal titles, the calendar's title, selected-day and session panel headings, "The company".

### Scale

Nothing is set below 13px, except the calendar cell's own tally and time (see Session replies). No uppercase and no letter-spacing anywhere (the `❦ ❦ ❦` ornament keeps its spacing). The Codices are the exception: their props labels, box headers and graph filters use uppercase with a little letter-spacing, as in their mock-up. Weights are 400, 500 and 600 (no 700).

| Element | Family | Size | Weight | Notes |
|---------|--------|------|--------|-------|
| Wordmark (header) | Blackletter | 34px (28px on phones) | 400 | |
| Page title (h1) | Title | 44px (drop cap 56px in `--rubric`) | 400 | |
| Section heading (h2) | Display | 25px, `--ink`, prefixed with a rubric `§` | 400 | |
| Card / modal title | Display | 27px / 32px | 400 | |
| Navigation | Title | 21px (19px on phones) | 400 | |
| Body | Text | 16px, line-height 1.65 | 400 (dark 370) | dark mode adds 0.01em tracking |
| Date heading (panels) | Text | 22px | 600 | "Friday 20.11.2026" |
| Month header | Display + Text | name 30px; year 18px, `--muted` | 400; 500 | "November" 2026 |
| Meta / small | Text | 14–14.5px, `--muted` | 400 | |
| Game system | Text | 14.5px italic, `--muted` | 400 | |
| Eyebrow / kicker | Text | 14px, `--muted` | 400 | sentence case |
| Badge / status tag | Text | 13.5px | 400 | |
| Form label | Text | 14.5px, `--ink` | 500 | |
| Form hint | Text | 14px, `--muted` | 400 | |
| Button | Text | 14.5px (reply buttons 15px) | 500 | |
| Weekday header | Text | 14px, `--muted` | 400 | |
| Pending notice | Text | 14.5px, `--rubric` | 600 | must still fit the banner's notice row |

On screens ≤ 768px drop h1 to 34px and card titles to 23px.

**Reading in dark mode** (mock-up `docs/design/mockups/dark-reading.html`). Light text on a dark ground glows and looks heavier than dark on light, so dark mode reads a little lighter and looser: body text at weight 370 with 0.01em tracking (`--text-weight` / `--text-tracking` in `styles.css`, set by the same selectors as `color-scheme: dark`), and the dark palette blocks have a dimmer `--ink` (12% toward the ground), a lighter `--muted` and calmer grounds (`--bg`/`--surface` at 55% chroma). Rules that set `font-weight: 400` themselves (titles, small labels) stay at 400. Line height 1.65 is the same in both themes.

---

## Layout & Spacing

- **Page width**: content in a centred column, `max-width: 74rem` (1136px of content), `padding: 0 24px` (16px on phones); the header matches it so nothing shifts between pages.
- **Narrow pages** (login, change password, forms): `max-width: 420px`.
- **Spacing scale** (multiples of 4px): 4, 8, 12, 16, 24, 32, 48, 64. Card padding 22–24px, grid gap 28px, page sections 32–40px apart.
- **Card grid**: `grid-template-columns: repeat(auto-fill, min(100%, 360px)); gap: 28px;` (1.75rem), centred. The Games page uses `.container--wide` (`max-width: 74rem`), which fits three per row. It goes to one column on its own on phones.
- **Units**: sizes in this guide are given in px for readability. The CSS writes them in rem (px / 16), with hairline border and outline widths kept in px.
- **Breakpoint**: `@media (max-width: 768px)` for header stacking and type scale-down.
- **Rules**: a `3px double var(--ink)` rule closes the header. Hairlines (`1px solid var(--line)`) divide content within cards. A plain `1px solid var(--ink)` separates major sections.
- **Corners**: always square. `border-radius` only on the round unread-count dot.

---

## Components

Keep the existing class names (`.header`, `.nav-item`, `.message`, `.campaign-status-badge`, `.status-*`, `.module-card`, `.danger-zone`, …) and restyle them. Markup changes only where the design needs new structure: the shared header, page titles, and the banner game cards (cloth, headpiece and the notice slot are built in `campaigns.js`).

### Header & navigation

Wordmark left, nav centre, then the theme toggle, the inbox and the user menu, all on one row closed by a double rule. Flex-wrap so it stacks on phones. The page title moves out of the header into the page body as an h1. The header is the same on every page that has a nav, and its width never changes (the game page does not widen it).

```css
.header {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px;
    max-width: 71rem; margin: 0 auto; padding: 28px 0 18px;
    border-bottom: 3px double var(--ink);
}
.logo { font-family: 'UnifrakturMaguntia', serif; font-size: 34px; color: var(--ink); text-decoration: none; }
.nav-item {
    padding: 6px 0; color: var(--muted); text-decoration: none;
    font-family: var(--font-title); font-size: 21px;
    border-bottom: 2px solid transparent;
}
.nav-item:hover { color: var(--ink); }
.nav-item.active { color: var(--ink); border-bottom-color: var(--rubric); }
```

**User menu.** There is no Profile nav item and no Logout button. `.header-right` holds the theme toggle, the inbox and a native `<details class="user-menu">`: its `<summary>` is a 32px avatar square (the uploaded avatar, set by `refreshHeaderAvatar()` in `theme.js`, else the first letter of the display name in the display face, in `--ink`), the name and a small caret. The panel holds a Profile link and a "Log out" button that calls the page's own logout handler. `theme.js` closes it on a click outside and on Escape.

**Phones.** Row 1 is the logo (28px), the icons and the avatar with the name hidden; row 2 is the nav (19px). That is about 90px in all, instead of the old 190px. The theme toggle stays visible.

The logo mark is the standing-stone from the mock-ups: a tapered stone with a downward rune, on a ground line. It is the `--stone-mark` mask in `styles.css`, coloured by `currentColor`, next to the wordmark (and above it on the login page). Unread inbox count: a 19px `--rubric` circle with 13px `--bg` text. The inbox panel header has an "Only unread" checkbox (on until turned off, kept in localStorage) next to "Mark all read", and a footer with "‹ Newer", the range and "Older ›" shows 10 notifications at a time. Each row is a link (`a.notif-item`, no underline) to the place of its event.

### Page title

```html
<h1 class="page-title"><span class="drop-cap">G</span>ames</h1>
<p class="page-subtitle">6 games, 1 awaits your reply</p>
```

The drop cap goes on fixed page titles only (see Typography). Titles that show a game's name, the calendar's title and every panel heading have none. The subtitle summarises the page in one line, and counts what awaits the viewer when that's above zero.

### Home

Player first (spec `docs/design/player-home.md`, mock-up `docs/design/mockups/home-player.html`). Greeting h1 "Welcome, {name}" (blackletter W), a one-line subtitle that sums up what is on ("Age of Sojourn is in session now. One poll awaits your reply. Your next game is on Friday 13.11.2026."), then, full width, the Getting started box and At the table now, then two columns (one on phones, in the same order). Fed by `GET /api/agenda` (`api/agenda.go`, `api/agenda_home.go`), which Home refreshes every 60 seconds while the tab is visible and on the `notifications:new` event; Unread comes from `GET /api/notifications?unread=1&limit=5` and also refreshes on `notifications:read`. Every section is left out when it has nothing to show.

- **Getting started** (`.home-start`, a 1px hairline box): shown until every applicable step is ticked or the user presses "Hide for good" (then never again, stored on the account). Steps: Link Discord (left out where linking isn't set up), Find a game, Choose a character. A newcomer who is in no game sees the full look: a numbered list (`.home-steps`, the number in the display face, a done step ticked with an SVG check and struck through, the current number in rubric), pending sign-ups as "Waiting for ♛ X to accept you into Y" and up to three Open to join cards. Anyone in a game sees one row of ticked and unticked labels and the button of the first open step.
- **At the table now**: one card per Confirmed, non-manual session between its start and end in a game the viewer plays, runs or follows. It is the only filled block on the page: `--verdigris` with `--bg` text (5.9:1 in parchment, 7.7:1 in candlelight). It carries a "● In session" marker (so the state never relies on colour), the game title as a link, "Began 18:00 CET, ends 22:00, 1h 20m left", "♛ DM", the avatars of who accepted, for players "Your reply: …" and "You play {character}", and an "Open the game" button next to a "Discord #channel" outline button when the game has a channel. Directly under the card sits "Catch up before you play": the game's Previously entry. Its `--bg` links keep the focus ring in `--bg`.
- **Main column:** `§ Your next session` (`.next-card`, a 1px ink box): the soonest Confirmed session in a game the viewer plays or runs, with a role chip ("You play", or "♛ You run this"), the red-letter date (rubric weekday, the day number in the text face at weight 600, then "12.2026"), the game title, "Friday 05.12.2026, 19:00–23:00 CET, in 2 days", "♛ DM, Session N, Discord #channel" and three columns (player: Your reply with a glyph and word plus Change, Who's coming as avatars marked ✓ or ?, You play with the character or "Choose your character"; DM: Replies as counts, Who's coming) and the buttons Open the game, Read last session and Add to my calendar app. Then `§ Waiting for your reply`: red-letter date cards, one per **poll**, with Yes / Maybe / No posting to the session's `/responses` endpoint (the card stays until every date is answered). Then `§ Previously`: the latest played session of each live game the viewer plays or runs whose codex they can see, the first in full (`.prev-entry`, a 3px double ink rule on the left: eyebrow, journal name or "Session N", about 300 characters of plain text, "Read the whole entry", "At the table: …"; or "No write-up for Session N yet" with "Write it" for editors of the codex), the rest as one line each (at most 5). Then `§ Your characters`: a card per active character ("Playing in {game} (Alive)") and a dashed rubric "Choose your character" card per accepted game without one.
- **Side column:** `§ Unread` (the five newest, worded like the header inbox, with "Open the inbox" opening the header dropdown), `§ Coming up` (Confirmed sessions after the next one, each as the game and then "date, time, reply"; a "Times are shown in CET" note and the calendar link), `§ Your games` (role and status, "All games"), `§ Open to join` (up to 2 cards, "All games" and "N open to join"; left out while the full Getting started box shows them) and a line pointing to Discord.
- Suggested sessions are availability requests: only a game's players and DM see them. Followers see Confirmed sessions only (in Coming up). Manual, Cancelled, Finished and Cancelled-game sessions are left out. State never rests on colour alone: replies carry a glyph and a word.

### Games page

Three sections, each with a count and hidden when empty: `§ Thy games` (the viewer is the DM or a player), `§ Open to join` (not a member; sign-ups open, or the viewer's own sign-up is waiting) and `§ Other games`. The first two show banners (each section is its own banner grid, see `BANNER_DESIGN_GUIDE.md`). Other games are compact ledger rows (`.ledger-row--game`): type icon, title as a link, system, ♛ DM, status badge and Follow / Unfollow. That section is collapsible, open by default, and the choice is remembered in `localStorage` (`waystone-other-games`); a link to a row inside it (`#campaign-{id}`) opens it. Within a section, banners keep the needs-action-first, then status order. "+ Register game" is the page's Action button. With no games at all the page invites the viewer to register one.

### Game page

A normal page, not a sheet: a breadcrumb, then the head, then the two panes. The head has the kicker (type icon, "Campaign, D&D 5e", status badge), the h1 (no drop cap), the lede and, for members, one "Calendar" button at the top right; one `1px` ink rule closes it. The tale and the chronicle sit on the left, the session panel on the right, split by an ink rule.

- **Ahead** is a ledger of buttons, one per upcoming session, and one per open poll of several dates (date column = the range "11.12.2026 – 16.12.2026", time column "3 dates", a dashed "Poll" tag, and "Your reply?" in rubric until every date is answered, then "Replied"; phones show "Poll, 3 dates" in the counts column). Selecting a poll shows its poll card in the panel, and the compact reply block lists a reply row per date. Per session: date, time, status tag, "3 aye, 1 no reply" and the viewer's reply ("✓ Aye", "? Perhaps", "✗ Nay", or "Thy reply?" in rubric). The selected row uses the folio fill and a `2px` rubric inset outline. Visitors see no counts and no reply. There is no cell grid, legend or reply key on this page.
- **Played** is one `<li>` per session: a single `<a class="game-entry">` card (number, date, time, attendees, and the journal line) that is the whole link to the session's codex page, with folio fill and underlined entry title on hover and a rubric focus ring. With no entry yet, an editor of the codex gets the same card as a button that starts the entry ("Write the entry"); anyone else gets plain text, no hover. A `...` button beside the card (`.row-menu`, outside the link) opens a menu: Edit attendance (DM; "Edit session" for hand-recorded), Write the entry, Entry history, and Delete session (hand-recorded only, danger, after a confirm). It closes on Esc and outside click, arrows move. Played sessions do not open in the panel; only Ahead rows do.
- **Leave this game** is a text link under the panel, for players, and uses the confirm dialog. The panel opens on "Who's playing" (players with how many played sessions each attended, then the codex as a book from `codex-books.js`, linked to the codex, when the viewer can open it); a selected Ahead row shows a text link "Back to who's playing" above it. Follow, Sign up, Sign-ups, Edit and Delete game stay in the panel's foot.
- **At ≤ 900px** the layout stacks. A compact reply block sits directly under the lede for the session the viewer owes a reply on (date, status, "18:00–22:00 CET, proposed by ♛ X. 1 aye, 3 no reply.", a "Who?" link to the roster and Aye / Perhaps / Nay). It is hidden on wider screens. The tale folds to three lines with a "Read the whole tale" link when it is longer. The panel's session details and company sit below the chronicle. On phones Ahead drops the time and status columns.

### Breadcrumb

Every page below the Games page, and the change-password page, opens with `<nav class="game-crumb" aria-label="Breadcrumb">`: 14.5px links separated by ` › `, and the current page last as plain text with `aria-current="page"`. It replaces the × close link, which the game page no longer has. Pop-ups keep their ×. The change-password page also shows the main nav (no item is active, since Profile lives in the user menu), except on a forced change, where neither appears.

### Game journal

Each played session can have one entry, written in the game description's Markdown (`renderMarkdown` in `campaigns.js`, `.game-text`). The mock-up is `docs/design/mockups/game-journal.html`.

- **Titles:** "Game 31: Name", set as the game title (no drop cap), the number in the text face (`.t-no`, because the display face's old-style numerals make "31" read as "3I"), then the optional name. The number comes from the session and is never stored.
- **Pages:** `/games/{id}/journal/{sessionId}` (entry), `/edit` and `/history`, one page with a title block under the breadcrumb and, as on the calendar page, two panes split by an ink rule. The pane rules are scoped under `.journal-page` (`ins` and `del` are the diff colours: verdigris underlined, rubric struck through).
- **Played rows:** the `<li class="game-row">` holds the session button and, under it, `.entry-line`: the entry title as a link plus a "Penned by … · amended by …" byline (one dot is legal in a byline), or "No entry yet" with a "✎ Write the entry" link for members. Hover and selection sit on the row. The same block is the first card of the session panel (`.panel-journal`, ink border).
- **Entries on cancelled sessions** are one muted line under Played (`.entry-cancelled`). Their page is read-only.
- **Editor:** name, text and preview side by side (Write/Preview tabs at ≤ 768px), an optional note, one `.notice` for errors. A failed save never discards the draft. Unsaved text stays in its tab, marked with an asterisk; only leaving Codices, or closing that tab, asks first.
- **Combine your changes:** one card per conflict, each with Yours and the other scribe's version as word diffs and a row of picks (Keep yours, Keep theirs, Keep both when both added, Combine by hand). A rubric border means undecided, a hairline means decided. The merged entry shows below, and Save stays disabled until every conflict is decided.
- **History:** revisions newest first with a +/- word count, and the selected one as a diff against the one before, or its full text. Restoring asks first and saves a new revision. The newest 200 revisions are kept, and the page says so once older ones are gone.
- **Buttons:** the three `.btn` types (see Buttons); Delete is Danger and asks first in the game page's confirm modal. Errors are plain and precise.

### Codices

The Codices index (`/codices`) is the lore wiki, built on the journal's page styles (`<body class="journal-page codex-page">` plus `codex.css`). A codex is a folder of pages: a page lives in exactly one codex (there is no Unsorted folder), and a `[[Title]]` link only reaches pages of its own codex. Home shows each codex as a bound book (see `CODEX_BOOK_DESIGN_GUIDE.md`) and recent changes, with a dashed blank book, "Make the first codex", while there are none; a codex page (`/codices/c/{id}`) lists its folder tree and pages (a flat list while filtering), **Wanted pages** (link targets nobody has written yet) and recent changes.

**Layout (`.cx-*` in `codex.css`):** below the site header sits a dark **top bar** (the guide's ink on parchment, a deeper brown on candlelight, with a `--cx-bar-accent` underline): the Codices label, a codex picker ("Switch codex"; "All codices" on Home) and search over titles and aliases (`/` focuses it; Enter opens the first hit). The bar also holds the **page width** picker (Thin, Medium, Wide; icons only at ≤ 1180px, hidden at ≤ 900px; kept in localStorage `codex-page-width`), which applies to every Codices screen, the editor included: Thin is the screen's own width (`--cx-thin`), Medium at least 75% of the main column, Wide all of it. Codex and page screens are a three-column shell: the **folder tree** in a `--folio` left nav (each row led by a lined icon, `.cx-ty`: folder open or closed in ink, article, timeline or map in muted; current page marked with a rubric edge, a "This codex" group with Codex home, Tags, Wanted pages and Recent changes), the main column, and a right **side panel** of boxes with dark headers (Outline, Linked from, Wanted pages; the codex screen shows Wanted pages and Recent changes). A strip of **page tabs** (last six pages of the codex, kept in localStorage) tops the main column on every screen but the Codices home and stays under the top bar while the page scrolls: square **folder tabs** standing on a hairline, idle tabs one step darker than the strip (`color-mix` of `--ink` into `--folio`) with a `--line` outline and a visible ×, the active tab in `--bg` with no bottom edge (joined to the page) and the rubric bar on top that slides (`placeInk`), a pinned non-closable **⌂ Codex** tab (active on the codex screen; icon only once there are more than two page tabs), a dashed italic ghost tab "Pages you open appear here as tabs" while there are none, and a square **+** at the right end that opens New page (an icon-only toolbar button, outside the `.btn` system, `aria-label="New page"`). When the tabs overflow, the scroller fades at its edges, ‹ › arrows and a "▾ N" list of all tabs appear, and the active tab is scrolled into view. A tab whose page has unsaved changes carries a rubric asterisk after its title. The two side columns are dragged wider or narrower by their inner edge and hidden by the small arrow on it; a hidden one leaves a narrow strip with an arrow and its name (not on phones). A page has the title, one action row (Read, shown only in Edit and History to go back to the article; Edit; History; and a **More** menu for Rename, Aliases, Change folder, Move, Copy page…, Calendar… (timelines only), Save as template… (articles only), Delete; only what the viewer may use), a Properties list, then the article, whose `#` headings (`h3.md-h1`) are 30px without a band, closed by a 3px double ink rule, and whose `##` headings are banded with `--folio` and a rubric edge (24px); `###` is plain 20px. The outline indents one more level when a page uses `#`. Hovering an existing link with a mouse shows a **preview card**. Edit and History use the nav and the wide main column without the side panel. Below 1180px the side panel stacks under the article (the article gets a Contents box in place of the Outline); below 900px the nav becomes a **drawer** opened from the top bar (it only animates after the first open).

- **Link states** (state is never colour alone): an existing page is a rubric text link with a solid underline, as links always are. A missing page is `--muted` text with a **dashed** underline and the title "No page yet. Click to create."; clicking opens the create dialog in the same codex. Old revisions show links as plain dotted underlines because their status is not known. The editor marks `[[links]]` the same way (`.cm-wikilink`, `.cm-wikilink--missing`).
- **Tags** are square `--folio` chips with a `--line` border (`.cx-chip--tag`); a chip is a link to `?tag=` on the codex page, which lists the pages with that tag (the current tag's chip gets a rubric underline). A page's Properties list has a Tags row that, for editors, is one inline field: chips with a × (remove from the page only), then an input (Enter or a comma adds, Backspace on an empty input removes the last chip) with a list of the codex's tags that match, each with its page count, plus "New tag “…”"; it saves at once, and a tag left on no page and no template is deleted from the codex. See-only viewers get plain chips. The left nav's "This codex" group has a Tags entry with a count; the Tags section of the codex screen lists each tag with its page count and, for editors, Rename (a dialog), Delete (confirmed, saying how many pages lose it) and an inline "New tag" field (Enter creates).
- **Pictures** (`![[file|caption]]`): a picture-only paragraph is a `figure.cx-figure` floated right (18rem, full width on phones) with a muted caption; two or more in a row form a `.cx-gallery` grid (cropped 8:5 cells). A picture inside a text line is an inline button, an unknown name is a dashed muted "Missing image: name" box. The page's cover sits at the top of the Properties box. Every picture is a `button.cx-img-btn` that opens the native `<dialog class="cx-lightbox">` (image, caption, "name · w×h" (a caption, so one dot is legal); Esc, the × or a click on the backdrop closes, focus returns). The editor has an "Add image" button above the text, a dashed drop zone below it (drop, paste and "choose files" also work on the text itself), and an "Images on this page" grid of thumbnails with Insert, Set as cover (a rubric "Cover" flag, or Remove cover) and Remove. Images and the cover save at once, the text with Save changes. In CodeMirror `![[...]]` is muted (`.cm-imgref`), not a link.
- **Templates and copying:** these are form dialogs on the shared `.modal`, the wide ones (`.cx-dlg--wide`, 56rem) for New page, Templates and the template editor. **New page** (the nav's "+ New page", a missing link, a wanted page, a folder's "+ Page") has Title and Folder on one row, then two columns: **Start from** (a `role="radiogroup"` of `.cx-tpl-card` buttons in two groups, "Built-in" and "This codex", each card a bold name over a muted one-line description; the chosen one has a rubric border and inset line, arrow keys move it) and **Preview** (the template's text rendered like the editor preview with the title and date filled in, an empty `[[ ]]` shown as a dotted "…", and "Adds tags: …" under it); below 760px the columns stack and the preview is short. A "Manage templates" text link sits under the cards, and Enter in the title creates the page. The left nav's "This codex" group has **Templates**: a list of rows (name, a muted "Built-in" or "by <name>" badge, description, tag chips, and text-link actions Use, Copy, and for the codex's own Edit and Delete), with "+ New template" and an editor (name, description, comma-separated tags, a monospace text area, a hint about `{{title}}`, `{{date}}` and `[[ ]]`) that has Back and Save template. Leaving the editor with unsaved edits (Back, Cancel, Esc, the backdrop or ×) asks "Discard your changes?" first. A viewer who can only see the codex gets the list without actions. **Save as template…** asks for a name, a description, Headings only or All the text (radios) and "New pages get this page's tags"; **Copy page…** asks for a title (prefilled "… (copy)"), a codex (only ones the viewer can edit), a folder and three checkboxes, Copy its tags, Copy its images and (only when the page has files, off by default) Copy attachments too with the count and size, and lands on the copy with a "Copied." toast. The More menu shows Copy page to anyone who can edit some codex and Save as template to editors of this codex.
- **Graph view and Local graph:** the nav's "This codex" group has **Graph view** (`/codices/c/{id}/graph`), and the page tabs get a plain "Graph" tab; the screen is the nav plus a wide main column (no side panel) with the title, a count line, a legend and a bordered **stage** (`.gv-stage`, rubric top edge, `--bg` ground) holding a plain SVG. Nodes are dots in the guide's inks by top-level folder in name order (`--g-0` verdigris, `--g-1` ochre, `--g-2` rubric, then mixes of those with each other or `--ink`, `--g-top` = `--muted` for pages at the top level); size grows with the number of links; a page not written yet is a hollow dot with a dashed `--muted` outline and italic muted label; the page you came from has a rubric ring. Lines are `--ctl` without arrows. Titles are `--font-text` at a constant size on screen with a `--bg` halo; below 60 pages they show always, otherwise on hover, selection and when zoomed in (the "Always show titles" filter). Hover (mouse only) fades everything but the page and its neighbours to 20%, a click opens the `.gv-card` (title in `--font-display`, folder path, tag chips, excerpt, link counts, a rubric **Open page** or, for editors, **Create page**). `+`, `−` and **Fit** sit top left, the **Filters** `<details>` top right (folded on phones, where the card becomes a bottom sheet). The page screen's side panel has a **Local graph** box (`.cx-box--local`) of the page and its neighbours with an "Open graph view →" line, hidden when the page has no links.
- **Timeline pages** (`tl-*`, `cx-kicker`, `cx-type` in `codex.css`; mock-up `docs/design/mockups/timeline.html`, layout B): a page has a type, Article, Timeline or Map, picked in New page with three `.cx-type` cards in a `role="radiogroup"` (rubric border and inset line when chosen; a timeline or a map hides the template columns and says it starts empty and the type can't change). A timeline shows a `.cx-kicker` (icon and "Timeline", muted caps) over its title, a rubric-primary **+ Add event** button (Edit is plain), the page's own text as an intro, then the events under a legend, newest at the top. The spine runs down the middle with a **double-ruled year box** (`.tl-yr`, sticky under the top bar on `--bg`) for each year with events and cards alternating left and right on hairline connectors; a **filled square** marks an event that has its own page (its title is a rubric link with the usual preview card, an excerpt and tag chips), a **hollow square** one without (state is never colour alone). More than 30 years between two years dashes the spine and says "N years earlier"; the list ends with "The earliest event" and a ❦ ❦ ❦ ornament. When the main column is under 560px (container query) the spine moves to the left and every card sits on its right. The side panel gets **Jump to** first (centuries with their years and event counts, the year in view marked by a rubric edge; hidden below 1180px like the Outline) and a linked page gets **On the timeline** (the timeline and the event's date, linking to its row, which flashes). **Add event / Edit event** is a form dialog: a page picker (combobox; the chosen page becomes a linked row with Unlink and gives the event its title), Title, Year / Month / Day (a negative year is before the era; month is a select of the calendar's names; day waits for a month), "Create a page for it" (an Event-template page in the Events folder, or at the top level) and Delete event (confirmed) at the left of the footer. **Calendar…** (More menu) takes one month name per line and the era and before-era suffixes, with a live example. Events save at once and are not part of History, which says so.
- **Map pages** (`mp-*` in `codex.css`; mock-up `docs/design/mockups/codex-map.html`): a `.cx-kicker` "Map", the title, History and More (Set scale…, Clear the scale, Replace image…; no Edit), then the **stage** (`.mp-stage`, rubric top edge, the image's own shape, following the page width), with the Properties under it. On the stage sit square `--bg` tools with an ink border: zoom, Fit and Full screen top left, Ruler (only with a scale) and a rubric **Add pin** top right, the scale bar bottom left, and a banner at the bottom while the map waits for something (place, move, measure, set the scale), with its buttons and Esc to leave. A **pin** is a square tile with a tail: its icon in `--pin-ink` on one of eight `--pin-*` colours (the same in both themes, because the map image doesn't change; they are free choice and never carry state), 18px on the whole map to 30px zoomed in. Its name is a `--bg` label with an ink border above it, at a constant size, **underlined when the pin has a page**; a label that would cover another label or pin hides until zoomed in, hovered or focused. The open pin has a rubric ring. A click opens the **preview** (`.mp-card`, a top edge in the pin's colour, beside its pin and clear of its label; a bottom sheet at ≤ 600px): name, description or the linked page's excerpt, icon and who added it, then Open page (rubric), Edit, Move and Delete. Move makes the pin dashed until Save: drag it, click its place or use the arrow keys (Shift for bigger steps). The **pin dialog** has the page picker, Name, Description, "Create a page for it", icons in four groups and colours as two radio groups, a live preview and the icons' credit line. The side panel has **Pins** (with a search box; a click flies there) and **Icons** (a toggle per icon in use: off is struck through, dashed and says "hidden"); a pinned page gets **On the map**. History of a map lists the pin changes with Undo and the images with Restore. The map is keyboard usable: Tab goes through the pins, Enter opens one or places at the cross (`.mp-aim`, shown while the map has the focus).
- **Attachments:** a page's rail has an **Attachments** box (`.cx-box--files`, every page kind, hidden for readers when empty): one row per file with the name as a `.cx-file` link (PDFs and images open in a new tab, the rest download), a muted line with size, who added it and the date, and for editors Replace and Remove text links plus Add files under the list. An upload shows a rubric-coloured `<progress>` and a status line naming the file. A file embedded in the text (`![[rules.pdf]]`) is a `.cx-file` link followed by its size in muted small text, and a removed one is the dashed `.cx-img-missing` chip reading "Attachment removed: name". The codex nav's **Attachments** screen (`/codices/c/{id}/attachments`) is a read-only ruled list (`.cx-files`: file, page, size, date; the rows stack under 600px) with an "N files, size" line. The editor lists the page's files under the image thumbnails with an Insert link (not on timelines).
- **Admin tabs (`.admin-tabs` in `static/admin.css`, the sheet all admin pages share):** Users, Access rights, Systems, Integrations, Discord and Consent are separate pages under one row of link tabs on a hairline, above the page title; muted, ink on hover, the current one ink with the rubric underline of the main nav. It tightens on phones so all six fit, and scrolls sideways below that.
- **Integrations (`/admin/integrations`):** admin-only, read-only table of users with two state columns, a symbol and words plus a muted line under it. Calendar link: "● In use" (read in the last 7 days), "○ Idle", "○ Not read yet" or "—"; Discord: "● @name" with the DM topics, "✗ @name" when DMs fail, or "—". The column heads count the users.
- **Access rights (`/admin/access`):** admin-only. Two `.card` tables in the admin-users table style: the Codices module (users × See Codices / Edit Codices checkboxes) and Codices (users × codices, each cell a No access / See / Edit select that is a chip by its saved level: No access is a dashed `--muted` outline, See an `--ochre` outline with a 10% tint, Edit filled `--verdigris` with `--bg` text; in a row without See Codices every chip is a hollow muted outline (the level is kept but has no effect)) inside an `overflow-x: auto` card so the grid scrolls on phones, never the page. Changes save on change with a short "Saved" toast; a failure reverts the control. A user without See Codices gets a muted "No access until See Codices is on" note; blocked users stay listed with a muted "Blocked". Codices pages hide every editing control the viewer lacks the right for (the API enforces it: 404 when the codex isn't visible, 403 when it is but not editable).
- **Game label:** the game page's kicker row shows a muted "Codex: <name>" (`.game-kind`) when the game has a codex: plain text for viewers who cannot open that codex (`codex.can_open` false); viewers who can open it get the codex as a book in the panel instead of a link here; nothing when it has none. A codex page does not list its games.
- **Stale save:** a rubric-bordered notice "§ X saved revision N while you were editing" (ink title, only the § in rubric) with a word diff (added underlined on a verdigris tint, removed struck through in muted ink) and the buttons "Save mine on top" (action) and "Discard mine" (danger, asks first). There is no merge screen.
- Editor, history, confirm and form dialogs reuse the journal and `.modal` components. Rename, Aliases and Move are separate dialogs, never part of the editor.

### Consent form

Mock-up: `docs/design/mockups/consent-form.html`; spec `docs/design/consent-form.md`. **Answer chips** (`.consent-ans .consent-a1`-`a4`, `a0` for unanswered) are one vocabulary on every screen and never rely on colour: glyph and number always (`✗1` filled ink, `!2` dashed ochre, `~3` ink on a `--ctl` border, `✓4` verdigris, `…` dotted muted); a rubric dot marks an answer changed in the last 14 days. The player's form (`.cf-*`, `/profile/consent`) is a matrix of four square radio buttons per topic, the chosen one filled with its colour (ink, ochre, muted, verdigris) and the rest outlined; at ≤ 640px the column heads give way to a sticky scale legend and short words ("1 Never"). A rubric "New" tag marks unanswered topics added since the form was started. Rubric means you: the Home card, the "✦" clash marks and the `✦ N` tab marker are the viewer's own. The game page has two **link tabs** (`.page-tabs.game-tabs`, Game | Content & consent) under the head; Content & consent holds the DM's content list as chips, the table's grid (`.cc-grid`, sticky topic column, scrolls sideways inside its frame, never the page) and Other topics.

### Buttons

One system, three types, called "Illuminated": `.btn` plus `.btn--action`, `.btn--plain` or `.btn--danger` (`static/styles.css`; mock-up direction A). A button is always one of these; links stay a separate single style (`.text-link`, rubric, underlined) and are for going somewhere. A link-styled button that does something (opens a dialog, saves, toggles) is a Plain button.

**Look (all three):** square, Barlow Condensed 600, uppercase, `letter-spacing: 0.1em`, 17px (`.btn--sm` 15px, min-height 32px), min-height 42px, a 1px border (drawn as a `border-image` so the hover can run metal along it). Two small gilt lozenges sit mid-edge on the left and right (`::before`/`::after`, 6px squares turned 45°), standing 4px outside the border: leave at least 0.75rem between buttons. No corner brackets.

| Type | Rest | Use |
|------|------|-----|
| `.btn--action` | `--ink` fill, `--bg` label, border `--ink`, light gilt | The main action of its row: Save, Create, Sign up, + New codex |
| `.btn--plain` | transparent, `--ink` label, `--ctl` border, gilt | Everything else: Cancel, Edit, Calendar, Follow |
| `.btn--danger` | transparent, `--rubric` label and border, rubric lozenges | Anything destructive or hard to undo: Delete, Remove, Kick, Leave |

**States:** hover is "molten lozenges" (only under `(hover: hover)`, so a tap on a phone leaves nothing glowing): the lozenges swell white-hot (`--btn-hot`) and melt into the side edges, the metal (`--mo`: `--btn-orn-hi` on Action, `--ochre` on Plain, `--btn-orn` gold around Danger's rubric fill) runs along the top and bottom border to the middle (`--m`, an `@property`, 0.4 s, starting at once so the metal is already pouring out as the lozenge bursts and the lozenge holds its glow until the metal has left it), the button flares, and while it stays hovered the edge is liquid: a 2px conic `border-image` turned by `--a` (2.6 s a turn) with a breathing glow. Leaving drains it in 0.18 s and the lozenges re-form with an exponential ease-out, no bounce (which also plays when a button appears). The fills change as before: Action goes to `--btn-ink-hi`, Plain gets a `--folio` fill and an ink border, Danger fills with `--rubric`. The liquid border is a discrete `border-image-source` transition (`allow-discrete`) and never a keyframe, because Firefox doesn't re-read `var()` inside a keyframe's image. Press drops the button 1px and darkens the fill with an inset shadow (`--btn-press`, `--btn-rub-press`). Focus is a 2px `--ochre` outline at 4px offset. Disabled is muted text on a dashed `--line` outline with no fill and no ornament, never opacity. Under `prefers-reduced-motion` nothing moves: the border just turns to metal and the lozenges hide on hover. Every label pair measures at least 4.5:1 in both themes (Danger pressed in the dark theme uses its own cream label on `#8F3524` for that reason).

**Rules:**

- **No icons inside buttons**, neither SVG nor glyphs (no check, pencil, bin, arrow). A leading "+" in a label ("+ New codex") is text and stays.
- **One Action per row, and it is the rightmost button.** Page header: [Edit (plain)] [+ New codex (action)]. Dialog footer: [Delete (danger), far left] ... [Cancel (plain)] [Save (action)], Cancel is always there. On phones the footer stacks full width (`.btn--block`) with the Action on top.
- **A Danger button always opens a confirmation first.** A button that is only reversible bookkeeping (Stop a jukebox, Retire a draft topic) is Plain, not Danger.
- **The confirm modal reverses the order** so nobody clicks through by habit: "Yes" (Danger) on the left, "No" (Action, the safe default) on the right and focused when it opens. The text is a question ("Delete X? This cannot be undone."). One shared dialog per page (`confirmDialog`, `askConfirm`; `confirmDialogMixin` in `campaigns.js`); a confirmation that is not about danger ("Confirm this session?") is an ordinary [Cancel] [Confirm] footer.
- Buttons in banners keep the banner layout (BANNER_DESIGN_GUIDE.md) but use the same classes; the banner's "Reply" is the one rubric-filled needs-action button. Out of the system: icon-only toolbar buttons, the Yes / Maybe / No reply buttons, chips, tree and list row buttons, segmented tabs.

### Form inputs

A ledger line, not a box:

```css
label {
    font-size: 14.5px; font-weight: 500; color: var(--ink);
}
input, select, textarea {
    font-family: inherit; font-size: 16px; color: var(--ink); background: transparent;
    border: none; border-bottom: 1px solid var(--ink); padding: 10px 2px;
}
input:focus, select:focus, textarea:focus {
    outline: none; border-bottom: 2px solid var(--rubric); padding-bottom: 9px;
}
input::placeholder { color: var(--muted); }
.form-hint { font-size: 14px; color: var(--muted); }
```

Textareas and multi-line fields may use a full `1px solid var(--line)` box. Inside modals fields are filled ledger cells (see Modals).

### Cards

**Game cards are banners.** Everything banner-specific (silhouettes, medallion, headpieces, aligned tracks, button rows, stretching construction, motion, states) lives in [`BANNER_DESIGN_GUIDE.md`](BANNER_DESIGN_GUIDE.md) and takes precedence over this section.

Other cards (`.card`, profile, admin) stay plain rectangles:

```css
.card, .campaign-item {
    background: var(--bg); border: 1px solid var(--line);
    padding: 22px 24px; display: flex; flex-direction: column; gap: 14px;
}
```

Order inside a game card: notice slot (the pending notice, or the variant's headpiece) → status badge + game system → title → summary → hairline → DM, player avatars, seats, sign-ups, next session → actions in a 3-column grid. Each part is one subgrid row (see `BANNER_DESIGN_GUIDE.md`).

**Needs your action** (unanswered session for a player, pending sign-ups for the DM): the card gets `.needs-action`, which turns the banner's outline rubric (see `BANNER_DESIGN_GUIDE.md`), plus a notice line:

```css
.pending-notice {
    font-size: 14.5px; font-weight: 600; color: var(--rubric);
}
/* content: "✦ A session awaits thy reply" / "✦ 3 sign-ups to review" */
```

Finished games are not faded: the title is `--muted` and the rest stays readable.

### Campaign status badge

Outlined, sentence case, a glyph before the label. Not clickable. Keep the existing tooltip (`data-tooltip`, `title`, `tabindex="0"`, `aria-label`) but drop the glow. Focus outline is `2px solid var(--rubric)`.

| Status | Glyph | Colour | Border |
|--------|-------|--------|--------|
| Pitch | `✦` | `--rubric` | solid |
| Ongoing | `●` | `--verdigris` | solid |
| On Hiatus | `◐` | `--ochre` | dashed |
| Finished | `✓` | `--muted` | solid |
| Cancelled | `✗` | `--muted` | solid, label struck through |

```css
.campaign-status-badge {
    font-size: 13.5px;
    padding: 1px 8px; border: 1px solid currentColor; background: none;
}
.status-pitch     .campaign-status-badge { color: var(--rubric); }
.status-ongoing   .campaign-status-badge { color: var(--verdigris); }
.status-hiatus    .campaign-status-badge { color: var(--ochre); border-style: dashed; }
.status-finished  .campaign-status-badge { color: var(--muted); }
.status-cancelled .campaign-status-badge { color: var(--muted); text-decoration: line-through; }
```

### Campaign type badge

On game cards the type is shown only by the banner medallion: no text label and no info dot. The medallion has a focusable hotspot with the `aria-label` and tooltip. The mark is an inline SVG, 28px (24px viewBox, `fill: none`, `stroke: currentColor`, `stroke-width: 1.5`, `aria-hidden="true"`, class `type-icon`). See `type-icons.png`.

| Type | Mark |
|------|------|
| One-shot | A single sword |
| Adventure | Crossed swords behind a shield |
| Campaign | A banner flanked by swords |

The paths live in `TYPE_ICON_PATHS` in `campaigns.js`. The Adventure shield path carries `.type-icon__fill { fill: var(--bg) }` so it hides the swords behind it.

### People

- **DM**: the name in `--ink`, weight 600, prefixed with a `--rubric` crown `♛`. The crown, not the colour of the name, marks the DM.
- **Players**: plain `--ink`, separated by commas.
- **User links** (`.user-button`): plain text in the role's colour with an underline on hover. No pill or box.
- Display name precedence: Name → Username. There is no nickname: the profile has the login username and one display name, edited in place by clicking the heading (a pencil shows on hover or focus, always on touch).

### Session replies & chips

One vocabulary wherever a person reads a reply state (the API values are unchanged):

| Reply | Glyph | Colour | Word |
|-------|-------|--------|------|
| Accepted | `✓` | `--verdigris` | Aye |
| Tentative | `?` | `--ochre` | Perhaps |
| Declined | `✗` | `--ink` | Nay |
| No reply | `…` | `--muted` | No reply yet |

When a Suggested session awaits the viewer's own reply, the word is "Thy reply?" in `--rubric`, weight 600. On a Confirmed session it stays a muted "No reply yet", because nothing is being asked of them. Other players' silence is muted. In the calendar `✓` and `✗` are inline SVG (`REPLY_GLYPHS` in `campaigns.js`), because the text glyph falls back to a font where the check reads like a root sign. The words come from `replyWord()` in `campaigns.js`.

Reply buttons sit in a 3-column grid, min-height 46px. The user's current reply is filled with its colour (`color: var(--bg)`), the others are outlined. Nay is outlined in `--ctl` with ink text and, when chosen, fills with `--ink`.

**Dates and times** are written one way everywhere, whatever the browser's language: `DD.MM.YYYY` and the 24-hour clock ("25.12.2026", "Fri 25.12.2026", "25.12.2026 19:00"). Only the fmt helpers at the end of `theme.js` format them (`fmtDate`, `fmtDay`, `fmtTime`, `fmtStamp`; Go: `api/dates.go`), never `toLocaleDateString`. Month names stay in month headings ("December 2026"). Never use a visible `<input type="date">` or `type="time"`: the browser writes those in its own language. A date field is a text field with the `.date-field` calendar button, a time field a text field with the placeholder HH:MM (`takeDay` and `takeClock` in `campaigns.js` read what is typed, "1930" included).

Times carry the session's own zone abbreviation ("18:00–22:00 CET", from `Intl.DateTimeFormat('en-GB', { timeZone, timeZoneName: 'short' })`, shown as stored and never converted; no label when the session has no zone), via `zoneAbbr()` in `campaigns.js`.

Calendar day frames (the session fills the day; sizes scale with the cell in `cqw`):

| Session | Style |
|---------|-------|
| Confirmed | Solid `--verdigris` frame, 10% tint mixed with `--bg` |
| Suggested | Dashed `--ink` frame |
| Strong candidate | Verdigris marching dashes plus a `✦` in `--rubric` |
| Cancelled | `--muted` frame, struck time, the word "cancelled", no counts |

`.chip-*` remains for the status tags in the day panel and the agenda rows.

Calendar grid: hairline cells, out-of-month days at 35% ink, selected day `background: var(--folio)` with a `2px solid var(--rubric)` inset outline. Days are square, and the month's width follows the viewport's height (the calendar is its own page, `/games/{id}/calendar`, which scrolls when the month is taller). A day with a session holds a frame inset from the hairlines: the day number, the **start time only** and a four-column tally (accepted, tentative, declined, awaiting, zeros included) with a hairline above it. The checkbox "Show who hasn't replied yet" in the month header (default on, kept in localStorage `waystone-cal-pending`) drops the awaiting column, and the three answers then get bigger numbers (`.no-pending`). The tally keeps its colours and its `cqw` sizes: this is an explicit decision, and the two-number cells in `ux-game-calendar.dc.html` are superseded. These cell sizes are the one place text may go below 13px. Narrow cells (≤ 85px) show only the start time, accepted and awaiting. Today's date number is a filled `--ink` square with `--bg` text, also inside a session frame. The first planned session fills the cell and the rest show as "+N more". For a player who may reply (not the DM; not Cancelled, manual or past dates) the Yes, Maybe and No cells are reply buttons (`.is-vote`: pointer cursor, `--folio` hover, 2px ink focus ring, `aria-label` "Reply Yes to Fri 25.12.2026", `aria-pressed`); the viewer's own answer is boxed with a 2px `--rubric` inset line (`.is-mine`, rubric = you), counts change at once and roll back with an error toast, and a click never selects the day. On a pointer hover or keyboard focus (`@media (hover: hover)`, off under reduced motion) the session frame pops out of the grid as a card: `scale(1.6) translateY(-4px)` with a deep shadow, 0.2 s, the cell raised above its neighbours (the cell has no `overflow: hidden`); edge cells grow inward (left column from the left, right column from the right). Not in narrow cells (≤ 85px), on a cancelled day or while picking. The awaiting cell is never a button, and in narrow cells (≤ 85px) the buttons are inert and a tap selects the day. A poll date's day panel shows only that date, under the heading "Poll A, date 2 of 3, 21.12.2026 – 26.12.2026". Zero counts stay at full `--muted` at weight 400, never reduced opacity (that drops the contrast below 4.5:1). The month header is the name in the display face and the year in the text face ("November" 2026). The legend (■ confirmed, ▢ suggested, ~~cancelled~~) sits right of the month name, and a reply key (✓ said aye · ? perhaps · ✗ nay · … no reply yet · ✦ strong candidate) sits under the grid. "Add to my calendar app" is a text link beside the title.

Picking mode: the DM's "Suggest dates", "+ Suggest session" and Copy all put the calendar into picking mode, with a `.calendar-paste-bar` (rubric hairline border) stuck to the top of the side panel, so it stays in view while the page scrolls. It holds the label, a note, a `.pick-list` of the picked days (with the preset time) and Cancel (Esc) / "Next: set times (N)". The reply key hides while it's up. Free days in the shown month get a `+` in `--rubric` and a copy cursor, blocked days (past, already holding a planned session, or already in the poll when adding) get a not-allowed cursor, and picked days are filled `--folio` with the selection outline and a `✓`. The DM can change month while picking. The bar's note explains why a day was refused. Never use dashed outlines for this: dashed means Suggested. Esc or Cancel leaves the mode, and nothing is created until the DM presses the dialog's "Suggest N dates". The dialog (S/M width, bottom sheet on phones) has a `.poll-row` per day: date, time input, length select, × (rows stack on phones), "Use the first row's time for all", "Back to the calendar" and one shared Timezone.

Poll tag: each open poll of several dates with a date in the shown month gets a letter (A, B, ... by first date, per month view, never stored), shown as `.day-poll-tag` in its cells: an ink outline with ink text, never filled (a filled ink square is today), plus "1/3" that narrow cells drop. The cell's `aria-label` and `title` add "Poll A, date 1 of 3" after the "Suggested HH:MM-HH:MM: ..." prefix. Hovering or selecting a poll day outlines its sibling days (`2px` `--ctl`, solid). The legend has a sample tag. A one-date poll has no tag, letter or poll chrome.

Poll card (day panel, game page panel): one `.poll-card.is-poll` round every upcoming date of the poll, with the heading "Poll A, 3 dates, 11.12.2026 – 16.12.2026", a `.panel-session` per date (the selected day's date on `--folio`) and, for the DM, "+ Add a date", "Repeat…" and "Withdraw poll" in the foot (Confirm and Withdraw per date). "Repeat…" opens an S-width modal (Every, Post, the pattern, Cancel + "Repeat"). On the game page the DM also gets one muted line under the panel, "New poll every week: Fri 19:00, Sat 14:00. Next posted Mon 01.12.2026.", with Edit, Pause/Resume and Stop as text links (`.game-repeat`). The rubric frame is on the card while the viewer owes a reply on any date. The month agenda lists a poll as one row.

Strong candidate: a Suggested session whose accepted players are over 70% of all players. Awaiting players count in the total, and exactly 70% does not qualify. The panel says it in a line ("Strong candidate: 5 of 6 accepted"), and so do the cell's `aria-label` and `title`.

Roll call (day panel): one row per player, ordered Aye, Perhaps, Nay, No reply yet. Each row has the avatar with its reply-coded border, the name, which wraps and never truncates, and a fixed-width reply column.

The day panel heading has an eyebrow ("Selected day" / "Month agenda") over a text-face heading (date headings are weight 600, 22px, with no drop cap). A suggestion the viewer hasn't answered gets a `--rubric` frame, like a card that needs action.

Counts on buttons (pending sign-ups, unanswered polls) are a small rubric tab on the button's top-right corner, so the label keeps its single line.

### Modals

Mock-up: `docs/design/mockups/modals.html`.

- **Scrim**: `--scrim` (`rgba(43,36,28,0.55)` light, `rgba(0,0,0,0.74)` dark). `--backdrop` is only for the Codices nav scrim.
- **Sheet**: `--bg` with a `1px solid var(--ink)` border, a hairline `outline: 1px solid var(--line)` at 4px offset, and the one shadow in the app (`0 1.5rem 4rem var(--shadow)`). The sheet scrolls; the header and footer stay put (sticky).
- **Header**: a `--folio` band closed by one `1px solid var(--ink)` rule. Eyebrow + display title (1.75rem) on the left, a square `×` close (40×40, `aria-label="Close"`, hairline-free until hover, then an ink outline) on the right.
- **Body**: padding `22px 24px 0`, 20px between fields. Labels are 15px, weight 600. Confirm text is 16px `--ink`, never muted.
- **Fields**: filled ledger cells: `--folio` fill, transparent sides, `1px solid var(--ink)` bottom, 44px minimum height. Focus turns the border `--rubric` with an inset 2px rubric bottom line. Checkboxes, radios, files and the duration spinner keep their own look.
- **Footer**: a sticky `--folio` band that bleeds to the sheet edges, a hairline above. Order: [Delete (danger), far left] [Cancel (plain)] [Save (action), rightmost]. Buttons are at least 7rem wide; Cancel is always present. A confirm modal is the one exception: [Yes (danger), left] [No (action), right].
- **Widths**: S 28rem (confirms, create session), M 36rem (default), L 56rem (`.cx-dlg--wide`, Codices templates). The sign-ups modal is 40rem.
- **Codices**: the header wears the dark bar (`--cx-bar`, `--cx-bar-accent` 2px rule, uppercase 600 title).
- **Keyboard (one watcher in `theme.js` for every `.modal` and `.modal-overlay`)**: on open focus goes to the first field, or with no field to the safe default button ("No" in a danger confirm); Tab and Shift+Tab stay inside; Esc presses the dialog's own × (the topmost dialog only); focus returns to the opener on close. When the user typed in a dialog and its fields differ from those at open, Esc, ×, the backdrop and Cancel first ask the in-app "Discard your changes?" confirm (Yes danger left, No action right, focused), never `window.confirm`. A dialog with its own discard logic or a stored draft carries `data-own-discard`.
- **A dialog opens over the page it was opened from.** Opening one never navigates: Edit game and Sign-ups on the game page open there (they are shared mixins in `campaigns.js`), not on the Games page. A link may carry `?dialog=` only to open a dialog on the page it points to.
- **Backdrop and motion**: the scrim is also blurred (`backdrop-filter: blur(3px)`), fades in with the sheet rising 0.75rem over 180 ms (`dialog-backdrop`, `dialog-rise` in `styles.css`; the admin overlay and the codex lightbox reuse them); all of it is off under `prefers-reduced-motion`. Closing is not animated.
- **Phones (600px and below)**: a bottom sheet, full width, top border only, no outline. Buttons stack full width (`.btn--block`) with the Action on top.

### Messages

`.message` is a toast fixed to the bottom centre of the screen, above modals (`z-index: 2000`): `--ink` fill, `--bg` text, 15px, `role="status"`. It works the same on every page, including `.calendar-message` and `.journal-message`.

```css
.message { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2000; background: var(--ink); color: var(--bg); font-size: 15px; padding: 10px 16px; }
.message.success::before { content: '✓'; }
.message.error { border-left: 8px solid var(--rubric); }  /* "✗ …" */
```

Auto-hide after 5 seconds. Error text is plain and precise, no flavour copy. Messages are plain words, not raw API text: following shows "Now following {title}" and "No longer following {title}". On the Games page the follow toast has an "Undo" text button (`.message-undo`) that toggles back.

### Danger zone

`border: 1px solid var(--rubric)`, no fill, `§`-headed h2 in `--rubric`, danger buttons inside.

### Avatars

Square (no radius), `1px solid var(--line)` frame, `object-fit: cover`. Everyone has one: without an upload the avatar is the first letter of the display name (nickname → name → username), in the display face in `--ink` on `--folio`. The API sends it as `avatar_letter` next to `avatar_url` on every user object.

- **On game cards:** the DM's row shows their 30px avatar beside the crown and name, one link to the profile.
- **In lists** (game-card players): 30px avatars in place of names, linked to the profile, with the name as `title` and `aria-label`. Built by `userAvatarHtml()` in `campaigns.js`.
- **Next to a name** (sign-ups dialog): same 30px avatar, not linked.
- **Calendar replies** (the Roll call, beside the name): a 2px border shows the reply. Accepted is solid `--verdigris`, Tentative dashed `--ochre`, Declined solid `--rubric` at 60% opacity, No reply dotted `--muted`.
- **Profile**: the large avatar keeps its own size.

### Ornaments

- `§` prefixes section headings (h2).
- `❦ ❦ ❦` (muted, 12px letter-spacing) may close a long page or list. At most one per page.
- `— ❦ —` in `--rubric` may separate the brand block from a form (login).
- Ornament glyphs are `aria-hidden="true"` when purely decorative.

### Scrollbars

Every scroll container, the page's included, has the same scrollbar, drawn in `styles.css` from tokens. The mock-up with the rejected variants (Ink rule, Brass rod) is `docs/design/mockups/scrollbars.html`.
- **Shape:** a bookmark ribbon on a hairline (`--line`), 14px wide. The ribbon is `--sb-ribbon` with a `--head-rule` gilt stitch down the middle and a forked tail.
- **States:** it widens by a pixel each side on hover and turns `--rubric` while dragged. A horizontal bar has the same ribbon without the tail.
- **Colour:** `--sb-ribbon` is the band colour `--head` in light mode. In dark mode it is mixed with 28% of `--ink`, because the band colour sinks into a dark page. Every palette has the token.
- **Firefox:** it can only colour a scrollbar and make it thin, so there it is a thin `--sb-ribbon` bar on a clear track (`@supports not selector(::-webkit-scrollbar)`).
- **Hidden bars:** an element that hides its scrollbar (the codex tabs) keeps doing so with its own `scrollbar-width: none` and `::-webkit-scrollbar { display: none }`.

---

## Interactions

- Transitions: `0.15s` on colour, background and border only. No transforms, no shadows, no glow (banners excepted, see `BANNER_DESIGN_GUIDE.md`). The one continuous animation outside banners is the strong candidate's marching dashes (1.6s, stopped under `prefers-reduced-motion`).
- Hover changes fill, colour or the button ornament (see Buttons). Links underline.
- **Drop-down menus** unroll when they open: `menu-unroll` in `styles.css` reveals them from the top down over 0.26s while they settle 6px. They close at once. Every menu that opens under its button is in that one selector list (header user menu and inbox, the game page's row menu, the profile avatar menu, the Codices' codex picker, More menu and folder menu), and a new drop-down joins it.
- **Inbox envelope:** it rocks on hover. While the inbox is open, its flap swings up into a roof over the envelope, and it shuts again when the inbox closes (`notifications.css`).
- Both, like every motion here, are off under `prefers-reduced-motion`; the envelope then just shows open or shut.
- Focus: every focusable element shows `outline: 2px solid var(--rubric); outline-offset: 2px` on `:focus-visible`. Inputs use the rubric underline instead.
- Touch targets ≥ 40px, ≥ 44px for primary and reply buttons.

---

## Do's and Don'ts

✅ Use tokens, never raw hex
✅ Inter for all text, Barlow Condensed for headings, Fell for page titles and the nav, blackletter only for the brand and fixed page titles, monospace only for writing Markdown
✅ One accent (rubric), and red means you. State colours only for state
✅ Pair every state colour with a glyph, border style or strikethrough
✅ Square corners, hairlines, double rules
✅ Check both themes and phone width
✅ Stop any continuous animation under `prefers-reduced-motion` and keep the state readable without it

❌ No border-radius (except the unread dot), shadows, glows, gradients or textures (banners excepted, see `BANNER_DESIGN_GUIDE.md`)
❌ No parchment/scroll images, wax seals or fake aging
❌ No blackletter for body text, labels or anything that must be read quickly, and no display face for dates
❌ No new colours outside the token set
❌ No flavour copy in errors, validation or confirmations of destructive actions
❌ No more than one ornament line per page
❌ No uppercase, no letter-spacing and nothing below 13px (the calendar cell is the one exception)
❌ No faded text or controls (`opacity`)
❌ No template punctuation (Hallmark gate 63): never join meta strings with middle dots (`A · B · C`, two or more dots); use commas, "and", parentheses, separate sentences or separate elements. One dot is legal only in a byline or a caption ("Penned by Roy · amended by Adam", "Revision 3 · last edited by Roy 18.12.2026 19:00", "tiny.png · 1×1"). Never glue an arrow to link or button text ("Write the entry →", "← Profile", "Show all ↓"); drop it, or use a verb label ("Back to who's playing"). A label with its count is not a byline: show the count as `<small class="section-count">` ("Linked from 3"). Arrows and dots that carry state (● ◐ ✓ ✗ ✦ ♛), `❦` ornaments and `›` path separators stay.

---

## Page template

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Waystone - Page</title>
    <script src="/static/theme.js?v=N"></script> <!-- not deferred: applies the saved theme before paint -->
    <link rel="stylesheet" href="/static/styles.css?v=N">
    <script defer src="/static/vendor/alpinejs.min.js"></script>
</head>
<body x-data="page()">
    <div class="header">
        <a href="/" class="logo">Waystone</a>
        <nav class="nav-bar" aria-label="Main">
            <a href="/" class="nav-item">Home</a>
            <a href="/campaigns" class="nav-item active" aria-current="page">Games</a>
            <a href="/admin/users" class="nav-item" x-show="isAdmin">Admin</a>
        </nav>
        <div class="header-right">
            <!-- theme toggle and inbox (injected), then the user menu: <details class="user-menu"> with Profile and Log out -->
        </div>
    </div>

    <main class="container">
        <h1 class="page-title"><span class="drop-cap">P</span>age</h1>
        <!-- content -->
        <div class="message" :class="messageType" x-show="messageVisible" x-text="messageText"></div>
    </main>
</body>
</html>
```

## Cache-busting

Reference CSS with a version query (`styles.css?v=N`) and bump `N` whenever the CSS changes. Static files are baked into the Docker image, so rebuild with `--no-cache`.

---

**Version**: 2.1 (Scriptorium, reading pass), replacing 1.0 (terminal/cyberpunk)
**Last updated**: 2026-11-21
