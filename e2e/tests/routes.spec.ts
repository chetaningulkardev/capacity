import { test, expect } from '@playwright/test';
import { signIn } from './helpers';

/**
 * Every page loads from its own URL without a client-side error.
 *
 * This is the check the unit tests structurally cannot make. Karma renders components in
 * isolation with a stubbed HTTP layer, so it never asks whether the server forwards
 * `/team-capacity` to `index.html`, whether the lazy chunk for a route was actually
 * emitted into `static/`, or whether a security rule blocks a script. A deep link is also
 * exactly how a bookmark or a shared link arrives, which is the case most likely to be
 * broken and least likely to be tried by hand.
 */
const PAGES = [
  'dashboard',
  'teams',
  'members',
  'sprints',
  'stories',
  'calendar',
  'team-capacity',
  'velocity',
  'burndown',
  'team-settings',
  'access-control',
  'backup',
  'audit-log',
  'help',
  // Migrated out of the shell into lazy route containers (story 1.3): each of these is
  // now its own chunk, so a broken container would show up here as a blank page.
  'risks',
  'retro',
  'forecast',
  'member-capacity',
  'utilization-report',
  'holidays',
  'daily-capacity',
  'sprint-metrics',
  'sprint-commitment',
  'preferences',
  'capacity-sheet',
  'export-capacity',
  'program-view',
  'sprint-capacity-reports',
  'scenario',
  'completion-forecast',
  'team-health',
  'dependencies',
  'integrations'
];

for (const page of PAGES) {
  test(`/${page} loads from a cold deep link`, async ({ page: browserPage }) => {
    const errors: string[] = [];
    browserPage.on('pageerror', (error) => errors.push(error.message));
    browserPage.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(message.text());
      }
    });

    await signIn(browserPage);
    await browserPage.goto(`/${page}`);

    // The URL surviving the round trip is the point: a server that fell back to the
    // default route would still render *something*, and a weaker assertion would pass.
    await expect(browserPage).toHaveURL(new RegExp(`/${page}$`));
    await expect(browserPage.locator('main, .main-content').first()).toBeVisible();
    expect(errors, `console errors on /${page}`).toEqual([]);
  });
}
