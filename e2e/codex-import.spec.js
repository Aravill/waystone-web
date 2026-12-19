// @ts-check
const { test, expect, loginAs, apiAs } = require('./helpers');

const CODEX = '5b7e9d21-8c3a-4f6e-a1d4-7c2e9b0f3a61'; // the demo codex: Roy edits it

test.describe('Codices Markdown import', () => {
  let roy;

  test.beforeEach(async () => {
    roy = await apiAs('roy');
  });

  test.afterEach(async () => {
    const list = await (await roy.get(`/api/codices/c/${CODEX}`)).json();
    for (const p of list.pages) if (p.title.startsWith('E2E Imp ')) await roy.delete(`/api/codices/pages/${p.id}`);
    await roy.dispose();
  });

  test('two linked files import together: Overwrite keeps history, links resolve, frontmatter tags land', async ({ page }) => {
    const made = await roy.post('/api/codices/pages', { data: { title: 'E2E Imp Old', codex_id: CODEX, body: 'The old text.' } });
    expect(made.status()).toBe(201);
    const oldId = (await made.json()).page.id;

    await loginAs(page, 'roy');
    await page.goto(`/codices/c/${CODEX}`);
    await page.getByRole('button', { name: 'Import Markdown…' }).click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByRole('heading', { name: 'Import Markdown' })).toBeVisible();
    await dlg.locator('input[type=file]').setInputFiles([
      { name: 'E2E Imp Old.md', mimeType: 'text/markdown', buffer: Buffer.from('New text, see [the new one](E2E%20Imp%20New.md) and [[E2E Imp Outside]].\n') },
      { name: 'E2E Imp New.md', mimeType: 'text/markdown', buffer: Buffer.from('---\ntags: [import-test]\naliases: [E2E Imp Newer]\n---\n# E2E Imp New\n\nBack to [old](E2E%20Imp%20Old.md).\n') },
      { name: 'E2E Imp Empty.md', mimeType: 'text/markdown', buffer: Buffer.from('') }
    ]);
    await expect(dlg.getByText('Already exists: E2E Imp Old')).toBeVisible();
    await expect(dlg.getByText('Can’t import: empty')).toBeVisible();
    await dlg.getByLabel('What to do with E2E Imp Old.md').selectOption('overwrite');
    await dlg.getByRole('button', { name: 'Import 2' }).click();

    // The link to a page that exists nowhere is offered for creation.
    const missing = page.getByRole('dialog');
    await expect(missing.getByRole('heading', { name: 'Create this page?' })).toBeVisible();
    await expect(missing.getByText('E2E Imp Outside', { exact: true })).toBeVisible();
    await missing.getByRole('button', { name: 'Just save' }).click();
    await expect(page.getByText('Imported 1 page, overwrote 1, skipped 1')).toBeVisible();

    const list = await (await roy.get(`/api/codices/c/${CODEX}`)).json();
    const fresh = list.pages.find((p) => p.title === 'E2E Imp New');
    expect(fresh, 'new page exists').toBeTruthy();
    const newPage = (await (await roy.get(`/api/codices/pages/${fresh.id}`)).json());
    expect(newPage.page.body).toBe('Back to [[E2E Imp Old|old]].\n');
    expect(newPage.page.aliases).toContain('E2E Imp Newer');
    expect(newPage.tags.map((t) => t.name)).toContain('import-test');
    expect(newPage.links.find((l) => l.text === 'E2E Imp Old').page).toBeTruthy();

    const oldPage = (await (await roy.get(`/api/codices/pages/${oldId}`)).json());
    expect(oldPage.page.body).toBe('New text, see [[E2E Imp New|the new one]] and [[E2E Imp Outside]].\n');
    expect(oldPage.links.find((l) => l.text === 'E2E Imp New').page).toBeTruthy();
    expect(oldPage.links.find((l) => l.text === 'E2E Imp Outside').page).toBeFalsy();
    const revs = await (await roy.get(`/api/codices/pages/${oldId}/revisions`)).json();
    expect(revs.revisions).toHaveLength(2);
    expect(revs.revisions[0].note).toBe('Imported from E2E Imp Old.md');
    const first = await (await roy.get(`/api/codices/pages/${oldId}/revisions/1`)).json();
    expect(first.revision.body).toBe('The old text.');
  });
});
