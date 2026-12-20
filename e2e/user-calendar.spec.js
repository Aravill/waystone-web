// @ts-check
const { test, expect, loginAs, openCalendar, dateFromToday } = require('./helpers');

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

test('the game calendar shows your other game and the clash', async ({ page }) => {
  await loginAs(page, 'adam');
  const modal = await openCalendar(page);
  // The calendar opens on the first unanswered poll's month, which can be far off: step back to this week's month.
  const [y, m] = dateFromToday(7).split('-').map(Number);
  const label = new Date(y, m - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
  const current = modal.locator('.current-month');
  for (let i = 0; i < 24 && (await current.textContent()) !== label; i++) {
    const loaded = page.waitForResponse(/\/sessions\?month=/);
    await modal.getByRole('button', { name: 'Previous month' }).click();
    await loaded;
  }
  await expect(current).toHaveText(label);

  // Age of Sojourn's Confirmed session a week ahead overlaps a Lantern Road poll date.
  const day = modal.locator('.calendar-day.has-clash:not(.other-month)');
  await expect(day).toHaveCount(1);
  await expect(day.locator('.day-clash')).toBeVisible();
  await expect(day.locator('.day-other')).toContainText('LR');

  // The middle of the cell is a reply button: click the day number corner.
  await day.click({ position: { x: 4, y: 4 } });
  await expect(modal.locator('.panel-session .ucal-clash-line').first()).toContainText('Clashes with The Lantern Road');
  const other = modal.locator('.oth-card').filter({ hasText: 'The Lantern Road' });
  await expect(other.locator('.ucal-clash-line')).toContainText('Clashes with Age of Sojourn');
  await expect(other.getByRole('link', { name: 'Open in its calendar' })).toHaveAttribute('href', /\/games\/[^/]+\/calendar\?poll=/);
});

test.describe('seen from another time zone', () => {
  // The browser is in London, the game in Prague (an hour ahead).
  test.use({ timezoneId: 'Europe/London' });

  test('a session shows in the viewer\'s zone, on the day it starts there, with the game\'s time in brackets', async ({ page, game }) => {
    // 00:30 in Prague is 23:30 the evening before in London.
    const session = await game.create({ date: dateFromToday(5), time: '00:30', duration: 240 });
    await game.confirm(session);
    await loginAs(page, 'adam');
    await page.goto(`/games/${game.id}/calendar?session=${session.id}`);

    const modal = page.locator('#calendarPage');
    const card = modal.locator(`.panel-session[data-session="${session.id}"]`);
    await expect(card.locator('.panel-session-time')).toHaveText(/^23:30–03:30 \(00:30–04:30 CES?T\)$/);
    // The cell is on the evening before, with the local time only.
    const evening = Number(dateFromToday(4).slice(8));
    await expect(modal.locator('.calendar-day.is-selected .day-number').last()).toHaveText(String(evening));
    await expect(modal.locator('.calendar-day.is-selected .day-time').filter({ hasText: '23:30' })).toHaveCount(1);
  });
});
