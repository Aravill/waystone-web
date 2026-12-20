// @ts-check
const { test, expect, loginAs } = require('./helpers');

// The demo seed has a Lantern Road poll date an hour into next week's Age of Sojourn for Adam (config.go).
const DAY = '.home-cal .ucal-day.has-clash.has-need:not(.out)';

test('a player answers a poll from the Home month and sees the clash', async ({ page }) => {
  await loginAs(page, 'adam');
  await page.goto('/');

  const month = page.locator('.home-cal');
  await expect(month.getByRole('heading', { name: 'This month' })).toBeVisible();
  // The date is a week away, so it can be in next month.
  const day = page.locator(DAY);
  if ((await day.count()) === 0) await month.getByRole('button', { name: 'Next month' }).click();
  await expect(day).toHaveCount(1);
  await expect(day.locator('.ucal-need-dot')).toBeVisible();

  await day.click();
  const card = month.locator('.ucal-card').filter({ has: page.locator('.panel-session-time', { hasText: 'The Lantern Road' }) });
  await expect(card.locator('.ucal-clash-line')).toContainText('Clashes with Age of Sojourn');
  const saved = page.waitForResponse((r) => r.url().includes('/responses') && r.request().method() === 'POST' && r.ok());
  await card.getByRole('button', { name: 'Yes' }).click();
  await saved;
  await expect(card.getByRole('button', { name: 'Yes' })).toHaveClass(/selected/);
  const picked = month.locator('.ucal-day.is-selected');
  await expect(picked).not.toHaveClass(/has-need/);
  await expect(picked).toHaveClass(/has-clash/);

  // The reply is kept: a reload shows it, and the owed marker is gone.
  await page.reload();
  const again = page.locator('.home-cal .ucal-day.has-clash:not(.out)');
  if ((await again.count()) === 0) await page.locator('.home-cal').getByRole('button', { name: 'Next month' }).click();
  await expect(again).toHaveCount(1);
  await expect(again.locator('.ucal-need-dot')).toBeHidden();
  await again.click();
  await expect(page.locator('.home-cal .ucal-card').filter({ has: page.locator('.panel-session-time', { hasText: 'The Lantern Road' }) }).getByRole('button', { name: 'Yes' })).toHaveClass(/selected/);

  // The same entry is on /calendar.
  await page.goto('/calendar');
  const clash = page.locator('.ucal-day.has-clash:not(.out)');
  if ((await clash.count()) === 0) await page.getByRole('button', { name: 'Next month' }).click();
  await expect(clash).toHaveCount(1);
  await expect(clash.locator('.ucal-entry').filter({ hasText: 'LR' })).toHaveCount(1);
});
