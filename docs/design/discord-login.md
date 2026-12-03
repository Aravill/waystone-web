# Discord login

**Status:** approved design, 2026-12-03.

People log in with their Discord account instead of an invite link and a password. Admins
still decide who gets in: a newcomer asks for access with Discord, and an admin approves or
refuses. Only members of the Waystone Discord server can ask, and only members can log in
with Discord.

Passwords stay. Discord login is one more way in, not a replacement.

## When it's on

Discord login is on when Discord linking can work (`discordCanLink`: bot token, client id,
client secret, `PUBLIC_URL`) **and** the admin has set the server (`app_settings` guild id).
Both membership checks need the server. When it's off, the login page looks as it does today
and `/auth/discord/login` redirects to `/login.html`. No new env var. `DISCORD_API_BASE` (E2E only) also replaces the OAuth authorize host.

OAuth asks for the `identify` scope only, as linking does. Membership is checked with the
bot (`GuildMember`), not with the user's token.

## Data model

`access_requests`
- `discord_user_id` (primary key), `discord_username` (the account name, e.g. `jana.k`),
  `display_name` (server nickname, else Discord global name, else username), `avatar_url`
  (Discord CDN URL at request time, `''` if none), `status` (`pending` | `refused`),
  `created_at`, `decided_at` (`''` while pending), `decided_by` (admin user id, `''` while pending).
- One row per Discord account. A pending row is never duplicated: asking again while
  pending just shows the waiting page.

No change to `users` or `discord_links`. An account made from a request has
`password_hash = ''` and `must_change_password = 0`, and gets its `discord_links` row in
the same transaction that creates the user and deletes the request.

## Flows

### Logging in with Discord (`GET /auth/discord/login`, public)

The same state-in-cookie-session pattern as linking (`discordStateKey`), but a separate
callback, `/auth/discord/login/callback`, which is public (outside `AuthMiddleware`, like
`/invite/`). Both redirect URIs must be registered in the Discord app.

On the way back, after the state check and the code exchange:

