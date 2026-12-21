// Push notifications: devices subscribe through the API with keys the test made, the app encrypts and
// POSTs to the fake push service (e2e/fake-push.js, which decrypts independently).
const crypto = require('node:crypto');
const { test, expect, loginAs, apiAs, sojournId, createSession, deleteSession, dateFromToday } = require('./helpers');
const env = require('./env');

const FAKE = `http://127.0.0.1:${env.PUSH_PORT}`;
const CHROME_WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36';

/** Subscribe `api` with fresh keys registered in the fake; returns the device. */
async function pushDevice(api, ua = CHROME_WIN) {
  const fakeId = crypto.randomUUID();
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  const keys = { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') };
  await fetch(`${FAKE}/_register`, {
    method: 'POST',
    body: JSON.stringify({ id: fakeId, private_key: ecdh.getPrivateKey().toString('base64url'), public_key: keys.p256dh, auth: keys.auth }),
  });
  const endpoint = `${FAKE}/push/${fakeId}`;
  const res = await api.post('/api/push/subscriptions', { data: { endpoint, keys }, headers: { 'User-Agent': ua } });
  expect([200, 201]).toContain(res.status());
  return { fakeId, endpoint, device: (await res.json()).device };
}

const pushesOf = async (fakeId) => (await fetch(`${FAKE}/_pushes?id=${fakeId}`)).json();
const devicesOf = async (api) => (await (await api.get('/api/push')).json()).devices;

async function clearDevices(api) {
  for (const d of await devicesOf(api)) await api.delete(`/api/push/subscriptions/${d.id}`);
}

test('a confirmed session reaches a subscribed player, and a bad endpoint is refused', async () => {
  const admin = await apiAs(env.ADMIN_USERNAME);
  const testy = await apiAs('testy');
  const id = await sojournId(admin);
  let session;
  try {
    const bad = await testy.post('/api/push/subscriptions', { data: { endpoint: 'https://evil.example/x', keys: { p256dh: 'x', auth: 'y' } } });
    expect(bad.status()).toBe(400);
    expect((await bad.json()).error).toBe('bad_endpoint');

    const dev = await pushDevice(testy);
    expect(dev.device.label).toBe('Chrome on Windows');

    session = await createSession(admin, id, { date: dateFromToday(3), time: '19:00' });
    const confirm = await admin.put(`/api/campaigns/${id}/sessions/${session.id}`, { data: { status: 'Confirmed' } });
    expect(confirm.ok()).toBeTruthy();

    await expect.poll(async () => (await pushesOf(dev.fakeId)).some((p) => /confirmed the session/.test(p.payload.body)), { timeout: 15_000 }).toBe(true);
    const push = (await pushesOf(dev.fakeId)).find((p) => /confirmed the session/.test(p.payload.body));
    expect(push.payload.title).toBe('Age of Sojourn');
    expect(push.payload.body).toMatch(/confirmed the session for "Age of Sojourn" on \w{3} \d{2}\.\d{2}\.\d{4}, 19:00 CES?T/);
    expect(push.ttl).toBe('86400');
    expect(push.authorization).toMatch(/^vapid /);

    const notes = (await (await testy.get('/api/notifications')).json()).notifications;
    const own = notes.find((n) => n.session_id === session.id && n.type === 'session_confirmed');
    expect(own).toBeTruthy();
    expect(push.payload.url).toBe(own.url);
    expect(push.payload.tag).toBe(own.id);
  } finally {
    if (session) await deleteSession(admin, id, session.id);
    await clearDevices(testy);
    await fetch(`${FAKE}/_pushes`, { method: 'DELETE' });
    await Promise.all([admin.dispose(), testy.dispose()]);
  }
});

test('a toggle that is off sends nothing', async () => {
  const admin = await apiAs(env.ADMIN_USERNAME);
  const testy = await apiAs('testy');
  const id = await sojournId(admin);
  let session;
  try {
    const dev = await pushDevice(testy);
    const off = await testy.put('/api/push/toggles', { data: { sessions: false, signups: true, characters: true } });
    expect(off.ok()).toBeTruthy();

    session = await createSession(admin, id, { date: dateFromToday(4), time: '19:00' });
    await admin.put(`/api/campaigns/${id}/sessions/${session.id}`, { data: { status: 'Confirmed' } });

    // The outbox is drained in id order, so once the test push arrived anything queued before it was handled.
    const test = await testy.post('/api/push/test');
    expect(test.status()).toBe(200);
    expect((await test.json()).devices).toBe(1);
    await expect.poll(async () => (await pushesOf(dev.fakeId)).length, { timeout: 15_000 }).toBeGreaterThan(0);
    const got = await pushesOf(dev.fakeId);
    expect(got).toHaveLength(1);
    expect(got[0].payload.tag).toMatch(/^test-/);
    expect(got[0].payload.body).toContain('Push works');
  } finally {
    await testy.put('/api/push/toggles', { data: { sessions: true, signups: true, characters: true } });
    if (session) await deleteSession(admin, id, session.id);
    await clearDevices(testy);
    await fetch(`${FAKE}/_pushes`, { method: 'DELETE' });
    await Promise.all([admin.dispose(), testy.dispose()]);
  }
});

test('a 410 from the push service removes the device', async () => {
  const testy = await apiAs('testy');
  try {
    const none = await testy.post('/api/push/test');
    expect(none.status()).toBe(409);
    expect((await none.json()).error).toBe('no_devices');

    const dev = await pushDevice(testy);
    expect(await devicesOf(testy)).toHaveLength(1);
    await fetch(`${FAKE}/_status`, { method: 'POST', body: JSON.stringify({ id: dev.fakeId, status: 410 }) });
    expect((await testy.post('/api/push/test')).status()).toBe(200);
    await expect.poll(async () => (await devicesOf(testy)).length, { timeout: 15_000 }).toBe(0);
  } finally {
    await clearDevices(testy);
    await fetch(`${FAKE}/_pushes`, { method: 'DELETE' });
    await testy.dispose();
  }
});

test('logging out removes the device that login subscribed', async () => {
  const a = await apiAs('testy');
  const b = await apiAs('testy');
  try {
    // Subscribed in A, A logs out.
    await pushDevice(a);
    expect(await devicesOf(b)).toHaveLength(1);
    expect((await a.post('/auth/logout')).ok()).toBeTruthy();
    expect(await devicesOf(b)).toHaveLength(0);

    // Subscribed in A (new login), then the status check from B rebinds it to B; B's logout removes it.
    const a2 = await apiAs('testy');
    const dev = await pushDevice(a2);
    const status = await b.post('/api/push/status', { data: { endpoint: dev.endpoint } });
    expect(await status.json()).toMatchObject({ subscribed: true, id: dev.device.id });
    expect(await (await b.post('/api/push/status', { data: { endpoint: FAKE + '/push/unknown' } })).json()).toEqual({ subscribed: false });
    expect((await b.post('/auth/logout')).ok()).toBeTruthy();
    expect(await devicesOf(a2)).toHaveLength(0);
    await a2.dispose();
  } finally {
    const c = await apiAs('testy');
    await clearDevices(c);
    await fetch(`${FAKE}/_pushes`, { method: 'DELETE' });
    await Promise.all([a.dispose(), b.dispose(), c.dispose()]);
  }
});

test('Notifications page sets push toggles, lists the devices and removes one', async ({ page }) => {
  // Headless Chromium reports notifications as denied and ignores grantPermissions; pretend the user
  // has not been asked yet, so the block offers Turn on.
  await page.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "default" }));
  await loginAs(page, 'testy');
  try {
    await pushDevice(page.request, CHROME_ANDROID);
    await page.goto('/profile');
    await page.getByRole('navigation', { name: 'Profile sections' }).getByRole('link', { name: 'Notifications' }).click();
    await expect(page).toHaveURL(/\/profile\/notifications$/);
    const chip = page.getByRole('switch', { name: 'Characters as push' });
    await expect(chip).toHaveAttribute('aria-checked', 'true');
    const saved = page.waitForResponse((r) => r.url().endsWith('/api/push/toggles') && r.ok());
    await chip.click();
    await saved;
    await expect(chip).toHaveAttribute('aria-checked', 'false');
    expect((await (await page.request.get('/api/push')).json()).toggles.characters).toBe(false);
    const block = page.locator('#push');
    await expect(block.getByText('Chrome on Android')).toBeVisible();
    await expect(block.getByRole('button', { name: 'Turn on for this device' })).toBeVisible();
    await block.getByRole('button', { name: 'Remove' }).click();
    await page.getByRole('dialog', { name: 'Remove device' }).getByRole('button', { name: 'Yes' }).click();
    await expect(block.getByText('Chrome on Android')).toHaveCount(0);
    expect(await devicesOf(page.request)).toHaveLength(0);
  } finally {
    await page.request.put('/api/push/toggles', { data: { sessions: true, signups: true, characters: true } });
    await clearDevices(page.request);
    await fetch(`${FAKE}/_pushes`, { method: 'DELETE' });
  }
});
