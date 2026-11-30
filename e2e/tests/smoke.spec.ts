import { test, expect } from '@playwright/test';
import { PLANNER, VIEWER, signIn, selectTeam, unique } from './helpers';

/**
 * The journey the application exists for: sign in, describe a team, then read back the
 * capacity the server computed from it.
 *
 * It is one test rather than five because each step depends on the last — a team must
 * exist before it can have a member, and a member before there is capacity to read. Split
 * apart they would either re-run the setup four times or share hidden state between tests,
 * and both are worse than a single readable narrative.
 */
test('a planner can set up a team and read its capacity', async ({ page }) => {
  const teamName = unique('E2E Squad');
  const sprintName = unique('E2E Sprint');

  await test.step('sign in', async () => {
    await signIn(page, PLANNER);
    await expect(page.getByRole('heading', { name: /dashboard/i }).first()).toBeVisible();
  });

  await test.step('create a team', async () => {
    await page.goto('/teams');
    await page.getByLabel(/team name/i).fill(teamName);
    await page.getByRole('button', { name: 'Create team' }).click();

    await expect(page.getByRole('cell', { name: teamName })).toBeVisible();
  });

  await test.step('add a member', async () => {
    await page.goto('/members');
    await selectTeam(page, teamName);

    // Scoped to the fieldset: the page also has an edit form and a search box, and an
    // unscoped label match would be ambiguous the moment a member exists.
    const form = page.getByRole('group', { name: 'Add a member' });
    await form.getByLabel(/^Name/).fill('Asha Patel');
    await form.getByLabel(/Allocation/).fill('100');
    await page.getByRole('button', { name: 'Add member' }).click();

    // Scoped to the table: the confirmation toast also contains the name now that
    // NotificationService has a renderer, so a bare text match finds two elements.
    await expect(page.getByRole('cell', { name: 'Asha Patel' })).toBeVisible();
  });

  await test.step('create a sprint', async () => {
    await page.goto('/sprints');
    await selectTeam(page, teamName);

    const form = page.getByRole('group', { name: 'New sprint' });
    await form.getByLabel(/^Name/).fill(sprintName);
    await form.getByLabel(/Start/).fill('2026-03-02');
    await form.getByLabel(/End/).fill('2026-03-13');
    await page.getByRole('button', { name: 'Create sprint' }).click();

    await expect(page.getByText(sprintName).first()).toBeVisible();
  });

  await test.step('read the capacity the server computed', async () => {
    await page.goto('/team-capacity');
    await selectTeam(page, teamName);
    // The option text carries a status badge after the name, so it is matched on the
    // value read back from the option rather than on an exact label.
    const sprintSelect = page.getByLabel('Active Sprint:');
    const value = await sprintSelect.locator('option', { hasText: sprintName }).first().getAttribute('value');
    await sprintSelect.selectOption(value!);

    // The member row proves the whole chain held: the team, its member and the sprint all
    // reached the server, and the capacity endpoint joined them back together.
    const row = page.getByRole('row', { name: /Asha Patel/ });
    await expect(row).toBeVisible();

    // Ten working days at the team's default hours is a positive number; asserting the
    // exact figure here would duplicate the backend's formula tests, which own that.
    const net = await row.getByRole('cell').nth(5).innerText();
    expect(Number(net.replace(/[^0-9.]/g, ''))).toBeGreaterThan(0);
  });
});

test('a viewer is kept out of the pages that only make sense for a planner', async ({ page }) => {
  await signIn(page, VIEWER);

  // The guard redirects rather than rendering a page of disabled controls.
  await page.goto('/access-control');
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('a wrong password is refused and says so', async ({ page }) => {
  await page.goto('/dashboard');
  await page.getByLabel('Username', { exact: true }).fill(PLANNER.username);
  await page.getByLabel('Password', { exact: true }).fill('not-the-password');
  await page.getByRole('button', { name: /sign in/i }).click();

  // Before this was handled the server answered 500 and the form said nothing useful.
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(/username or password/i);
});

test('feedback raised by a routed page is actually visible', async ({ page }) => {
  await signIn(page, PLANNER);
  await page.goto('/teams');

  await page.getByLabel(/team name/i).fill(unique('Toast Check'));
  await page.getByRole('button', { name: 'Create team' }).click();

  // NotificationService had no renderer at all: eight components raised 26 toasts between
  // them and none ever reached the screen. Only the shell's own separate message pair was
  // displayed, and routed pages could not reach it.
  await expect(page.locator('.toast')).toBeVisible();
  await expect(page.locator('.toast')).toContainText(/created/i);
});
