// @ts-check
const { test, expect, loginAs, apiAs, dateFromToday } = require('./helpers');
const env = require('./env');

test('a player sees the next session with their reply and character', async ({ page, game }) => {
  const s = await game.create({ date: dateFromToday(1), time: '19:00' });
  await game.replyAs('roy', s, 'Accepted');
  await game.confirm(s);

  await loginAs(page, 'roy');
  await page.goto('/');
  const next = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Your next session' }) });
  await expect(next.locator('.role-chip')).toHaveText('You play');
  await expect(next.getByText("You're coming")).toBeVisible();
  await expect(next.getByText('tomorrow')).toBeVisible();
  await expect(next.getByRole('link', { name: 'Kael Ashenford' })).toHaveAttribute('href', /\/characters\//);
});

test('a new user sees Getting started and can hide it for good', async ({ page }) => {
  const admin = await apiAs(env.ADMIN_USERNAME);
  const username = `homenew${Date.now()}`;
  const created = await admin.post('/api/admin/users', { data: { username } });
  expect(created.status(), 'create user').toBe(201);
  const body = await created.json();
  try {
    const set = await page.request.post(`/api/invite/${body.invite_token}/password`, { data: { new_password: 'Sturdy-Pass-42' } });
    expect(set.ok(), 'set password').toBeTruthy();

    await page.goto('/');
    const box = page.locator('.home-start');
    await expect(box.getByRole('heading', { name: 'Getting started' })).toBeVisible();
    await expect(box.locator('.home-steps > li')).toHaveCount(3);
    await expect(box.getByRole('heading', { name: 'Link Discord' })).toBeVisible();
    await expect(box.getByRole('link', { name: 'Sign up' }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Open to join' })).toBeHidden();

    const hidden = page.waitForResponse((r) => r.url().includes('/api/profile/home-steps/hide') && r.ok());
    await box.getByRole('button', { name: 'Hide for good' }).click();
    await hidden;
    await expect(box).toBeHidden();

    await page.reload();
    await expect(page.locator('.page-subtitle')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Getting started' })).toHaveCount(0);
  } finally {
    await admin.delete(`/api/admin/users/${body.user.id}`);
    await admin.dispose();
  }
});
