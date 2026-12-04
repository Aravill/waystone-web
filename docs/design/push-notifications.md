# Push notifications

**Status:** approved design, 2026-12-04.

Waystone can be added to a phone's home screen and sends push notifications: the phone's own notifications, which arrive even when Waystone isn't open. Push is one more delivery channel for the inbox, next to the Discord DMs. The inbox stays the source of truth, and nothing is pushed that isn't in it (except the test push).

## Installable app

- **Manifest** `/manifest.webmanifest` (public, outside `AuthMiddleware`): name and short name "Waystone", `start_url` `/`, `scope` `/`, `display` `standalone`, background and theme colour the parchment tile (`#F2EAD8`), icons 192 and 512 px PNG plus a 512 px `maskable` one.
- **Icons** are the favicon's standing stone (`static/img/favicon.svg`, the `--stone-mark` token) on the parchment tile, rendered once to PNG and committed under `static/img/` (`icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png` 180 px, `badge-96.png` a white-on-transparent stone for Android's status bar). They are public.
- Every page's `<head>` gets `<link rel="manifest">`, `<link rel="apple-touch-icon">` and `<meta name="theme-color">`.
- **Service worker** `/sw.js` (public, served from the root so its scope covers the whole site, `Cache-Control: no-cache`): it only handles `push` and `notificationclick`, with no offline caching. `notifications.js` (loaded on every page with a nav) registers it when the browser supports it.
- **Install help:** only an iPhone hint. On iPhone Safari outside the home screen (no `standalone` display mode) push can't work, so the push block on Profile and the Home card say: tap Share, then Add to Home Screen, then open Waystone from there. Android and desktop browsers offer install in their own menus; there is no Install button.

## Keys

- The server's VAPID key pair (it proves to the push services that pushes come from Waystone) is generated on first start and kept in `app_settings` (`push_vapid_public`, `push_vapid_private`). No env var. Backups carry it; a lost key breaks every subscription, and people simply turn push on again.
- The VAPID contact (`sub`) is `PUBLIC_URL` when it is an `https://` URL, else the address `push@waystone.invalid` (dev only; webpush-go adds the `mailto:`). No user's address is ever used.
- Library: `github.com/SherClockHolmes/webpush-go` (with its `golang-jwt` dependency) does the encryption and the VAPID header.

## Data model

- `push_subscriptions`:

| Column | Meaning |
|--------|---------|
| `id` | |
| `user_id` | |
| `endpoint` | unique. A browser that subscribes again (for another user too) replaces its row |
| `p256dh`, `auth` | the browser's keys for encryption |
| `label` | "Firefox on Windows", "Chrome on Android", "Safari on iPhone"..., derived from the User-Agent at subscribe time |
| `created_at`, `last_ok_at` | `last_ok_at` is the last accepted push, `''` before the first |

- At most 20 devices per user; a 21st replaces the oldest.
- `users.push_sessions`, `push_signups`, `push_characters` (ALTER-if-missing, default 1): the push toggles, one set per person for all their devices. They stay out of `models.User`, `SaveUser` and its `Scan` sites (only the push store methods read and write them), so every INSERT of a new user leaves them at the default 1, like the Discord `dm_*` toggles in `discord_links`.
- `push_outbox (id, subscription_id, payload, attempts, next_attempt_at, created_at)`: one row per device per push.
- Foreign keys are off, so cascades are by hand: removing a subscription deletes its outbox rows; blocking a user and `AnonymizeUser` delete the user's subscriptions and their rows.

## Which notifications push

- The same groups as the Discord DMs, through the same `discordGroup(type)` mapping (a new type is wired once for both): Sessions & polls, Sign-ups & players, Characters, plus the always-on admin ones (access requested, Discord channel lost). Types without a group never push.
- A recipient gets a push on every device when the type's group is on (or it is "always"). All three toggles are on by default.
- Push and Discord DMs are independent: someone with both gets both and turns either off on Profile.
- Each notification is its own push (no replacing per game), and it shows even when Waystone is open on that device.

## Sending

- `notify()` stays the one hook: after the inbox batch (and next to `queueDiscordDMs`) it calls `queuePush`, which renders the text once per batch and queues one `push_outbox` row per device of each recipient whose toggle is on. Nothing is sent inline in a handler.
- One sender goroutine (`StartPushSender`, started from `main.go`, woken by `wakePush`, plus a 30 s ticker) drains the outbox in id order with webpush-go, push TTL 24 hours.
- Outcomes: 2xx deletes the row and sets the device's `last_ok_at`; 404 or 410 means the device is gone: delete the subscription and its queued rows; 429 waits for `Retry-After`; other 4xx drop the row (logged); network errors and 5xx retry with the Discord backoff (30 s up to 1 h) and are dropped after 1 hour (no failed state, no admin outbox view).
- **Endpoint allow-list** (the server must never POST to an address a user typed): a subscription is accepted only for `https://` endpoints on the known push services (`fcm.googleapis.com`, `*.push.services.mozilla.com`, `*.push.apple.com`, `*.notify.windows.com`), otherwise 400 `bad_endpoint`. The E2E tests set `PUSH_TEST_ENDPOINT` (a URL prefix, e.g. `http://127.0.0.1:18082/`) to allow their fake push service; listed in `.env.example` and `docker-compose.yml` like `DISCORD_API_BASE`.

