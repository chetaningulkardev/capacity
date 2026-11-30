import { test, expect } from '@playwright/test';
import { signIn, selectTeam } from './helpers';

/**
 * The capacity sheet and the team capacity page must report the same effective hours.
 *
 * They did not. The sheet computed its own figure from working days x hours x allocation x
 * focus factor, which ignored leave, public holidays, ceremonies, reserved hours and daily
 * overrides — on the seeded data it claimed 313.6 effective hours where the server said
 * 247.2, and offered that as a CSV export. Two pages disagreeing about one sprint is the
 * defect this suite exists to catch, and only a real browser against real data can see it.
 */
test('the capacity sheet agrees with the server', async ({ page }) => {
  await signIn(page);

  await page.goto('/team-capacity');
  await selectTeam(page, 'Customer Experience');
  const sprintSelect = page.getByLabel('Active Sprint:');
  const value = await sprintSelect.locator('option').nth(1).getAttribute('value');
  await sprintSelect.selectOption(value!);

  const authoritative = await readTotalEffective(page);
  expect(authoritative).toBeGreaterThan(0);

  await page.goto('/capacity-sheet');
  const sheet = await readTotalEffective(page);

  // Same sprint, same source: the sheet reads the server's SprintCapacity now.
  expect(sheet).toBeCloseTo(authoritative, 0);
});

/**
 * Reads the effective-hours total from whichever table is on screen.
 *
 * Located by its column heading rather than by index: the two pages show different
 * columns, and an index would silently read the wrong one and still pass.
 */
async function readTotalEffective(page: import('@playwright/test').Page): Promise<number> {
  const row = page.getByRole('row', { name: /Total/ }).first();
  await expect(row).toBeVisible();

  const headings = await page.locator('thead th').allInnerTexts();
  const column = headings.findIndex((text) => /Effective/i.test(text) && !/SP/i.test(text));
  expect(column, `no effective-hours column in ${JSON.stringify(headings)}`).toBeGreaterThan(-1);

  const text = await row.locator('td, th').nth(column).innerText();
  return Number(text.replace(/[^0-9.]/g, ''));
}

test('the selected team survives a full page load', async ({ page }) => {
  await signIn(page);
  await page.goto('/team-capacity');
  await selectTeam(page, 'Customer Experience');
  await expect(page.getByLabel('Active Team:')).not.toHaveValue(/null/);

  // The selection lived only in memory, so a bookmark, a refresh or a shared deep link
  // landed on "Select a team" no matter what the user had been doing a moment earlier.
  await page.goto('/capacity-sheet');
  await expect(page.getByLabel('Active Team:')).not.toHaveValue(/null/);
  await expect(page.getByRole('row', { name: /Total/ })).toBeVisible();
});
