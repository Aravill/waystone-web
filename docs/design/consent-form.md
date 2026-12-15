# Consent form

A per-player safety sheet ("lines and veils", widened to a 1-4 scale) that replaces Michal's spreadsheet, plus a per-game content list the DM can fill in. Mock-up: `docs/design/mockups/consent-form.html`.

The form is **purely informative**. Nothing in the app requires it: anyone can sign up for any game with or without it. Talking it through is between the player and the DM; the app only nudges and shows the answers to the right people.

## Words

- **Consent form**: one per user, on their profile (tab "Consent", `/profile/consent`). Not tied to a game; it carries over to every game.
- **Topic**: one question, asked as "How OK are you with ...?". Topics sit in **groups**. Both are edited by admins.
- **Answer**: one of four values per topic. Wording is fixed in code:

  | Value | Label | Short (grid, phones) | Glyph | Look |
  |---|---|---|---|---|
  | 1 | Never mention it | Never | `✗` | filled `--ink`, `--bg` text |
  | 2 | Warn me ahead of time | Warn me | `!` | `--ochre` text, dashed `--ochre` border |
  | 3 | I can handle it | Can handle | `~` | `--ink` text, solid `--ctl` border |
  | 4 | I'm okay with it | Okay | `✓` | `--verdigris` text, solid `--verdigris` border |
  | – | Not answered | – | `…` | `--muted`, dotted `--line` border |

  The value is never shown by colour alone: every cell has the glyph and the number.
- **Other topics**: the last question, free text (at most 2000 characters), optional, for anything the list lacks.
- **Content list**: per game, optional, filled in by the DM: for each topic, ticked = "may come up in this game", unticked = "won't come up". Shown to everyone who can see the game, on its Content & consent tab.
- **Clash**: a topic the game's content list ticks while someone at the table (or the viewer) answered 1 or 2. Computed when shown, never stored.

## Data model

All new tables; foreign keys are off, so every cascade below is by hand.

- `consent_groups (id, name, position, created_at, retired_at)`. Name 1-40 characters, unique by `NormName` among all groups.
- `consent_topics (id, group_id, name, hint, position, created_at, retired_at)`. Name 1-60 characters, unique by `NormName` among all topics (retired ones included), hint at most 120 characters, one line. `created_at` decides what is "new".
- `consent_forms (user_id PK, other_text, started_at, updated_at, nudge_hidden_at)`. The row is created by the first answer or the first Other topics save (or by "Not now" on the Home card). `updated_at` is the latest answer or Other topics change and is the "Updated 15 Dec" shown everywhere.
- `consent_answers (user_id, topic_id, value, answered_at, changed_at)`, primary key `(user_id, topic_id)`, value 1-4. `changed_at` is set only when an existing answer changes value (not on the first answer); it drives the "changed lately" dot.
- `campaign_content (campaign_id, topic_id)`: one row per ticked topic.
- `campaigns.content_saved_at` (ALTER-if-missing, `''` = the DM never saved a list). Written only by the content route, never by `SaveCampaign` (the `codex_id` pattern); not in `models.Campaign`'s save path.
- Push and Discord toggles get a fourth group, `consent` (see Notifications): `users.push_consent` (ALTER-if-missing, default on, outside `models.User` like the other push columns) and the matching Discord DM toggle next to the existing ones.

Derived values (Go, per request):
- **Answered**: answers on active topics (not retired, group not retired) / active topics.
- **Complete**: every active topic answered. Other topics never counts.
- **Started**: the user has at least one answer or Other topics text. Only started forms get the new-topic notice.
- **New topics for a user**: active, unanswered topics whose `created_at` is after the user's `started_at`.

## Seed topics