## What a push says, where a tap goes

- Payload JSON `{title, body, url, tag}`: the title is the game's name, or "Waystone" for a notification without a game; the body is the same sentence as the inbox and the Discord DM, in plain text (no Markdown escaping, dates as "Fri, Dec 11, 19:00 CET" in the session's own time zone instead of Discord timestamps). `discordText` becomes one function with a plain and a Discord style, so `message()` in `static/notifications.js` still has a single Go mirror; `tag` is the notification id.
- `url` is `notificationURL(n)` (the recipient's own link from `notificationTarget`), so opening it marks the notification read through `notif=`, as the inbox and DMs do.
- The service worker shows the notification with the app icon and badge. A tap focuses an open Waystone window and navigates it to `url`, or opens a new one.

## Profile › Notifications

Notification settings have their own page, `/profile/notifications`, reached by the tabs **Profile | Notifications** above the Profile title (shown only on your own profile; `static/profile-notifications.*`). Profile keeps Calendar Sync. The page has three sections:

- **Where they reach you:** a grid in the style of the access-rights grid. The rows are the three groups (Sessions & polls, Sign-ups & players, Characters, each with a short line on what it covers, plus **Admin alerts** for admins). The columns are **Inbox** (always "Always": everything lands there), **Discord** (only when Discord is on; greyed until linked) and **Push** (one set per person for all devices). Each cell is an On/Off chip (`role="switch"`) that saves at once through the existing `PUT /api/profile/discord` and `PUT /api/push/toggles`.
- **Push on your devices:** the block below.
- **Discord:** connect, "Connected as", server membership, DM error, **Send test DM**, **Disconnect**. The OAuth callback returns here (`/profile/notifications?discord=...`), so the "Use your Discord details?" dialog opens on this page and goes to Profile after copying. The test DM's button and the test push open this page.

The push block (always shown, not tied to Discord):

- **Turn on for this device:** asks the browser's permission, subscribes and posts it. When the permission was refused it says how to allow notifications for the site in the browser settings. On iPhone outside the home screen it shows the Add to Home Screen hint instead of the button.
- **This device is on** with **Turn off** when the browser's subscription is known to the server.
- **Devices:** label and date added (and "last reached" from `last_ok_at`), each with **Remove**. Removing this device also unsubscribes it in the browser.
- **Send test notification:** one push to every device now, no inbox entry; 409 `no_devices` when there are none.

## Home nudge

- A small card on Home, **Get notified on this device**, with **Turn on** and **Not now**, shown when this browser supports push, the permission isn't refused, and this device isn't subscribed on the server. On iPhone outside the home screen it carries the Add to Home Screen hint instead of Turn on.
- **Not now** hides it on this device only (localStorage `waystone-push-nudge`); no server state. The Getting started box is unchanged.

## Logout, block, delete

- **Logout stops push on that device.** Subscribing, and the status check below, remember the subscription id in the login's cookie session (`SetSessionValue`); `HandleLogout` deletes that subscription. Each page's Log out works unchanged. The browser's own subscription stays but nothing is sent to it; after logging in again the person turns push on again (it reuses the browser's subscription).
- The browser is never re-registered silently: "this device is on" means the server has its endpoint.
- **Block** and **anonymize** delete all the user's subscriptions (and their queued rows). After an unblock they turn push on again.

## API

All under `AuthMiddleware`, JSON:

- `GET /api/push/key` → `{public_key}` (the VAPID public key, base64url).
- `POST /api/push/subscriptions` `{endpoint, keys: {p256dh, auth}}` → 201 `{device}` (200 when the endpoint was already this user's); 400 `bad_endpoint` / `bad_keys`. Binds the device to the login.
- `POST /api/push/status` `{endpoint}` → `{subscribed, id}` (`id` only when subscribed, so the page can mark This device and turn it off); when it is the caller's, it is (re)bound to the login, so a login that started after subscribing still stops it on logout.
- `GET /api/push` → `{devices: [{id, label, created_at, last_ok_at}], toggles: {sessions, signups, characters}}`.
- `DELETE /api/push/subscriptions/{id}` → 204 (own devices only, else 404).
- `PUT /api/push/toggles` `{sessions, signups, characters}` → 200.
- `POST /api/push/test` → 200 `{devices: n}`, 409 `no_devices`.
- Admin › Integrations (`GET /api/admin/integrations`) adds each user's device count, shown as a **Push** column (count or "—"); no endpoints or labels.

## Tests

- E2E with a fake push service (`e2e/fake-push.js`, in the style of `e2e/fake-discord.js`): the test subscribes through the API with keys it generated, so the fake decrypts each push with Node's crypto (an independent check of the encryption). It covers: a session confirmed reaches a subscribed player with the right text and link; a toggle off sends nothing; a 410 removes the device; logout removes the device; the Profile device list and Remove.
- Real browsers' subscribe flow can't reach the real push services in CI, so it is checked by hand: Chrome on Android, iPhone after Add to Home Screen, and Firefox on desktop.

*Later:* offline pages or caching in the service worker; an Install button; replacing older pushes per game; skipping the push while Waystone is in front.
