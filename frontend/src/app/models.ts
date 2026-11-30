export interface Team {
  id: number;
  name: string;
}

export interface Member {
  id: number;
  teamId: number;
  name: string;
  allocationPercent: number;
  /** Job role, e.g. "Developer". Null until somebody fills the profile in. */
  role: string | null;
  /** Free-text, comma-separated skills used to spot gaps in a sprint. */
  skills: string | null;
}

export type SprintStatus = 'PLANNING' | 'ACTIVE' | 'CLOSED';

export interface Sprint {
  id: number;
  teamId: number;
  name: string;
  startDate: string;
  endDate: string;
  workingDays: number;
  hoursPerDay: number;
  focusFactor: number;
  /** What the team set out to achieve. Null when nobody has recorded one. */
  goal: string | null;
  status: SprintStatus;
  /**
   * The row version this copy was read at.
   *
   * Sending it back on an update is what turns a lost update into a visible 409: without
   * it, two planners editing the same sprint both succeed and the first one's changes
   * disappear without a trace.
   */
  version: number;
}

export interface MemberCapacity {
  memberId: number;
  memberName: string;
  grossHours: number;
  leaveHours: number;
  trainingHours: number;
  ceremonyHours: number;
  /** Hours lost to team-wide public holidays inside the sprint. */
  holidayHours: number;
  /** Hours held back for support, on-call or BAU rather than sprint work. */
  reservedHours: number;
  netHours: number;
  effectiveHours: number;
}

export interface SprintCapacity {
  sprintId: number;
  sprintName: string;
  focusFactor: number;
  totalGrossHours: number;
  totalNetHours: number;
  totalEffectiveHours: number;
  memberCapacities: MemberCapacity[];
}

export interface ActivityEntry {
  id: number;
  memberId: number;
  sprintId: number;
  type: 'LEAVE' | 'TRAINING';
  hours: number;
  activityDate: string | null;
}

export interface LeaveTodayRow {
  teamId: number;
  teamName: string;
  memberId: number;
  memberName: string;
  sprintId: number;
  sprintName: string;
  hours: number;
  date: string;
}

export interface JiraConnectionResponse {
  success: boolean;
  status: number;
  message: string;
  displayName: string | null;
  account: string | null;
}

export interface JiraIssueResponse {
  key: string;
  summary: string;
  status: string;
  assignee: string | null;
}

/**
 * The outcome of a Jira import.
 *
 * Skipped and failed issues are reported rather than thrown away, so one unreachable
 * issue never hides the ones that imported cleanly.
 */
export interface JiraImportResult {
  imported: Story[];
  skipped: string[];
  failed: string[];
}

export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface Risk {
  id: number;
  sprintId: number;
  description: string;
  impact: RiskLevel;
  probability: RiskLevel;
  mitigation: string;
  /** impact × probability, computed by the backend. */
  score: number;
  /** Bucketed score used for colour coding. */
  level: RiskLevel;
}

export interface RetroAction {
  id: number;
  sprintId: number;
  item: string;
  category: string;
  owner: string;
  done: boolean;
}

export interface PublicHoliday {
  id: number;
  teamId: number;
  /** ISO date, e.g. 2026-05-01. */
  date: string;
  name: string;
}

export type StoryType = 'STORY' | 'BUG' | 'SPIKE' | 'TECH_DEBT';
export type StoryStatus = 'TODO' | 'IN_PROGRESS' | 'DONE';

export interface Story {
  id: number;
  sprintId: number;
  /** Null when the story is not yet assigned to anyone. */
  memberId: number | null;
  title: string;
  type: StoryType;
  storyPoints: number;
  complexity: number;
  status: StoryStatus;
  acceptance: string;
  /** The row version this copy was read at; send it back to detect a lost update. */
  version: number;
}

/** Sprint totals derived by the backend from the stories themselves. */
export interface StorySummary {
  sprintId: number;
  totalStories: number;
  doneStories: number;
  committedPoints: number;
  deliveredPoints: number;
  averageComplexity: number;
  progressPercent: number;
}

/**
 * Create/update body for a story — the server assigns nothing the client may not send.
 *
 * `version` is optional: it is absent when creating, and carries the version read when
 * updating so a stale save is refused rather than silently overwriting somebody's edit.
 */
export type StoryPayload = Omit<Story, 'id' | 'sprintId' | 'version'> & { version?: number };

export interface CurrentUser {
  username: string;
  roles: string[];
  /** True when the user holds the PLANNER role. */
  canWrite: boolean;
}

/** A team's planning defaults, shared by everyone rather than per-browser. */
export interface TeamSettings {
  teamId: number;
  focusFactor: number;
  hoursPerDay: number;
  workingDays: number;
  hoursPerPoint: number;
}

export interface ReservedHours {
  id: number;
  sprintId: number;
  memberId: number;
  memberName: string;
  hours: number;
}

/** Replaces the sprint's standard hours for one member on one day. */
export interface DailyCapacityOverride {
  id: number;
  sprintId: number;
  memberId: number;
  /** ISO date. */
  date: string;
  hours: number;
}

export interface BurndownPoint {
  id: number;
  sprintId: number;
  date: string;
  remainingPoints: number;
}

export type Confidence = 'LOW' | 'MEDIUM' | 'HIGH';