Seeded once by `initSchema` when `consent_groups` is empty (so an admin's later edits are never overwritten). Admins can change everything afterwards.

| Group | Topics (hint) |
|---|---|
| Creatures | Bugs and insects · Spiders · Rats · Demons |
| Gore and the body | Blood · Gore and entrails · Eye injuries · Paralysis · Cancer |
| Romance and sex | Fade to black (happens off-screen) · Explicit (described at the table) · Between a player character and an NPC · Between player characters |
| Prejudice and belief | Homophobia · Racism · Sexism · Religion |
| Violence and abuse | Harm to animals · Harm to children · Sexual assault · Torture · Police brutality · Terrorism · Genocide |
| Mind and body | Self-harm · Gaslighting · Claustrophobia · Pregnancy · Miscarriage · Abortion |
| Survival | Freezing to death · Heatstroke · Dehydration · Starvation · Natural disasters |

35 topics. From Michal's Czech sheet: Brouci, Pavouci, Krysy, Démoni / Krev, Vnitřnosti, Oční bulvy, Paralýza, Rakovina / Vyblednutí do černa, Explicitní, Mezi hráčem a NPC, Mezi hráči / Homofóbie, Rasismus, Sexismus, Náboženství / Ubližování zvířatům, Ubližování dětem, Sexuální napadení, Mučení, Policejní brutalita, Terorismus, Genocida / Sebepoškozování, Gaslighting, Klaustrofóbie, Těhotenství, potrat (split into three) / Umrznutí, Úpal, Dehydratace, Vyhladovění, Přírodní pohromy. "Ostatní témata" is Other topics. The UI stays English.

## Rules by flow

### Filling in the form (player)

- `/profile/consent`, a third tab after Profile | Notifications. Header line: "Answered 28 of 35 · Updated 15 Dec" (or "Not started").
- Topics are listed by group, in admin order. Each topic has four radio buttons (1-4). On wide screens the form is a matrix with the scale as column heads; on phones each topic is a block with four short buttons ("1 Never", "2 Warn me", "3 Can handle", "4 Okay") and the scale legend sits above the list.
- **Each answer saves at once** (`PUT /api/consent/answers/{topicId}`), with a short "Saved" toast; a failure reverts the control and shows the error toast. An answer can be changed but not cleared back to blank.
- Unanswered topics show a muted "…"; new topics (see above) carry a rubric "New" tag, and a line above the list says "3 new topics: Drowning, Fire, Heights" with a "Show only unanswered" toggle.
- Other topics is a textarea with its own Save button (and a "Saved · 15 Dec" line).
- If the user runs live games with a content list and there are topics added after that list was saved, a box above the form lists those games: "New topics since you saved the content list of Strahd: Drowning, Fire. Review the list →" (links to `/games/{id}/content?edit=1`).
- No history. No export or print (the browser can print the page).

### Nudges

The form is optional, so only nudges, never a lock:
- **Home card** (`§ Your consent form`, its own card, not part of Getting started, since many players have hidden that box for good): shown while the form is not complete and the card isn't hidden. Wording: "Fill in your consent form: it tells your DMs which topics to avoid or warn you about." when nothing is answered, "7 topics left to answer" when partly done, "New topics to answer: Drowning, Fire, Heights" when the only gaps are new topics. Button "Open the form", text button "Not now". Not now sets `nudge_hidden_at`; the card stays hidden until a topic is created after that moment. The agenda payload gets `consent {answered, total, new_topics: [names], show}`.
- **After signing up**: when the sign-up succeeds and the form is not complete, the Games page and the game page (Home only links to the game page) show an S-width dialog "Signed up for Strahd" with "Your DM will see that you haven't filled in your consent form." (or "... that 7 topics on your consent form are unanswered."), buttons "Fill it in" (primary, to `/profile/consent`) and "Close". The sign-up itself is unchanged and never refused.
- Nothing on the game page nags players already in a game.

### Seeing someone's form (rights)

One function, `canReadConsent(viewer, subject)`, in one place (`api/consent_access.go`):
- the subject themself;
- admins;
- the DM of a game where the subject is a player or has a **Pending** sign-up (any game status). It ends when the sign-up is declined or withdrawn or the player leaves or is kicked;
- a fellow member: viewer and subject are both at the same game's table, the table being its DM and its players (any game status). So players see each other and the DM's form, and the DM sees the players'. Pending applicants are not at the table and see nobody's form.
- Not followers, not other logged-in users. Anyone else gets a 404, never a 403 (no leaking that a form exists).

Where forms show:
- Someone else's `/profile?user_id=` shows a "Consent form" link under the name when the viewer may read it; it opens `/profile/consent?user_id=X`, the same page read-only (no tabs, the person's name as the heading, "Updated ..." line, unanswered as "…").
- Admin users page: a "Consent form" link per user row.
- The Sign-ups dialog and the game's Content & consent tab (below).

### Sign-ups dialog (DM)

