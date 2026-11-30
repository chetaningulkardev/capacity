import { Routes } from '@angular/router';
import { MENU_STRUCTURE } from './menu.config';
import { authGuard, plannerGuard } from './core/auth.guard';

/** Landing page when no route is supplied. */
export const DEFAULT_ROUTE = 'dashboard';

/**
 * Every navigable page in the application, derived from the same menu definition
 * that renders the sidebar. Keeping one source of truth means a new menu entry can
 * never become an unreachable URL.
 */
export const APP_PAGES: readonly string[] = MENU_STRUCTURE.flatMap((item) =>
  item.children ? item.children.map((child) => child.route) : [item.route]
).filter((route): route is string => !!route);

/** Pages reachable outside the sidebar (user menu, deep links). */
const EXTRA_PAGES = ['audit-log', 'velocity', 'integrations', 'backup'];

export const ALL_PAGES: readonly string[] = Array.from(new Set([...APP_PAGES, ...EXTRA_PAGES]));

/**
 * Pages that only make sense for a user who can write. A VIEWER landing here would see
 * nothing but disabled controls, so the `plannerGuard` redirects them to the dashboard.
 */
export const PLANNER_ONLY_PAGES = new Set([
  'teams',
  'members',
  'sprints',
  'team-settings',
  'access-control',
  'backup',
  'preferences',
  'integrations',
  'dependencies'
]);

export function isKnownPage(page: string | null | undefined): boolean {
  return !!page && ALL_PAGES.includes(page);
}

/** True when the page requires write permission. */
export function isPlannerOnlyPage(page: string | null | undefined): boolean {
  return !!page && PLANNER_ONLY_PAGES.has(page);
}

/**
 * Pages that have been migrated to real routed components.
 *
 * Each needs nothing from the shell, so it can be loaded on demand: its code is not in
 * the initial bundle at all. The shell still renders the remaining pages itself, and
 * migrating those is tracked in the roadmap as story 1.3.
 */
const LAZY_PAGES: Record<string, () => Promise<unknown>> = {
  'access-control': () =>
    import('./access-control/access-control.component').then((m) => m.AccessControlComponent),
  'audit-log': () => import('./audit-log/audit-log.component').then((m) => m.AuditLogComponent),
  backup: () => import('./backup/backup.component').then((m) => m.BackupComponent),
  help: () => import('./help/help.component').then((m) => m.HelpComponent),
  // Pages whose state now comes from TeamContextService and CapacityStoreService rather
  // than from shell inputs. Each is a thin container over the presentational component,
  // so the page itself stays driven by inputs and testable in isolation.
  risks: () => import('./risks/risks.page').then((m) => m.RisksPageComponent),
  retro: () => import('./retro/retro.page').then((m) => m.RetroPageComponent),
  forecast: () => import('./forecast/forecast.page').then((m) => m.ForecastPageComponent),
  'member-capacity': () =>
    import('./member-capacity/member-capacity.page').then((m) => m.MemberCapacityPageComponent),
  'utilization-report': () =>
    import('./utilization-report/utilization-report.page').then((m) => m.UtilizationReportPageComponent),
  holidays: () => import('./holidays/holidays.page').then((m) => m.HolidaysPageComponent),
  'daily-capacity': () =>
    import('./daily-capacity/daily-capacity.page').then((m) => m.DailyCapacityPageComponent),
  burndown: () => import('./burndown/burndown.page').then((m) => m.BurndownPageComponent),
  velocity: () => import('./velocity/velocity.page').then((m) => m.VelocityPageComponent),
  'sprint-metrics': () =>
    import('./sprint-metrics/sprint-metrics.page').then((m) => m.SprintMetricsPageComponent),
  'sprint-commitment': () =>
    import('./sprint-commitment/sprint-commitment.page').then((m) => m.SprintCommitmentPageComponent),
  calendar: () => import('./calendar/calendar.page').then((m) => m.CalendarPageComponent),
  preferences: () => import('./preferences/preferences.page').then((m) => m.PreferencesPageComponent),
  teams: () => import('./teams/teams.page').then((m) => m.TeamsPageComponent),
  members: () => import('./members/members.page').then((m) => m.MembersPageComponent),
  'capacity-sheet': () =>
    import('./capacity-sheet/capacity-sheet.page').then((m) => m.CapacitySheetPageComponent),
  'team-capacity': () =>
    import('./team-capacity/team-capacity.page').then((m) => m.TeamCapacityPageComponent),
  'export-capacity': () =>
    import('./export-capacity/export-capacity.page').then((m) => m.ExportCapacityPageComponent),
  'team-settings': () =>
    import('./team-settings/team-settings.page').then((m) => m.TeamSettingsPageComponent),
  'program-view': () => import('./program-view/program-view.page').then((m) => m.ProgramViewPageComponent),
  'sprint-capacity-reports': () =>
    import('./sprint-capacity-reports/sprint-capacity-reports.page').then(
      (m) => m.SprintCapacityReportsPageComponent
    ),
  stories: () => import('./stories/stories.page').then((m) => m.StoriesPageComponent),
  dashboard: () => import('./dashboard/dashboard.page').then((m) => m.DashboardPageComponent),
  sprints: () => import('./sprints/sprints.page').then((m) => m.SprintsPageComponent),
  scenario: () => import('./scenario/scenario.page').then((m) => m.ScenarioPageComponent),
  'completion-forecast': () =>
    import('./forecast/completion-forecast.page').then((m) => m.CompletionForecastPageComponent),
  'team-health': () => import('./team-health/team-health.page').then((m) => m.TeamHealthPageComponent),
  dependencies: () => import('./dependencies/dependencies.page').then((m) => m.DependenciesPageComponent),
  integrations: () => import('./integrations/integrations.page').then((m) => m.IntegrationsPageComponent)
};

/**
 * Every page has a real URL — deep links, browser history and refresh all work — whether
 * it is rendered by the shell or loaded as its own component.
 */
export const APP_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: DEFAULT_ROUTE },
  ...ALL_PAGES.map((page) => {
    const canActivate = PLANNER_ONLY_PAGES.has(page) ? [authGuard, plannerGuard] : [authGuard];
    const lazy = LAZY_PAGES[page];
    return lazy
      ? { path: page, loadComponent: lazy as never, canActivate }
      : { path: page, children: [], canActivate };
  }),
  { path: '**', redirectTo: DEFAULT_ROUTE }
];
