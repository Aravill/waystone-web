// @ts-check
const { test, expect, loginAs, apiAs, deleteSession, openCalendar, goToMonth, dateFromToday } = require('./helpers');
const env = require('./env');

// The demo seed has a Lantern Road poll date an hour into next week's Age of Sojourn for Adam (config.go).
const DAY = '.home-cal .ucal-day.has-clash.has-need:not(.out)';

const longDay = (ymd) => new Date(ymd + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
const shortDay = (ymd) => new Date(ymd + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });

/** Wait for the user calendar's month (Home or /calendar) and page on when `ymd` is in the next one. */
async function showMonthOf(page, ymd) {
  const loaded = () => expect(page.locator('.ucal-grid')).toHaveAttribute('aria-busy', 'false');
  await loaded();
  if (ymd.slice(0, 7) !== dateFromToday(0).slice(0, 7)) {
    await page.getByRole('button', { name: 'Next month' }).click();
    await loaded();
  }
}

test('a player answers a poll from the Home month and sees the clash', async ({ page }) => {
  await loginAs(page, 'adam');
  await page.goto('/');

  const month = page.locator('.home-cal');
  await expect(month.getByRole('heading', { name: 'This month' })).toBeVisible();
  const day = page.locator(DAY);
  await showMonthOf(page, dateFromToday(7));
  await expect(day).toHaveCount(1);
  await expect(day.locator('.ucal-need-dot')).toBeVisible();

  await day.click();
  const card = month.locator('.ucal-card').filter({ has: page.locator('.panel-session-time', { hasText: 'The Lantern Road' }) });
  await expect(card.locator('.ucal-clash-line')).toContainText('Clashes with Age of Sojourn');
  const waiting = page.locator('.rl').filter({ hasText: 'The Lantern Road' });
  await expect(waiting).toHaveCount(1);
  const saved = page.waitForResponse((r) => r.url().includes('/responses') && r.request().method() === 'POST' && r.ok());
  await card.getByRole('button', { name: 'Yes' }).click();
  await saved;
  await expect(card.getByRole('button', { name: 'Yes' })).toHaveClass(/selected/);
  // "Waiting for your reply" under the month follows at once.
  await expect(waiting).toHaveCount(0);
  const picked = month.locator('.ucal-day.is-selected');
  await expect(picked).not.toHaveClass(/has-need/);
  await expect(picked).toHaveClass(/has-clash/);

  // The reply is kept: a reload shows it, and the owed marker is gone.
  await page.reload();
  const again = page.locator('.home-cal .ucal-day.has-clash:not(.out)');
  await showMonthOf(page, dateFromToday(7));
  await expect(again).toHaveCount(1);
  await expect(again.locator('.ucal-need-dot')).toBeHidden();
  await again.click();
  await expect(page.locator('.home-cal .ucal-card').filter({ has: page.locator('.panel-session-time', { hasText: 'The Lantern Road' }) }).getByRole('button', { name: 'Yes' })).toHaveClass(/selected/);

  // The same entry is on /calendar.
  await page.goto('/calendar');
  const clash = page.locator('.ucal-day.has-clash:not(.out)');
  await showMonthOf(page, dateFromToday(7));
  await expect(clash).toHaveCount(1);
  await expect(clash.locator('.ucal-entry').filter({ hasText: 'LR' })).toHaveCount(1);
});

test('a reply under the month shows in the month too', async ({ page, game }) => {
  const date = dateFromToday(5);
  await game.create({ date, time: '10:00' });
  await loginAs(page, 'adam');
  await page.goto('/');
  await showMonthOf(page, date);
  const cell = page.locator('.home-cal .ucal-day:not(.out)').filter({ has: page.locator('.ucal-time', { hasText: '10:00' }) });
  await expect(cell).toHaveClass(/has-need/);
  await page.locator('.rl').filter({ hasText: '10:00–14:00' }).getByRole('button', { name: 'No' }).click();
  await expect(cell).not.toHaveClass(/has-need/);
  await expect(cell.locator('.ucal-mark--declined')).toHaveCount(1);
});

