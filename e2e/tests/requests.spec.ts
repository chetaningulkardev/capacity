import { test, expect } from '@playwright/test';
import { signIn } from './helpers';

/**
 * Guards against the same request being issued twice for one user action.
 *
 * Both duplications this pins were invisible to every other kind of test: each request
 * succeeded, each page rendered correctly, and only the network panel showed the waste.
 * A unit test cannot see them because it stubs the HTTP layer it would need to count.
 */
test.describe('one action, one request', () => {
  test('selecting a team loads its lists once, not twice', async ({ page }) => {
    await signIn(page);
    await page.goto('/members');

    const calls: string[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (path.startsWith('/api/v1/teams/')) {
        calls.push(path);
      }
    });

    await page.getByLabel('Active Team:').selectOption({ label: 'Customer Experience' });
    await page.waitForTimeout(1500);

    // TeamContextService.selectTeam used to fetch while the shell ran its own loaders and
    // pushed the results back in, so this was six requests for three pieces of data.
    expect(calls.sort()).toEqual([
      '/api/v1/teams/1/members',
      '/api/v1/teams/1/settings',
      '/api/v1/teams/1/sprints'
    ]);
  });

  test('selecting a sprint computes its capacity once', async ({ page }) => {
    await signIn(page);
    await page.goto('/team-capacity');
    await page.getByLabel('Active Team:').selectOption({ label: 'Customer Experience' });

    const sprintSelect = page.getByLabel('Active Sprint:');
    await expect(sprintSelect.locator('option')).not.toHaveCount(1);
    const value = await sprintSelect.locator('option').nth(1).getAttribute('value');

    const calls: string[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (path.includes('/capacity')) {
        calls.push(path);
      }
    });

    await sprintSelect.selectOption(value!);
    await page.waitForTimeout(2000);

    // The store reacts to the selection; the shell must not also fetch on the side.
    expect(calls).toHaveLength(1);
  });

  test('story summaries are fetched once per sprint', async ({ page }) => {
    await signIn(page);
    await page.goto('/velocity');

    const calls: string[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (path.endsWith('/stories/summary')) {
        calls.push(path);
      }
    });

    await page.getByLabel('Active Team:').selectOption({ label: 'Customer Experience' });
    await page.waitForTimeout(2500);

    // The velocity trend needs every sprint, so several requests are expected — but each
    // sprint exactly once. The shell used to load these alongside the store.
    expect(calls.length).toBeGreaterThan(0);
    expect(new Set(calls).size).toBe(calls.length);
  });
});
