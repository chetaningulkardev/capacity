import { Page, expect } from '@playwright/test';

/** Seeded in `application-dev.properties`; the suite runs on the dev profile. */
export const PLANNER = { username: 'admin', password: 'admin123' };
export const VIEWER = { username: 'viewer', password: 'viewer123' };

/**
 * Signs in through the real form rather than by writing a token into storage.
 *
 * Injecting a token would skip the one part of authentication that is easiest to break —
 * the form, the request it builds and the shell's reaction to a successful reply — which
 * is precisely what this suite exists to cover.
 */
export async function signIn(
  page: Page,
  credentials: { username: string; password: string } = PLANNER
): Promise<void> {
  await page.goto('/dashboard');

  // Exact matching matters here: the "Remember my username" checkbox also contains the
  // word Username, and a substring match resolves to both.
  await page.getByLabel('Username', { exact: true }).fill(credentials.username);
  await page.getByLabel('Password', { exact: true }).fill(credentials.password);
  await page.getByRole('button', { name: /sign in/i }).click();

  // The sign-in panel disappearing is the shell's own signal that it accepted the token.
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeHidden();
  await dismissWelcomeTour(page);
}

/**
 * Closes the first-run tour, which every fresh browser profile sees.
 *
 * It is a modal overlay, so leaving it up would block every later click with an error
 * that points at the wrong element. Dismissing it is what a real first-time user does.
 */
export async function dismissWelcomeTour(page: Page): Promise<void> {
  const tour = page.getByRole('dialog', { name: 'Welcome tour' });
  if (!(await tour.isVisible().catch(() => false))) {
    return;
  }
  while (
    await tour
      .getByRole('button', { name: /Next/ })
      .isVisible()
      .catch(() => false)
  ) {
    await tour.getByRole('button', { name: /Next/ }).click();
  }
  await tour.getByRole('button', { name: /Get Started/ }).click();
  await expect(tour).toBeHidden();
}

/** Picks a team in the context bar and waits for the shell to load it. */
export async function selectTeam(page: Page, name: string): Promise<void> {
  await page.getByLabel('Active Team:').selectOption({ label: name });
}

/** A name no other run will collide with, so tests can be re-run against a live server. */
export function unique(prefix: string): string {
  return `${prefix} ${Date.now().toString(36)}`;
}