1. **Membership check, at every login.** `GuildMember(guild, discordUserID)`.
   - Not a member (Discord's 404 / unknown member 10007): refused, "You need to be in the
     Waystone Discord to log in with Discord." Their password, if they have one, still works.
   - Discord doesn't answer or errors (timeout, 5xx, rate limit past the wait): refused,
     "Can't check your Discord membership right now. Try again in a few minutes, or log in
     with your password." Nobody is let in without a definite yes.
2. **Linked account** (`discord_links.discord_user_id` matches):
   - blocked: "This account is blocked. Ask an admin on the Waystone Discord." (Password
     login keeps its generic "invalid username or password".)
   - otherwise: `middleware.SetSession`, then `?next=` (same-origin only, as `login.html`
     does) or Home. A user who still has `must_change_password = 1` with an old temporary
     password is not sent to `/change-password`: logging in with Discord proves who they are, so the
     flag is cleared (`ClearMustChangePassword`, no session bump).
     `needs_profile_setup` sends them to Profile as password login does.
3. **No linked account, existing request:**
   - pending: the waiting page.
   - refused: "Your request was declined. Ask on the Waystone Discord." Nothing else happens.
4. **No linked account, no request:** a `pending` row is created, every admin gets an
   `access_requested` notification, and the person sees the waiting page.

The waiting and declined pages are one public page, `/auth/discord/request`, which serves
`login.html`; the page reads the outcome from `GET /auth/discord/status`, which takes it from the
cookie session (never from the query string, so nobody can fake it), re-reads the status from
the database (`pending`, `refused`, or `gone` when the row is gone, e.g. after approval) and
shows the Discord name and picture it is about. `login.html` never calls `/auth/current-user`: the
session middleware clears a cookie without `user_id`, and the outcome lives in such a cookie.

### Login page

When Discord login is on: a large "Log in with Discord" button on top; the username/password
form is folded under "Log in with a password" below it (opened automatically when the URL
carries a login error from the password form, and remembered in localStorage once opened).
The Discord outcomes above come back to `/login.html?discord=<code>` and show as the page's error
line. Off: today's page.

`GET /auth/discord/status` (public) tells `login.html` whether to show the button.

### Approving and refusing (Admin → Users)

An "Access requests" section above the users table, shown only while requests are pending:
picture, display name, `@discord_username`, "asked 2 days ago", Approve and Refuse. The Users
tab shows the pending count. A folded "Refused (N)" list below it has Remove.

- **Approve** opens a dialog prefilled with:
  - username: `discord_username` cleaned to the username rules (`auth.ParseUsername`;
    characters it refuses are dropped, cut to the length limit), with `-2`, `-3`… added on a
    clash with any user, deleted ones included (2–32 characters: letters, digits, `_` or `-`, lower-cased);
  - nickname: `display_name` (trimmed, at most 32 characters);
  - both editable, checked like Admin → Create user.
  Only a pending request can be approved (else 409 `request_not_pending`). Confirm creates the user (role `user`, `needs_profile_setup = 0`, no password, no invite),
  the `discord_links` row (its `discord_username` is the account name; DM toggles on, as linking does) and deletes the request, in one
  transaction. Then, outside the transaction, the Discord picture is copied to the avatar with
  the same code as Profile's Discord import; a failure there is logged and the account stays.
  The new user gets an `access_approved` notification, mirrored to Discord ("You're in.
  Log in with Discord at {PUBLIC_URL}/login.html").
  If the Discord account got linked to someone meanwhile (409), the request is deleted and
  the admin is told.
- **Refuse** sets `status = refused`, `decided_at`, `decided_by`. No message to the person.
- **Remove** (refused list) deletes the row, so the person can ask again.

Routes (admin only, JSON, through the existing admin caller check):
`GET /api/admin/access-requests` (pending and refused), `POST
/api/admin/access-requests/{discordUserId}/approve` `{username, nickname}` → 201 `{user}`,
`POST .../refuse`, `DELETE .../{discordUserId}` (refused only; 409 for a pending one).
A request that's gone is 404 `request_not_found`.

### Accounts without a password

- Profile shows "Set a password" (new password twice) for an account with
  `password_hash = ''`; it sets the hash without asking for a current one
  (`POST /api/profile/password`, only allowed while there is no password; otherwise the
  existing change-password flow applies).
- **Disconnect Discord** is refused for an account without a password: 409
  `password_required`, "Set a password first, or you won't be able to log in." Relink stays
  allowed.
- Admin → Users "Reset" still issues an invite link, as today, for anyone who needs a
  password.

### Existing accounts

- Anyone who already linked Discord on Profile can log in with it at once, as long as
  they're in the server. Nothing to migrate.
- Linking on Profile keeps working. When someone links a Discord account that has a pending
  or refused request, the request is deleted in the same transaction.
- The env admin (`ADMIN_USERNAME`) keeps its password and may also link Discord.

## Lifecycle

- Foreign keys are off, so cascades are by hand:
  - `AnonymizeUser` already deletes the `discord_links` row. That Discord account becomes
    unknown again and may ask for access like anyone.
  - Deleting an admin who decided requests changes nothing: `decided_by` is kept for the record.
- Blocking an account doesn't touch its link; the blocked message applies (see Flows).
- Requests never expire.

## Notifications

| Type | To | When | Discord group |
|------|----|------|---------------|
| `access_requested` | every admin | a new request is created | `always` |
| `access_approved` | the new user | their request is approved | `always` |

Both need cases in `notificationTarget` (`access_requested` → `/admin/users`,
`access_approved` → `/`), `message()` in `notifications.js` and `discordText`.
Nothing on refusal.

## Pages and API summary

- Public: `GET /auth/discord/login`, `GET /auth/discord/login/callback`,
  `GET /auth/discord/request`, `GET /auth/discord/status`.
- Admin: the access-request routes above; section on `/admin/users`.
- Profile: "Set a password", Disconnect guard.
- `login.html`: the Discord button and the folded password form.

## Tests

E2E against `e2e/fake-discord.js` (which needs to answer the OAuth code exchange, the
`@me` user and guild member lookups, members and non-members):
1. A server member asks for access, an admin approves with an edited username, she logs in
   with Discord and lands on Home; a non-member is refused.
2. A refused request shows the declined message on the next try; after Remove, asking again
   makes a new request.

## Later

- Push notifications (separate design).
- An admin attaching a Discord account to an existing user, and "this is existing user X"
  on approve: not now; existing users link on Profile.