export interface SprintCommitment {
  id: number;
  sprintId: number;
  teamName: string;
  scope: string | null;
  committedPoints: number;
  confidence: Confidence;
  remarksJira: string | null;
  /** Capacity the team had, in hours; story points are derived from it for the report. */
  capacityHours: number;
  /** Work carried in from the previous sprint, in the team's own words. */
  overspill: string | null;
  /** What the team still needs from somebody else before it can deliver. */
  todoSupport: string | null;
  position: number;
}

export type UserRole = 'PLANNER' | 'VIEWER';

/** A user account. The password hash never leaves the server. */
export interface AppUser {
  id: number;
  username: string;
  role: UserRole;
  enabled: boolean;
  /**
   * Unrestricted access to every team. When false, `teamIds` is the complete list of
   * teams this account may reach — anything else answers 403.
   */
  allTeams: boolean;
  teamIds: number[];
}

export interface AuditEvent {
  id: number;
  /** ISO instant. */
  occurredAt: string;
  username: string;
  action: string;
  entityType: string;
  entityId: number | null;
  details: string | null;
}

/** Spring Data's page envelope, narrowed to what the UI reads. */
export interface Page<T> {
  content: T[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Everything the server holds, as written by GET /api/backup. */
export interface BackupSnapshot {
  version: number;
  exportedAt: string;
  [key: string]: unknown;
}

export interface RestoreSummary {
  teams: number;
  members: number;
  sprints: number;
  activities: number;
  ceremonies: number;
  holidays: number;
  stories: number;
  risks: number;
  retroActions: number;
  reservedHours: number;
  dailyCapacityOverrides: number;
  burndownPoints: number;
  commitments: number;
}

export type CommitmentLevel = 'UNKNOWN' | 'OK' | 'AT_RISK' | 'OVERCOMMITTED';

/**
 * Whether a sprint has committed to more than it can deliver.
 *
 * Both figures are derived by the server — committed points from the stories, capacity
 * from the formula — so the warning can never disagree with the numbers behind it.
 */
export interface CommitmentHealth {
  sprintId: number;
  committedPoints: number;
  capacityPoints: number;
  utilisationPercent: number;
  level: CommitmentLevel;
  /** A sentence a planner can act on, not a bare number. */
  message: string;
}

/**
 * A recurring sprint event whose hours are deducted from every member's capacity.
 *
 * The API returned this shape all along; the client just never named it, so the one
 * endpoint that produced it was typed `any[]`.
 */
export interface Ceremony {
  id: number;
  sprintId: number;
  name: string;
  hoursPerMember: number;
}

/** What POST /api/auth/login and /api/auth/refresh return. */
export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  /** Seconds until the access token stops working, so a client can refresh in advance. */
  expiresIn: number;
  username: string;
  role: UserRole;
  roles: string[];
  canWrite: boolean;
}

/** A hypothetical change to a sprint (story 7.2). Nothing is saved. */
export interface CapacityScenario {
  absentMembers: number[];
  extraLeave: Array<{ memberId: number; hours: number }>;
  focusFactor: number | null;
  extraMembers: Array<{ name: string; allocationPercent: number }>;
}

/** The real plan beside the hypothetical one, with the difference already computed. */
export interface ScenarioComparison {
  baseline: SprintCapacity;
  scenario: SprintCapacity;
  deltaEffectiveHours: number;
  deltaStoryPoints: number;
}

/** A probabilistic completion forecast (story 7.3). */
export interface CompletionForecast {
  backlogPoints: number;
  sampleSprints: number;
  observedVelocities: number[];
  percentiles: Array<{ confidence: number; sprints: number }>;
  trials: number;
}

/** How exposed a team is on one skill for one sprint (story 7.4). */
export type SkillRisk = 'COVERED' | 'SINGLE_POINT' | 'UNCOVERED';

export interface SkillCoverage {
  skill: string;
  holders: string[];
  availableHours: number;
  risk: SkillRisk;
}

/** Retrospective input derived from records, not recollection (story 7.8). */
export interface TeamHealth {
  planningAccuracy: number;
  spilloverRate: number;
  churnRate: number;
  sprintsAnalysed: number;
  sprints: Array<{
    sprintId: number;
    sprintName: string;
    committedPoints: number;
    deliveredPoints: number;
    planningAccuracy: number;
    totalStories: number;
    addedAfterStart: number;
  }>;
}

export type DependencyStatus = 'OPEN' | 'RESOLVED' | 'CANCELLED';

/** One team waiting on another (story 7.6). */
export interface SprintDependency {
  id: number;
  blockedTeamId: number;
  blockedTeamName: string;
  blockingTeamId: number;
  blockingTeamName: string;
  sprintId: number | null;
  description: string;
  neededBy: string | null;
  status: DependencyStatus;
  version: number;
}

export type WebhookEvent = 'OVER_COMMITMENT' | 'SPRINT_CLOSED' | 'DEPENDENCY_RAISED';

/**
 * A notification destination (story 7.9). The URL is never returned by the server — it is
 * a bearer credential — so only a hint is available here.
 */
export interface Webhook {
  id: number;
  teamId: number;
  label: string;
  event: WebhookEvent;
  enabled: boolean;
  urlHint: string;
  version: number;
}
