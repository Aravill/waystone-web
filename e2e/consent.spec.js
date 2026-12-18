// @ts-check
const base = require('./helpers');
const { expect, loginAs, apiAs } = base;
const env = require('./env');

const PASSWORD = 'Sturdy-Pass-42';

/**
 * A fresh player and a game of testy's. Teardown: the game, then the player.
 */
const test = base.test.extend({
  world: async ({}, use) => {
    const admin = await apiAs(env.ADMIN_USERNAME);
    const testy = await apiAs('testy');
    const username = `consent${Date.now()}`;
    const created = await admin.post('/api/admin/users', { data: { username } });
    expect(created.status(), 'create user').toBe(201);
    const body = await created.json();
    const world = { username, userId: body.user.id, invite: body.invite_token, gameId: '', title: `Consent E2E ${Date.now()}` };
    try {
      const res = await testy.post('/api/campaigns', {
        data: { title: world.title, summary: 'A game for the consent test', description: 'Test game', type: 'Campaign', system: 'D&D 5e' },
      });
      expect(res.status(), 'create game').toBe(201);
      world.gameId = (await res.json()).campaign_id;
      await use(world);
    } finally {
      if (world.gameId) await admin.delete(`/api/campaigns/${world.gameId}`);
      await admin.delete(`/api/admin/users/${body.user.id}`);
      await Promise.all([admin.dispose(), testy.dispose()]);
    }
  },
});

test('a player answers, signs up, and the DM sees the lines and the grid', async ({ page, world }) => {
  expect((await page.request.post(`/api/invite/${world.invite}/password`, { data: { new_password: PASSWORD } })).ok(), 'set password').toBeTruthy();

  // 1. answer three topics on the profile
  await page.goto('/profile/consent');
  const answer = async (topic, name) => {
    const saved = page.waitForResponse((r) => r.url().includes('/api/consent/answers/') && r.request().method() === 'PUT' && r.ok());
    await page.locator(`[role=radiogroup][aria-label="${topic}"]`).getByRole('radio', { name }).click();
    await saved;
  };
  await expect(page.getByText('Not started')).toBeVisible();
  await answer('Spiders', '1 Never mention it');
  await answer('Torture', '2 Warn me ahead of time');
  await answer('Blood', "4 I'm okay with it");
  await expect(page.getByText('Answered 3 of 35')).toBeVisible();

  // 2. testy ticks Spiders on the game's content list
  const testy = await apiAs('testy');
  const catalog = await (await testy.get('/api/consent')).json();
  const spiders = catalog.topics.find((t) => t.name === 'Spiders').id;
  const put = await testy.put(`/api/campaigns/${world.gameId}/content`, { data: { topic_ids: [spiders] } });
  expect(put.status(), 'save content list').toBe(200);

  // 3. sign up from the game page: the dialog says what the DM will see
  await page.goto(`/games/${world.gameId}`);
  await page.getByRole('button', { name: 'Sign-up' }).click();
  const dialog = page.locator('#signedUpModal');
  await expect(dialog.getByRole('heading', { name: `Signed up for ${world.title}` })).toBeVisible();
  await expect(dialog).toContainText('32 topics');
  await dialog.locator('.modal-actions').getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toBeHidden();

  // 4. the DM opens the sign-ups and sees the lines first
  await loginAs(page, 'testy');
  await page.goto(`/games/${world.gameId}?dialog=signups`);
  const modal = page.locator('#signupsModal');
  await modal.getByRole('button', { name: /Consent form · 3 of 35 answered/ }).click();
  const panel = modal.locator('.cf-panel:visible');
  await expect(panel.locator('div').filter({ has: page.getByText('Never mention it', { exact: true }) }).getByText('Spiders').first()).toBeVisible();
  await expect(panel.locator('div').filter({ has: page.getByText('Warn me ahead of time', { exact: true }) }).getByText('Torture').first()).toBeVisible();
  await expect(panel.locator('div').filter({ has: page.getByText('May come up in this game') }).getByText('Spiders')).toBeVisible();

  // 5. once accepted, the grid on the Content & consent tab flags the clash
  expect((await testy.put(`/api/campaigns/${world.gameId}/signups/${world.userId}`, { data: { status: 'Accepted' } })).status(), 'accept').toBe(200);
  await page.goto(`/games/${world.gameId}/content`);
  const row = page.locator('table.cc-grid tr', { hasText: 'Spiders' });
  await expect(row).toHaveClass(/is-clash/);
  await expect(row.locator('td').last()).toContainText('1');

  // 6. someone outside the game gets 404s, never 403s
  const adam = await apiAs('adam');
  expect((await adam.get(`/api/consent/users/${world.userId}`)).status()).toBe(404);
  expect((await adam.get(`/api/campaigns/${world.gameId}/consent`)).status()).toBe(404);
  await Promise.all([adam.dispose(), testy.dispose()]);
});