test('the month agenda lists only the month on show', async ({ page, game }) => {
  const now = new Date();
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const before = ymd(new Date(now.getFullYear(), now.getMonth() + 3, 27));
  const first = ymd(new Date(now.getFullYear(), now.getMonth() + 4, 1));
  await game.create({ date: before, time: '11:15' });
  await game.create({ date: first, time: '11:15' });
  await loginAs(page, 'adam');
  await openCalendar(page);
  const row = (day) => page.locator('.agenda-row').filter({ hasText: shortDay(day) }).filter({ hasText: '11:15' });
  await goToMonth(page, before);
  await expect(row(before)).toHaveCount(1);
  await expect(row(first)).toHaveCount(0);
  await goToMonth(page, first);
  await expect(row(first)).toHaveCount(1);
  await expect(row(before)).toHaveCount(0);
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

  test('Home shows the viewer\'s day and time together', async ({ page, game }) => {
    await game.create({ date: dateFromToday(5), time: '00:30', duration: 240 });
    await loginAs(page, 'adam');
    await page.goto('/');
    const poll = page.locator('.rl').filter({ hasText: '23:30' });
    await expect(poll.locator('.rl-meta')).toContainText(/^23:30–03:30 \(00:30–04:30 CES?T\)/);
    await expect(poll.locator('.rl-day b')).toHaveText(String(Number(dateFromToday(4).slice(8))));
  });

  test('the DM picks dates in the game\'s zone', async ({ page, game }) => {
    const [stored, picked] = [dateFromToday(5), dateFromToday(6)];
    const session = await game.create({ date: stored, time: '00:30', duration: 240 });
    const admin = await apiAs(env.ADMIN_USERNAME);
    let made = [];
    try {
      await loginAs(page, env.ADMIN_USERNAME);
      await page.goto(`/games/${game.id}/calendar?session=${session.id}`);
      const cal = page.locator('#calendarPage');
      const card = cal.locator(`.panel-session[data-session="${session.id}"]`);
      await expect(card.locator('.panel-session-time')).toHaveText(/^23:30–03:30/);
      await card.getByRole('button', { name: 'Copy' }).click();

      // The month is in the game's zone now: the session sits on its own day there, and that day is taken.
      await expect(cal.locator('.pick-zone')).toHaveText('Days and times are in the game’s time zone, Europe/Prague (yours is Europe/London).');
      await goToMonth(page, stored);
      const taken = cal.locator('.calendar-day:not(.other-month)').filter({ has: page.locator('.day-time', { hasText: '00:30' }) });
      await expect(taken.locator('.day-number').last()).toHaveText(String(Number(stored.slice(8))));
      await expect(taken).toHaveAttribute('aria-label', 'That day already has a session');

      await goToMonth(page, picked);
      await cal.getByRole('button', { name: new RegExp(`^Add ${longDay(picked)} to the poll`) }).click();
      await cal.getByRole('button', { name: 'Next: set times (1)' }).click();
      const dialog = page.getByRole('dialog', { name: 'Suggest dates' });
      await expect(dialog.getByLabel(`Start on ${shortDay(picked)}`)).toHaveValue('00:30');
      await expect(dialog.getByLabel('Timezone')).toHaveValue('Europe/Prague');
      const posted = page.waitForResponse((r) => /\/polls$/.test(r.url()) && r.request().method() === 'POST');
      await dialog.getByRole('button', { name: 'Suggest 1 date' }).click();
      made = (await (await posted).json()).sessions;
      expect(made.map((s) => [s.date, s.time, s.timezone])).toEqual([[picked, '00:30', 'Europe/Prague']]);

      // Picking is over: back in the DM's own zone, on the evening before.
      await goToMonth(page, dateFromToday(5));
      await expect(cal.locator('.pick-zone')).toBeHidden();
      const own = cal.locator('.calendar-day:not(.other-month)').filter({ has: page.locator('.day-time', { hasText: '23:30' }) });
      await expect(own.locator('.day-number').last()).toHaveText(String(Number(dateFromToday(5).slice(8))));
    } finally {
      for (const s of made) await deleteSession(admin, game.id, s.id);
      await admin.dispose();
    }
  });
});
