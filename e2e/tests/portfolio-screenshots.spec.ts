import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { selectTeam, signIn } from './helpers';

const screenshotDirectory = resolve(process.cwd(), '../docs/screenshots');

async function selectSprint(page: import('@playwright/test').Page, sprintName: string): Promise<void> {
  const sprintSelect = page.getByLabel('Active Sprint:');
  const value = await sprintSelect
    .locator('option')
    .filter({ hasText: sprintName })
    .getAttribute('value');
  if (value === null) {
    throw new Error(`No sprint option contains "${sprintName}".`);
  }
  await sprintSelect.selectOption(value);
}

test('capture seven portfolio views from fictional demo data', async ({ page }) => {
  await mkdir(screenshotDirectory, { recursive: true });
  await page.setViewportSize({ width: 1600, height: 1100 });
  await signIn(page);

  await page.goto('/team-capacity');
  await selectTeam(page, 'Customer Experience');
  await selectSprint(page, 'Sprint 25');

  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Capacity Planning Dashboard' })).toBeVisible();
  await page.screenshot({
    path: resolve(screenshotDirectory, '01-delivery-overview.png'),
    fullPage: true
  });

  await page.goto('/team-capacity');
  await expect(page.locator('.main-content table.breakdown')).toBeVisible();
  await page.screenshot({
    path: resolve(screenshotDirectory, '02-team-capacity.png'),
    fullPage: true
  });

  await page.goto('/program-view');
  await page.getByRole('button', { name: /Refresh Program Data/ }).click();
  await expect(page.getByText('Cloud Platform', { exact: true })).toBeVisible();
  await page.screenshot({
    path: resolve(screenshotDirectory, '03-multi-team-program.png'),
    fullPage: true
  });

  await page.goto('/scenario');
  await page.getByLabel('Somebody takes leave').selectOption({ index: 1 });
  await page.getByLabel('Leave hours').fill('40');
  await page.getByRole('button', { name: 'Run scenario' }).click();
  await expect(page.locator('.main-content .scenario-result table')).toBeVisible();
  await page.screenshot({
    path: resolve(screenshotDirectory, '04-scenario-planning.png'),
    fullPage: true
  });

  await page.goto('/completion-forecast');
  await page.getByLabel(/Backlog size/).fill('100');
  await page.locator('.main-content').getByRole('button', { name: 'Forecast', exact: true }).click();
  await expect(page.locator('.main-content table')).toBeVisible();
  await expect(page.getByText(/From \d+ completed sprints delivering/)).toBeVisible();
  await page.screenshot({
    path: resolve(screenshotDirectory, '05-monte-carlo-forecast.png'),
    fullPage: true
  });

  await page.goto('/dependencies');
  await expect(
    page.getByText('Service health endpoint required for the regional operations view.')
  ).toBeVisible();
  await page.screenshot({
    path: resolve(screenshotDirectory, '06-cross-team-dependencies.png'),
    fullPage: true
  });

  await page.goto('/risks');
  await expect(
    page.getByRole('heading', { name: /Risk Register — Sprint 25/ })
  ).toBeVisible();
  await expect(page.getByText(/Programme status feed has not been tested/)).toBeVisible();
  await page.screenshot({
    path: resolve(screenshotDirectory, '07-risk-register.png'),
    fullPage: true
  });
});
