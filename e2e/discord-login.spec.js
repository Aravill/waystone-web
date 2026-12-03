// Discord login against the fake Discord: a server member asks for access, an admin approves with an
// edited username and she logs in; a non-member is turned away; a refused request shows the declined
// message until the admin removes it.
const { test, expect, loginAs, apiAs } = require('./helpers');
const env = require('./env');

const FAKE = `http://localhost:${env.DISCORD_PORT}`;
const BASE = `http://localhost:${env.PORT}`;
const ALL_EVENTS = ['session_confirmed', 'session_cancelled', 'new_poll', 'session_reminder', 'signups_opened', 'status_changed'];

async function setGuild(admin, guildId) {
  const res = await admin.put('/api/admin/discord', { data: { guild_id: guildId, invite_url: '', events: ALL_EVENTS } });
  expect(res.ok(), 'set guild').toBeTruthy();
}

async function fakeUser(profile) {
  await fetch(`${FAKE}/_oauth_user`, { method: 'POST', body: JSON.stringify(profile) });
}

/** Click "Log in with Discord" on the login page. */
async function clickDiscord(page) {
  await page.goto('/login.html');
  await page.getByRole('link', { name: 'Log in with Discord' }).click();
}

async function requests(admin) {
  return (await admin.get('/api/admin/access-requests')).json();
}

async function removeUser(admin, username) {
  const users = await (await admin.get('/api/admin/users')).json();
  const u = users.find((x) => x.username === username);
  if (u) await admin.delete(`/api/admin/users/${u.id}`);
}

async function removeRequest(admin, id) {
  await admin.post(`/api/admin/access-requests/${id}/refuse`);
  await admin.delete(`/api/admin/access-requests/${id}`);
}

test('a member asks, the admin approves, she logs in; a non-member is refused', async ({ page, browser }) => {
  const admin = await apiAs(env.ADMIN_USERNAME);
  const adminCtx = await browser.newContext({ baseURL: BASE });
  const adminPage = await adminCtx.newPage();
  const MEMBER = '800000000000000101';
  const OUTSIDER = '899000000000000001';

  try {
    await setGuild(admin, env.DISCORD_GUILD);
    await fetch(`${FAKE}/_messages`, { method: 'DELETE' });

    // She asks with Discord and lands on the waiting page.
    await fakeUser({ id: MEMBER, username: 'jana.k', global_name: 'Jana' });
    await clickDiscord(page);
    await expect(page).toHaveURL(`${BASE}/auth/discord/request`);
    await expect(page.locator('#requestName')).toHaveText('Jana');
    await expect(page.locator('#requestUser')).toHaveText('@jana.k');
    await expect(page.getByText('An admin will look at your request')).toBeVisible();

    // The admin sees the request and approves it with another username.
    await loginAs(adminPage, env.ADMIN_USERNAME);
    await adminPage.goto('/admin/users');
    const row = adminPage.locator(`[data-request="${MEMBER}"]`);
    await expect(row).toContainText('Jana');
    await expect(adminPage.locator('[data-access-count]').first()).toHaveText('1');
    await row.getByRole('button', { name: 'Approve' }).click();
    await expect(adminPage.locator('#approveUsername')).toHaveValue('janak');
    await adminPage.locator('#approveUsername').fill('jana');
    await adminPage.locator('#approveDialog').getByRole('button', { name: 'Approve', exact: true }).click();
    await expect(adminPage.locator('.message.success')).toContainText('jana can log in with Discord now');
    await expect(adminPage.locator('tbody tr', { hasText: 'Jana' }).first()).toContainText('jana');
    await expect(row).toHaveCount(0);

    // She is told on Discord, and logging in again takes her to Home.
    await expect
      .poll(async () => (await (await fetch(`${FAKE}/_messages`)).json()).filter((m) => m.channel_id === `dm-${MEMBER}`).map((m) => m.content).join('\n'), { timeout: 10_000 })
      .toContain("You're in");
    await clickDiscord(page);
    await expect(page).toHaveURL(`${BASE}/`);

    // Someone who is not in the server is turned away.
    await fakeUser({ id: OUTSIDER, username: 'outsider', member: false });
    const seen = page.waitForRequest((r) => r.url().includes('discord=not_member'));
    await page.context().clearCookies();
    await clickDiscord(page);
    await seen;
    await expect(page.getByText('You need to be in the Waystone Discord to log in with Discord.')).toBeVisible();
    expect((await requests(admin)).pending.some((q) => q.discord_user_id === OUTSIDER)).toBe(false);
  } finally {
    await removeUser(admin, 'jana');
    await removeRequest(admin, MEMBER);
    await setGuild(admin, '');
    await adminCtx.close();
    await admin.dispose();
  }
});

test('a refused request stays refused until it is removed', async ({ page }) => {
  const admin = await apiAs(env.ADMIN_USERNAME);
  const ID = '800000000000000102';

  try {
    await setGuild(admin, env.DISCORD_GUILD);
    await fakeUser({ id: ID, username: 'tomas', global_name: 'Tomas' });
    await clickDiscord(page);
    await expect(page.getByText('An admin will look at your request')).toBeVisible();

    // A pending request can't be removed, only refused.
    const pending = await admin.delete(`/api/admin/access-requests/${ID}`);
    expect(pending.status()).toBe(409);
    expect((await pending.json()).code).toBe('request_pending');
    expect((await admin.post(`/api/admin/access-requests/${ID}/refuse`)).ok()).toBeTruthy();

    await clickDiscord(page);
    await expect(page.getByText('Your request was declined')).toBeVisible();

    // After Remove, asking again makes a new request.
    expect((await admin.delete(`/api/admin/access-requests/${ID}`)).ok()).toBeTruthy();
    await clickDiscord(page);
    await expect(page.getByText('An admin will look at your request')).toBeVisible();
    expect((await requests(admin)).pending.some((q) => q.discord_user_id === ID)).toBe(true);
  } finally {
    await removeRequest(admin, ID);
    await setGuild(admin, '');
    await admin.dispose();
  }
});
