# Player-first Home

**Status:** approved design, 2026-12-03. Mock-up: `docs/design/mockups/home-player.html`.

Home answers a player's questions in the order they ask them: when do I play next, am I
in, who's coming, who am I playing, what happened last time. Then what's unread, what's
coming later, my games and what's open to join. It replaces today's Home (`dashboard.html`,
fed by `GET /api/agenda`). The organiser-side pages don't change.

## Layout

Desktop, two columns as today (`.home-columns`):

- **Top, full width:** greeting and subtitle (as today), then the **Getting started** box
  when shown (also for a newcomer: there is no "What's here" box), then **At the table now** when a session is in progress (today's green card).
- **Main column:** Your next session · Waiting for your reply · Previously · Your characters.
- **Side column:** Unread · Coming up · Your games · Open to join · the Discord line.

Phones (≤ 900px): one column in that same order, top to bottom. Every section is left out
when it has nothing to show.

## Sections

### Getting started

A box of three steps, shown to **everyone** until either all three are ticked or the user
hides it with "Hide for good". Either way it never comes back (stored on the account, see
Data model). A long-time player with games and characters but no Discord linked still sees
it, as a Discord nudge.

Steps, in this order:
1. **Link Discord**: ticked when the user has a `discord_links` row. The button goes to
   `/auth/discord/start` (the existing linking flow). When Discord linking isn't available
   (`discordCanLink` false), this step is left out and the box has two steps.
2. **Find a game**: ticked when the user plays in or runs any game, of any status. While
   they only have pending sign-ups, it reads "Waiting for ♛ Simon to accept you into Dead
   Planet" (one line per pending sign-up, at most 3) and isn't ticked.
3. **Choose a character**: ticked when the user owns any character, of any status. (A user
   who only runs games never ticks it; they hide the box.)

Two looks:
- **Full** (the user plays in and runs no game): a numbered list with a line of text per
  step. "Find a game" shows the Open to join games inline (up to 3, with Sign up links to the
  game page). The Open to join section on the side is then left out.
- **Compact** (in a game already): one row with the steps as ticked/unticked labels and the
  button of the first unticked one.

When the agenda finds all steps ticked, the server sets the hidden flag in the same
request, so unticking one later (disconnecting Discord) doesn't bring it back.

### Your next session

The soonest **Confirmed** session, not yet started, in a game the viewer **plays in or
runs** (`ahead` items with role `player` or `dm`). Followed games never take the card.
When a session is in progress, At the table now takes the lead and this card shows the
next one after it, if any.

- A role chip says which part the viewer has: "You play", or "♛ You run this" (rubric crown).
- Head: the red-letter date (month, day, weekday), game title (link to the game page), the
  date and time range with zone and "in 2 days" / "tomorrow" / "today", then "♛ DM name ·
  Session N" and, when the game has a Discord channel, "Discord #channel" linking to
  `https://discord.com/channels/{guild}/{channel}`.
- Three columns (stacked on phones):
  - **Player:** Your reply (✓ You're coming / ? Maybe / ✗ Not coming, "Change" opens the
    game page's session), Who's coming (avatars with ✓ / ? marks, "3 of 4"), You play
    (character name, link to the character, or "Choose your character" link when the game
    accepts characters and none is assigned; left out when the game doesn't).
  - **DM:** Replies ("3 yes, 1 maybe, 1 no reply"), Who's coming (as above); no character column.
- Buttons: Open the game (primary), Read last session (when Previously has a page for this
  game), Add to my calendar app (text link to `/profile#calendar-sync`).

### Waiting for your reply

Today's poll cards (`awaiting`), unchanged.

### Previously

For each **live** game (not Finished or Cancelled) the viewer plays in or runs (not
follows), whose codex the viewer can **See** (`codexRights.canSee`; no See means the game
is left out of this section, never a leak):

- The game's latest **played** session (`journalSession` says played) and its journal page.
- The first entry is shown in full: eyebrow "Game · Session N · Fri, Nov 28 · written by
  Name", the journal name (the part after the date in the page title, else "Session 14"), an excerpt (plain text, about 300 characters, `**Key:** value` header lines skipped, ending in "…" when cut), "Read the whole entry" (link to the page) and
  "At the table: names".
- If that session has no page: "No write-up for Session 14 yet", plus "Write it" for viewers
  with Edit on the codex (posts the existing `POST /api/campaigns/{id}/journal/{sid}` and
  opens the page's editor).
- Other games: one line each (game, "Session N · page title", date, Read), at most 5.
  A game whose latest session has no page shows "Session 14 · no write-up yet".
- Order: the next-session card's game first, then by latest played date, newest first.
- Games without a codex, or with no played session, are left out.

"Written by" is the page's author (`pages.author_id`). The game shown under "Catch up before you play" is left out of Previously.

### Your characters

Characters with an active assignment in a live game, one card each: system, name (link),
"Playing in {game} · {status}". After them, one dashed **Choose your character** card per
game with `character_nudge` (replaces today's separate list), linking to
`/games/{id}?character=1`. Retired, dead and unassigned characters stay on the Characters page.

A sheet summary strip is reserved for later (system sheets); it doesn't ship now.

### Unread

The 5 newest unread notifications (`GET /api/notifications?unread=1&limit=5`, the existing
API), each linking to its `url` as the inbox does, with "Open the inbox" (opens the header inbox dropdown). Left out when
nothing is unread. No new data; codex page changes aren't notifications and don't show.

### Coming up

Today's ledger rows (`ahead`), minus the session in the next-session card, with the zone
note and calendar link. Followers' Confirmed sessions stay here as today.

### Your games

Today's list, unchanged.

### Open to join

Up to 2 games the viewer isn't in, with sign-ups open (the viewer's own pending sign-ups are left out), in the Games page's Open to join
order: system, title (link), "♛ DM · type · N seats left" (seats only when the game has a
player count). Then "All games · N open to join". Left out when there are none, or when the
full Getting started box already shows them.

### At the table now (game night)

Today's green card, plus: "You play {character}" for players, a Discord channel button
when the game has one, and directly under the card the game's Previously entry in full,
titled "Catch up before you play". No jukebox button (the header remote already shows when
it's live), no codex page list.

## Data model

`users.home_steps_hidden INTEGER NOT NULL DEFAULT 0`, added with the ALTER-if-missing
pattern; `models.User.HomeStepsHidden bool` (`json:"-"`). Per `CLAUDE.md`, update
`SaveUser`, every `SELECT`/`Scan` of users and the seed data in `config/config.go`.
`AnonymizeUser` needs nothing.

## API

`GET /api/agenda` gains:
- `steps`: `null` when hidden, else `{discord: {available, done}, game: {done, pending:
  [{campaign_id, title, dm_name}]}, character: {done}}`. Setting the flag when all are done
  happens here.
- `previously`: `[{campaign_id, title, session_id, number, date, page: {id, title, excerpt,
  author} | null, attendees: [names], can_write}]`, already rights-filtered and ordered
  (next game first). `page` null = no write-up yet.
- `characters`: `[{id, name, system, status, campaign_id, campaign_title}]`.
- `open_to_join`: up to 3 games `{id, title, system, type, dm_name, seats_left}` (3 for the
  full Getting started box, the side shows 2), next to the existing `open_to_join_count`.
- Each agenda campaign gets `discord_channel_url` (`''` when none), `discord_channel_name`, `accepts_characters` and, for players, the
  viewer's `character` `{id, name}` if assigned; each agenda session gets its `number` (computed, never stored).

`POST /api/profile/home-steps/hide` → 200 `{ok: true}`, sets the flag.

## Tests

E2E (update any spec that relies on today's Home sections):
- A player with a Confirmed session sees the next-session card with "You play", their reply
  and their character.
- A new user sees the full Getting started box; Hide for good keeps it hidden after a reload.

## Later

- Push notifications and installing Waystone on the home screen (own design).
- A character sheet summary on character cards, once system sheets exist (Crows first).
- Codex page changes in a "since you were last here" feed.
