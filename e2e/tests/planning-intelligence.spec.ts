import { test, expect } from '@playwright/test';
import { signIn, selectTeam } from './helpers';

/**
 * Stories 7.2 and 7.3, end to end.
 *
 * The scenario planner's whole promise is that asking a question changes nothing, and that
 * is a claim only a real round trip can check: a unit test asserts what was sent, not what
 * the server did with it.
 */
test('a scenario answers the question without changing the plan', async ({ page }) => {
  await signIn(page);
  await page.goto('/team-capacity');
  await selectTeam(page, 'Customer Experience');

  const sprintSelect = page.getByLabel('Active Sprint:');
  const value = await sprintSelect.locator('option').nth(1).getAttribute('value');
  await sprintSelect.selectOption(value!);

  const before = await readTotalEffective(page);
  expect(before).toBeGreaterThan(0);

  await page.goto('/scenario');
  await page.getByLabel('Somebody takes leave').selectOption({ index: 1 });
  await page.getByLabel('Leave hours').fill('40');
  await page.getByRole('button', { name: 'Run scenario' }).click();

  await expect(page.getByRole('status')).toContainText(/lose .* story points/);

  // The plan itself is untouched. Copying a spreadsheet to model a change is how the copy
  // becomes the plan; this is the guarantee that replaces it.
  await page.goto('/team-capacity');
  expect(await readTotalEffective(page)).toBeCloseTo(before, 1);
});

test('a forecast shows its odds and the sprints behind them', async ({ page }) => {
  await signIn(page);
  await page.goto('/team-capacity');
  await selectTeam(page, 'Customer Experience');

  await page.goto('/completion-forecast');
  await page.getByLabel(/Backlog size/).fill('100');
  // Scoped to the page content, not the whole document. The sidebar is a list of buttons
  // and one of them is now named exactly "Forecast" — icons replaced the emoji that used
  // to make those labels accidentally distinct, so scoping is the honest fix rather than
  // relying on decoration to disambiguate.
  await page.locator('.main-content').getByRole('button', { name: 'Forecast', exact: true }).click();

  await expect(page.locator('.main-content table')).toBeVisible();
  await expect(page.getByRole('row', { name: /50%/ })).toBeVisible();
  await expect(page.getByText(/From \d+ completed sprints delivering/)).toBeVisible();
});

async function readTotalEffective(page: import('@playwright/test').Page): Promise<number> {
  const row = page.getByRole('row', { name: /Total/ }).first();
  await expect(row).toBeVisible();
  const headings = await page.locator('thead th').allInnerTexts();
  const column = headings.findIndex((text) => /Effective/i.test(text) && !/SP/i.test(text));
  const text = await row.locator('td, th').nth(column).innerText();
  return Number(text.replace(/[^0-9.]/g, ''));
}
