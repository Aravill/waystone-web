# User calendar

**Status:** approved design, 2026-12-20. Mock-up: `docs/design/mockups/user-calendar.html`.

One calendar that gathers every session of every game the viewer is in, so answering a poll no longer means switching to another app to check what else is on. Home shows it as a month, a new **Calendar** page (`/calendar`) shows the same, and the game calendar shows the viewer's other games faintly, so a clash is visible wherever a date is chosen or answered.

Importing personal calendars (Google, iCloud, Outlook) is phase 2 and has its own design later (see *Later*).

## What it shows

- **Games where the viewer is DM or player**, in any status, so past months still show what was played in games that are now Finished or Cancelled. Suggested dates of a Finished or Cancelled game are left out (the poll is dead).
- **Followed games** only while live (Pitch, Ongoing, On Hiatus) and only their **Confirmed** sessions, the same rule as the Home agenda (suggestions are availability requests for members).
- **Cancelled** sessions stay, grey and struck through as in the game calendar, and never count as a clash.
- **Manual** sessions ("Record a past session") are left out, as in the game calendar's month view.
- Polls show as dashed entries; a poll date the viewer still has to answer puts a rubric dot after the day number ("waiting for you").

## Time zones: always the viewer's time

- Every session time on the site is shown in the viewer's time zone (the browser's): both calendars, Home (grid, Next session, Waiting for your reply, Coming up), the game page. When the session's zone differs from the viewer's in offset, the day panel (and other places with room) adds the game's own time in brackets with its zone, as the game calendar writes it today (`sessionRangeWithZone`): "22:30–02:30 (23:30–03:30 CET)". Grid cells show the viewer's time only.
- A session sits in the calendar on the day it **starts** in the viewer's zone, so it can move to another day than the one stored. A session running past midnight stays on its start day.
- Legacy sessions with no `timezone` are shown as stored (they can't be converted).
- Unchanged: notifications, Discord messages and the ICS feed (which carries the zone itself). Journal page titles and the journal page's date strip keep the **game's** date: a journal entry is a record of the game, so title and strip never disagree.
- Notification links keep pointing at the game calendar. `?session=` and `?poll=` select the session's day as the viewer sees it; `?date=` (poll skipped) is a plain day and is used as given.
- The DM picks dates in the **game's** zone: while picking, the game calendar's whole month (this game's sessions, the DM's other games, clashes, "today") switches to it and the bar says which zone it is and what the DM's own is. The zone is the poll's when adding a date, the session's when copying, else that of the game's next (or last) session; a game without sessions takes the DM's own. Changing the Timezone in the dialog switches the month too.

## Clashes

- A clash is two things whose time ranges overlap. A range is start to start + duration, or start + 4 h when the duration is 0 (the same fallback as Discord events).
- Only things the viewer sits at count: games where they are DM or player, Confirmed sessions and poll dates. Not: cancelled sessions, followed games, and anything the viewer answered **No** (Declined). Maybe counts.
- Poll against poll is a clash too (both may still change).
- A day with a clash gets an ochre corner; the entries involved get a thin ochre outline; the day panel says "Clashes with {game}, {time} ({Confirmed | poll date})" under each.
- Computed in the browser from the calendar payload. Phase 2 adds imported busy blocks as one more source, so the clash code takes a flat list of ranges, not sessions only.

## Game colours and short names

- Games are told apart by a **colour** and a **short name**, always both (colour alone fails for colour-blind people and in dark palettes). A game's banner colour stays its status dye (`gameDye`); the calendar colour is a separate thing.
- **Colour:** a new token set `--game-1` … `--game-6` in every palette, light and dark blocks, chosen to stay clear of rubric ("you"), ochre (clash) and verdigris (Yes). The game picks one by hashing its id in the browser (same hash as `userDye`), nothing stored. Two games can share a colour; the short name separates them.
- **Short name:** computed in the browser from the title: the first letter of each word, a leading The/A/An dropped, case kept as written, at most 3 letters; a title of more than three words keeps only its capitalised words when at least two are left (Night at the Gilded Goose → NGG) (Age of Sojourn → AoS, The Lantern Road → LR). A one-word title gives its first three letters (Strahd → Str). When two of the viewer's games get the same short name, the later-created one gets 2, 3… (LR2).

## Pages

### Home

- The month sits at the top of the main column (variant B), in the full style: each day lists up to three entries (time, short name, the viewer's reply ✓ ? ✗ or "reply", DM for their own games), then "+N more".
- The month and the blocks under it stay in step: a reply given in either shows in the other at once, and the month refreshes with the rest of Home.
- Arrows page through months right on Home; the month is not remembered (a new load starts at the current month).
- Under the grid, the selected day's panel (below). Selected by default: today if it has something, else the next day of the month that has something, else today.
- **Next session**, **Waiting for your reply** and the side column's **Coming up** all stay as they are, under the grid.
- A viewer with no member or followed games gets no grid: Home looks as today.
- No filter chips on Home.

### Day panel (Home and /calendar)

- One card per entry, in time order: short name and colour, game title, time range, status, "Poll A, date 2 of 3" for a poll, the clash lines.
- A player replies right there: Yes / Maybe / No, the same `/responses` endpoint as the game calendar, updated at once and rolled back with a toast on failure; clicking the current answer does nothing. Past and cancelled entries have no buttons.
- The DM's own sessions say "You run this · N of M replied" with "Open in the game calendar"; a followed game says "You follow this game". Managing sessions stays in the game calendar.

### Calendar page `/calendar`

- New nav tab **Calendar** right after Home (Home, Calendar, Games, Codices), for every logged-in user.
- Month with arrows, day panel on the right (below on narrow screens), filter chips: one per member game that is live or has an entry in the month shown, plus "Followed games". Chips are not remembered; every load shows everything. Hiding a game hides its entries but not its clashes: a clash line still names the hidden game.
- Read and reply only: no date picking here.
- Empty (no games): an empty month with "Join a game to see its sessions here" and a link to Games.

### Game calendar `/games/{id}/calendar`

- Same grid component. Every member (DM and players) also sees **their other games** faintly in the cells (short name and time, no reply buttons) and the clash markers, from the same payload as `/calendar`. Clicking such a day lists them in the panel with "Open in its calendar".
- The DM's date picking (in the game's zone, see Time zones), repeating polls and everything else stay here; while picking, the DM sees their other games and clashes in the cells.
- Cells of the months before and after stay empty, as before.

## API

- `GET /api/calendar?month=YYYY-MM`: the viewer's sessions whose start falls in the month's grid (Monday before the 1st to Sunday after the last), padded by a day either side for time-zone shifts. Per session: `id`, `campaign_id`, `date`, `time`, `duration`, `timezone`, `start_at`/`end_at` (UTC), `status`, `poll_id` with its date index and count, the viewer's reply, and for the DM the reply counts. Plus `games`: `id`, `title`, `status`, `role` (`dm`/`player`/`follower`), `created_at` (for short-name numbering). Access as in *What it shows*; nothing about games the viewer isn't in. Optional `exclude={campaignId}` for the game calendar's other-games layer.
- Replies use the existing `POST /api/campaigns/{id}/sessions/{sid}/responses`.
- No schema change, no new env var.

## Notifications

None new. Links unchanged (see Time zones).

## Scope extras

- **E2E:** one spec: a player clicks a day on Home, answers a poll in the day panel, sees the ochre clash corner against their other game, and the entry is on `/calendar` too.
- **Demo data:** `SEED_DEMO_DATA` gives one demo user two games with sessions on the same evening, so a clash shows locally.

## Build order

1. `/api/calendar`, the shared grid and day panel, the `/calendar` page and nav tab, `--game-*` tokens and short names.
2. Home month (variant B).
3. Other games and clashes in the game calendar.
4. Viewer time zone across the site (Home, game page, both calendars; journal untouched).

## Later

- **Phase 2: import personal calendars** through an ICS link (Google secret iCal address, iCloud, Outlook), busy blocks visible only to their owner, all-day events never a clash, our own feed's `…@waystone-web` UIDs skipped. Needs its own design: storing the secret URL, SSRF guard, recurring events, refresh.
- Possibly later: a DM sees how many players are busy on a date ("2 of 4 have something"), only with the players' consent.
- After this ships: a DM overview on Home (their open polls and the games they run).
