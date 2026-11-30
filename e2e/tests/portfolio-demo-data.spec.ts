import { test, expect } from '@playwright/test';
import type { Locator } from '@playwright/test';
import { signIn, selectTeam } from './helpers';

async function selectOptionContaining(select: Locator, text: string): Promise<void> {
  const value = await select
    .locator('option')
    .evaluateAll(
      (options, search) => options.find((option) => option.textContent?.includes(search))?.value ?? null,
      text
    );
  if (value === null) {
    throw new Error(`No option contains "${text}".`);
  }
  await select.selectOption(value);
}

test('showcase data renders a populated burndown chart', async ({ page }) => {
  await signIn(page);
  await page.goto('/burndown');
  await selectTeam(page, 'Customer Experience');
  const sprintSelect = page.getByLabel('Active Sprint:');
  await selectOptionContaining(sprintSelect, 'Sprint 24');

  await expect(page.locator('svg.burndown-svg')).toBeVisible();
  await expect(page.locator('circle.data-point')).toHaveCount(10);
});

test('showcase data renders commitment and cross-team dependency records', async ({ page }) => {
  await signIn(page);
  await page.goto('/team-capacity');
  await selectTeam(page, 'Customer Experience');
  const activeSprintSelect = page.getByLabel('Active Sprint:');
  await expect(activeSprintSelect.locator('option').filter({ hasText: 'Sprint 25' })).toHaveCount(1);
  await selectOptionContaining(activeSprintSelect, 'Sprint 25');

  await page.goto('/dashboard');
  await expect(page.getByText(/Goal: Deliver the Release Readiness outcomes/)).toBeVisible();

  await page.goto('/sprint-commitment');
  await expect(page.locator('tbody tr').filter({ hasText: 'Customer Experience' })).toBeVisible();

  await page.goto('/dependencies');
  await expect(
    page.getByText('Service health endpoint required for the regional operations view.')
  ).toBeVisible();
});

test('program view rolls up the two seeded teams', async ({ page }) => {
  await signIn(page);
  await page.goto('/program-view');
  await page.getByRole('button', { name: /Refresh Program Data/ }).click();

  await expect(page.getByText('Customer Experience', { exact: true })).toBeVisible();
  await expect(page.getByText('Cloud Platform', { exact: true })).toBeVisible();
  await expect(page.getByText('11', { exact: true })).toBeVisible();
});
