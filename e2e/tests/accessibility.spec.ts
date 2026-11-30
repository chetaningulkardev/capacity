import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signIn, selectTeam } from './helpers';

/**
 * Every page is scanned against WCAG 2.1 A and AA.
 *
 * ESLint's template rules catch a narrow, structural class of problem — a click handler
 * with no key handler, a label bound to nothing — and all 26 of those it originally found
 * are fixed. They cannot see anything that depends on rendered output: a colour pair that
 * fails contrast, a control whose accessible name is empty once Angular has bound it, a
 * heading order that only exists after data arrives. This scan found three such defects
 * that lint reported as clean:
 *
 *   - the role dropdown on Access Control had no accessible name at all, so a screen
 *     reader announced "combo box" with no indication of whose role it changed;
 *   - the calendar faded adjacent-month cells with `opacity: 0.38`, which multiplied
 *     through to the sprint names inside them and left text at 1.81:1;
 *   - the velocity percentages used an amber that reads at 2.94:1 on white.
 *
 * A team is selected first because most pages render almost nothing without one, and an
 * empty page trivially passes.
 */
const PAGES = [
  'dashboard',
  'teams',
  'members',
  'sprints',
  'stories',
  'calendar',
  'team-capacity',
  'capacity-sheet',
  'velocity',
  'burndown',
  'holidays',
  'daily-capacity',
  'access-control',
  'backup',
  'audit-log',
  'team-settings',
  'risks',
  'retro',
  'forecast',
  'program-view',
  'member-capacity',
  'utilization-report',
  'export-capacity',
  'sprint-metrics',
  'sprint-commitment',
  'preferences',
  'sprint-capacity-reports',
  'scenario',
  'completion-forecast',
  'team-health',
  'dependencies',
  'integrations',
  'help'
];

test.describe('accessibility', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page);
    await page.goto('/team-capacity');
    await selectTeam(page, 'Customer Experience');
  });

  for (const name of PAGES) {
    test(`/${name} has no WCAG A or AA violations`, async ({ page }) => {
      await page.goto(`/${name}`);

      // Waits for the page to actually settle rather than for a fixed interval. A scan of
      // a half-rendered page reports violations that do not exist — a heading not yet
      // present, a control whose label arrives with the data — and a fixed timeout only
      // holds while the machine is idle. This suite failed on three pages during a run
      // that took twenty times its usual duration, for exactly that reason.
      await page.waitForLoadState('networkidle');
      await expect(page.locator('main, .main-content').first()).toBeVisible();

      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();

      // Named in the failure message, with the offending markup: "3 violations" alone
      // gives nothing to act on when this fails in CI where the page cannot be opened.
      const summary = results.violations.map(
        (violation) =>
          `${violation.id} (${violation.impact}) x${violation.nodes.length}: ` +
          violation.nodes[0]?.html?.slice(0, 120)
      );
      expect(summary, `accessibility violations on /${name}`).toEqual([]);
    });
  }
});