- Each Pending and Accepted row gets a "Consent form" toggle (text button) under the name, or a muted "No consent form yet" when the applicant has no started form; a partial form says "Consent form · 28 of 35 answered".
- Expanded, it shows **lines first**: the topics answered 1 (Never mention it) and 2 (Warn me), grouped by value; their Other topics text; and, when the game has a content list, the clashes ("✦ May come up in this game: Spiders, Torture"). "Show all 35 answers" expands the whole form, grouped, inside the row.
- `GET /api/campaigns/{id}/signups` adds to each row `consent: {started, answered, total, updated_at, lines: [{topic_id, name, value}], other, clashes: [topic_id]}`; the full answers come from `GET /api/consent/users/{id}` on "Show all" (the DM passes `canReadConsent` through the Pending sign-up).

### Game page: the Content & consent tab

- The game page gets two link tabs (`.page-tabs`, the profile's style) between the head and the panes: **Game** (`/games/{id}`, everything the page shows today) and **Content & consent** (`/games/{id}/content`). The head (kicker, title, lede, Calendar button) and the breadcrumb stay the same on both; only what's below the tabs changes. The Game tab shows nothing of the consent feature.
- The tab is shown to everyone who can see the game once the DM saved a content list, and always to the game's DM, players and admins. A visitor of a game without a list gets no tabs at all.
- When a ticked topic clashes with the viewer's own answer (1 or 2), the tab label carries a rubric `✦ 2` (red means you; `aria-label` "Content & consent, 2 topics you asked to avoid may come up"), so the visitor on the Game tab still notices it.
- `?edit=1` on the tab opens the content list dialog for the DM (the new-topics links use it). Unknown viewers on `/games/{id}/content` for a game whose tab they can't see are redirected to `/games/{id}`.

The tab holds, top to bottom:

1. **`§ Content`**, for everyone who sees the tab: "May come up in this game:" then the ticked topics as square chips, by group, and "Everything else on the consent form won't come up. Updated 3 Dec by ♛ Roy." For a viewer whose own answer to a ticked topic is 1 or 2 the chip is outlined in rubric with "✦" and "· you: Never" (title "You answered: Never mention it"), and a line under the chips says "2 topics you asked to avoid or be warned about may come up." The DM gets "Edit content list"; a DM with no list sees "Nothing listed yet. Say what may come up in this game →" (opens the dialog).
2. **`§ The table`**, only for the DM, players and admins: the grid (below).
3. **`§ Other topics`**, same audience: one block per person who wrote something (name, date, text with `textContent`).

A visitor (someone not at the table, a pending applicant included) sees only Content, with "Your consent form" as a link under it.

### Game content list (DM)

- Optional. The DM (and admins) edit it in a "Content" dialog (M width, scrolling sheet) opened from the tab: every active topic by group as a checkbox "may come up", a "Tick all" text button per group, topics created after `content_saved_at` marked "New", Save / Cancel. Saving replaces the rows in one transaction and sets `content_saved_at`. `PUT /api/campaigns/{id}/content {topic_ids}`; unknown or retired ids are 400.
- Unticked means "won't come up", including topics the admin adds later (the DM is told about them, see Notifications).
- The game payload adds `content: {saved_at, topic_ids}` (only when saved), `content_clashes` for the viewer's own answers, and `can_see_consent` (viewer is DM, player or admin), which decide the tab and its marker.
- Retired topics vanish from the list and the chips; their rows stay and come back on restore.

### The table's grid

- Topics as rows (grouped, group names as row headers), people as columns: the DM first with the ♛ crown when the DM has a started form, then the players in display-name order. Column heads: avatar, name, "Updated 15 Dec" (or "No form yet", whose column is all "…"). Cells are the answer chips from the table above. A cell whose answer changed (`changed_at`) in the last 14 days gets a small rubric dot with the title "Changed on 12 Dec".
- A row whose topic may come up shows a "may come up" mark in its first column; if that row also has a 1 or 2 it is a clash: rubric "✦" before the topic name and a rubric left edge on the row. The subtitle line above the grid counts them ("♛ Roy and 4 players · 4 clashes with the content list").
- Filters (checkboxes above the grid, not stored): "Only topics marked 1 or 2 by someone", "Only topics that may come up".
- The topic column is sticky; the grid scrolls sideways inside its frame on narrow screens, never the page. A legend (the five chips with their words) sits above it.
- `GET /api/campaigns/{id}/consent` returns groups, topics, people (user objects with `role`, `updated_at`, `started`), answers per person `{topic_id: {value, changed_at}}`, others' texts and the content list; 404 for anyone who isn't the DM, a player or an admin. Everybody who may call it sees the same data (no per-viewer filtering inside).

### Admin: topics

- New admin tab **Consent** at `/admin/consent` (sixth `.admin-tabs` entry; `api/admin_consent.go`).
- The page edits a **draft**: groups (name, order) and their topics (name, hint, order, group), "+ Add topic" per group, "+ Add group", Retire per topic and group, drag or ↑/↓ to reorder, topics can be moved to another group with a select. Nothing saves until **Save changes**; leaving with unsaved edits asks first (`beforeunload`), Discard resets the draft.
- Save sends the whole draft (`PUT /api/admin/consent`), which the server applies in one transaction and diffs: renames and reorders keep every answer (answers are by topic id); topics without an id are created; retire sets `retired_at`.
- **Retire, never delete**: a retired topic (or a topic in a retired group) disappears from forms, the Home card, grids, content lists and chips, but its answers and content rows stay. Retired groups and topics are listed under a "Retired (4)" fold with Restore. Restoring brings the old answers back and sends no notice.
- A group can be retired only together with its topics (Retire group retires them all in the draft).
- The Save confirmation says what the notice will be: "Save and tell 14 people about 3 new topics?" when the draft adds topics.

## Notifications

- One new type, `consent_topics_added`, data `{topics: "Drowning\nFire"}` (the names joined by newlines, since notification data is a string map), no campaign, actor = the admin who saved.
- Sent once per **Save** that created at least one topic, one notification per recipient: everyone with a started form, plus the DMs of games that have a content list and aren't Finished or Cancelled (deduped). Blocked and deleted users are skipped.
- Text: "New topics on the consent form: Drowning, Fire, Heights." Link: `/profile/consent` (`notificationTarget` case; Discord button "Open the form"), where the new topics are marked and the DM's games with stale content lists are listed.
- New settings group **Consent form** (`discordGroup` returns `consent`): a fourth row on `/profile/notifications` for Inbox / Discord / Push, on by default. `notificationText` and `message()` in `notifications.js` get the matching case.
- No notification when a player edits their form (the grid's dates and dots show it), when a DM saves a content list, or on restore.

## Lifecycle and deletion

- `AnonymizeUser` deletes the user's `consent_forms` and `consent_answers` rows in its transaction (add both tables to its delete list), so they vanish from every grid.
- `DeleteCampaign` deletes the game's `campaign_content` rows by hand.
- Leaving, kick, decline and withdraw need no code: rights are checked per request from the sign-up rows and `campaigns.players`.
- Blocked users keep their form; they are hidden wherever blocked users already are.

## Pages and API summary

| Route | Who | What |
|---|---|---|
| `/profile/consent` | self; `?user_id=` anyone passing `canReadConsent` | form / read-only form |
| `GET /api/consent` | self | groups, topics, answers, other, dates, new topics, own games with stale content lists |
| `PUT /api/consent/answers/{topicId}` | self | `{value: 1-4}`; 400 bad value or retired topic |
| `PUT /api/consent/other` | self | `{text}` |
| `POST /api/consent/hide-nudge` | self | Home card "Not now" |
| `GET /api/consent/users/{id}` | `canReadConsent` | read-only form, 404 otherwise |
| `GET /api/campaigns/{id}/consent` | DM, players, admins | grid data |
| `PUT /api/campaigns/{id}/content` | DM, admins | `{topic_ids}` |
| `/games/{id}/content` | everyone once a list exists; DM, players, admins always | the game page's Content & consent tab (the grid and Other topics only for DM, players, admins) |
| `/admin/consent`, `GET`/`PUT /api/admin/consent` | admins | topic editor |

The `Store` interface gets the matching methods with package-level wrappers in `db/`.

## Scope extras

- `SEED_DEMO_DATA=1`: demo users get forms (Roy complete with two 1s and a 2 plus Other topics text, Adam partial, Simon none), and one demo game gets a content list with one clash.
- One Playwright spec: a player answers a few topics, signs up; the DM sees the lines in Sign-ups and the answers in the game's grid; a non-member gets a 404 from `GET /api/consent/users/{id}`.
- No env vars.

*Later:* per-game extra questions from the DM; a print stylesheet for the grid.
