export interface MenuItem {
  label: string;
  icon: string;
  route?: string;
  section?: string;
  children?: MenuItem[];
}

export const MENU_STRUCTURE: MenuItem[] = [
  { label: 'Dashboard', icon: 'chart-bar', route: 'dashboard', section: 'main' },
  { label: 'Program View', icon: 'globe', route: 'program-view', section: 'main' },
  {
    label: 'Planning',
    icon: 'clipboard',
    section: 'planning',
    children: [
      { label: 'Teams', icon: 'users', route: 'teams' },
      { label: 'Members', icon: 'user', route: 'members' },
      { label: 'Sprints', icon: 'sprint', route: 'sprints' }
    ]
  },
  {
    label: 'Sprint Operations',
    icon: 'grid',
    section: 'operations',
    children: [
      { label: 'Sprint Stories', icon: 'file-text', route: 'stories' },
      { label: 'Capacity Sheet', icon: 'clipboard', route: 'capacity-sheet' },
      { label: 'Daily Capacity', icon: 'calendar', route: 'daily-capacity' },
      { label: 'Sprint Calendar', icon: 'calendar', route: 'calendar' },
      { label: 'Sprint Capacity Reports', icon: 'calendar', route: 'sprint-capacity-reports' },
      { label: 'Public Holidays', icon: 'party', route: 'holidays' },
      { label: 'Risk Register', icon: 'warning', route: 'risks' },
      { label: 'Dependencies', icon: 'link', route: 'dependencies' },
      { label: 'Retro Actions', icon: 'refresh', route: 'retro' }
    ]
  },
  {
    label: 'Capacity Analysis',
    icon: 'chart-line',
    section: 'analysis',
    children: [
      { label: 'Sprint Metrics', icon: 'chart-bar', route: 'sprint-metrics' },
      { label: 'Team Capacity', icon: 'chart-bar', route: 'team-capacity' },
      { label: 'Member Capacity', icon: 'user', route: 'member-capacity' },
      { label: 'Burndown Chart', icon: 'flame', route: 'burndown' },
      { label: 'Velocity Trend', icon: 'chart-line', route: 'velocity' },
      { label: 'Scenario Planner', icon: 'crystal-ball', route: 'scenario' },
      { label: 'Completion Forecast', icon: 'dice', route: 'completion-forecast' },
      { label: 'Team Health', icon: 'pulse', route: 'team-health' }
    ]
  },
  {
    label: 'Reports',
    icon: 'file-text',
    section: 'reports',
    children: [
      { label: 'Sprint Commitment', icon: 'link', route: 'sprint-commitment' },
      { label: 'Forecast', icon: 'crystal-ball', route: 'forecast' },
      { label: 'Utilization Report', icon: 'chart-bar', route: 'utilization-report' },
      { label: 'Export Capacity', icon: 'download', route: 'export-capacity' },
      { label: 'Audit Log', icon: 'file-text', route: 'audit-log' }
    ]
  },
  {
    label: 'Settings',
    icon: 'settings',
    section: 'settings',
    children: [
      { label: 'Access Control', icon: 'shield', route: 'access-control' },
      { label: 'Team Settings', icon: 'users', route: 'team-settings' },
      { label: 'System Preferences', icon: 'settings', route: 'preferences' }
    ]
  },
  { label: 'Help & Docs', icon: 'search', route: 'help', section: 'support' }
];
