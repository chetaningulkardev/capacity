import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import {
  SkillCoverage,
  TeamHealth,
  SprintDependency,
  DependencyStatus,
  Webhook,
  WebhookEvent,
  CapacityScenario,
  ScenarioComparison,
  CompletionForecast,
  ActivityEntry,
  AppUser,
  AuditEvent,
  BackupSnapshot,
  BurndownPoint,
  Ceremony,
  CommitmentHealth,
  Confidence,
  CurrentUser,
  DailyCapacityOverride,
  JiraConnectionResponse,
  JiraImportResult,
  JiraIssueResponse,
  LeaveTodayRow,
  Member,
  Page,
  PublicHoliday,
  ReservedHours,
  RestoreSummary,
  RetroAction,
  Risk,
  RiskLevel,
  Sprint,
  SprintCapacity,
  SprintCommitment,
  SprintStatus,
  Story,
  StoryPayload,
  StorySummary,
  Team,
  TokenResponse,
  TeamSettings,
  UserRole
} from './models';
import { environment } from '../environments/environment';

/** Create/update body for a commitment row; the server owns id and sprint. */
export type CommitmentPayload = {
  teamName: string;
  scope?: string | null;
  committedPoints: number;
  confidence: Confidence;
  remarksJira?: string | null;
  capacityHours: number;
  overspill?: string | null;
  todoSupport?: string | null;
  position?: number;
};

/**
 * Thin, typed wrapper over the backend REST API.
 *
 * Authentication, global loading state and error normalisation are handled by HTTP
 * interceptors, so every method here is a single, readable line.
 */
@Injectable({ providedIn: 'root' })
export class CapacityApiService {
  private readonly baseUrl = environment.apiBaseUrl;
  private readonly http = inject(HttpClient);

  // ============= AUTHENTICATION =============

  /**
   * The one request that carries a password.
   *
   * Everything afterwards presents a bearer token instead, so the password is sent once
   * per session rather than on every single call.
   */
  login(username: string, password: string): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.baseUrl}/auth/login`, { username, password });
  }

  refreshToken(refreshToken: string): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${this.baseUrl}/auth/refresh`, { refreshToken });
  }

  // ============= IDENTITY =============

  /** Resolves the authenticated user's roles from the server. */
  getCurrentUser(): Observable<CurrentUser> {
    return this.http.get<CurrentUser>(`${this.baseUrl}/me`);
  }

  // ============= TEAMS =============

  createTeam(name: string): Observable<Team> {
    return this.http.post<Team>(`${this.baseUrl}/teams`, { name });
  }

  listTeams(): Observable<Team[]> {
    return this.http.get<Team[]>(`${this.baseUrl}/teams`);
  }

  updateTeam(teamId: number, name: string): Observable<Team> {
    return this.http.put<Team>(`${this.baseUrl}/teams/${teamId}`, { name });
  }

  deleteTeam(teamId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/teams/${teamId}`);
  }

  // ============= MEMBERS =============

  createMember(
    teamId: number,
    name: string,
    allocationPercent: number,
    role?: string | null,
    skills?: string | null
  ): Observable<Member> {
    return this.http.post<Member>(`${this.baseUrl}/teams/${teamId}/members`, {
      name,
      allocationPercent,
      role: role ?? null,
      skills: skills ?? null
    });
  }

  listMembers(teamId: number): Observable<Member[]> {
    return this.http.get<Member[]>(`${this.baseUrl}/teams/${teamId}/members`);
  }

  updateMember(
    memberId: number,
    name: string,
    allocationPercent: number,
    role?: string | null,
    skills?: string | null
  ): Observable<Member> {
    return this.http.put<Member>(`${this.baseUrl}/members/${memberId}`, {
      name,
      allocationPercent,
      role: role ?? null,
      skills: skills ?? null
    });
  }

  deleteMember(memberId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/members/${memberId}`);
  }

  // ============= SPRINTS =============

  createSprint(
    teamId: number,
    payload: {
      name: string;
      startDate: string;
      endDate: string;
      workingDays: number;
      hoursPerDay: number;
      focusFactor: number;
      goal?: string | null;
      status?: SprintStatus;
    }
  ): Observable<Sprint> {
    return this.http.post<Sprint>(`${this.baseUrl}/teams/${teamId}/sprints`, payload);
  }

  listSprints(teamId: number): Observable<Sprint[]> {
    return this.http.get<Sprint[]>(`${this.baseUrl}/teams/${teamId}/sprints`);
  }

  updateSprint(
    sprintId: number,
    payload: {
      name: string;
      startDate: string;
      endDate: string;
      workingDays: number;
      hoursPerDay: number;
      focusFactor: number;
      /** Omit to keep the goal already agreed; send a value to replace it. */
      goal?: string | null;
      status?: SprintStatus;
      /** The version read; omit to skip the lost-update check. */
      version?: number;
    }
  ): Observable<Sprint> {
    return this.http.put<Sprint>(`${this.baseUrl}/sprints/${sprintId}`, payload);
  }

  deleteSprint(sprintId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/sprints/${sprintId}`);
  }

  // ============= ACTIVITIES =============

  addLeave(sprintId: number, memberId: number, hours: number, date?: string): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/sprints/${sprintId}/leaves`, { memberId, hours, date });
  }

  addTraining(sprintId: number, memberId: number, hours: number, date?: string): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/sprints/${sprintId}/trainings`, { memberId, hours, date });
  }

  listActivities(sprintId: number): Observable<ActivityEntry[]> {
    return this.http.get<ActivityEntry[]>(`${this.baseUrl}/sprints/${sprintId}/activities`);
  }

  listLeavesByDate(date: string): Observable<LeaveTodayRow[]> {
    return this.http.get<LeaveTodayRow[]>(`${this.baseUrl}/reports/leaves?date=${encodeURIComponent(date)}`);
  }

  // ============= CEREMONIES =============

  addCeremony(sprintId: number, name: string, hoursPerMember: number): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/sprints/${sprintId}/ceremonies`, { name, hoursPerMember });
  }

  listCeremonies(sprintId: number): Observable<Ceremony[]> {
    return this.http.get<Ceremony[]>(`${this.baseUrl}/sprints/${sprintId}/ceremonies`);
  }

  deleteCeremony(ceremonyId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/ceremonies/${ceremonyId}`);
  }

  // ============= CAPACITY & REPORTS =============

  /** Whether the sprint has committed to more than it can deliver. */
  getCommitmentHealth(sprintId: number): Observable<CommitmentHealth> {
    return this.http.get<CommitmentHealth>(`${this.baseUrl}/sprints/${sprintId}/commitment-health`);
  }

  getCapacity(sprintId: number): Observable<SprintCapacity> {
    return this.http.get<SprintCapacity>(`${this.baseUrl}/sprints/${sprintId}/capacity`);
  }

  /**
   * Story 7.2 — asks "what if?" without saving anything.
   *
   * A POST because the question is too structured for a query string, not because it
   * writes. The server returns both the real plan and the hypothetical one, so the two
   * cannot be compared against a baseline that has since changed.
   */
  simulateScenario(sprintId: number, scenario: Partial<CapacityScenario>): Observable<ScenarioComparison> {
    return this.http.post<ScenarioComparison>(
      `${this.baseUrl}/sprints/${sprintId}/capacity/scenario`,
      scenario
    );
  }

  /** Story 7.4 — which skills this sprint is exposed on. */
  getSkillCoverage(sprintId: number): Observable<SkillCoverage[]> {
    return this.http.get<SkillCoverage[]>(`${this.baseUrl}/sprints/${sprintId}/skill-coverage`);
  }

  /** Story 7.8 — planning accuracy, spillover and churn from closed sprints. */
  getTeamHealth(teamId: number): Observable<TeamHealth> {
    return this.http.get<TeamHealth>(`${this.baseUrl}/teams/${teamId}/health`);
  }

  // ============= DEPENDENCIES (7.6) =============

  listDependencies(teamId: number): Observable<SprintDependency[]> {
    return this.http.get<SprintDependency[]>(`${this.baseUrl}/teams/${teamId}/dependencies`);
  }

  raiseDependency(
    teamId: number,
    payload: { blockingTeamId: number; description: string; neededBy?: string | null }
  ): Observable<SprintDependency> {
    return this.http.post<SprintDependency>(`${this.baseUrl}/teams/${teamId}/dependencies`, payload);
  }

  setDependencyStatus(id: number, status: DependencyStatus): Observable<SprintDependency> {
    return this.http.put<SprintDependency>(`${this.baseUrl}/dependencies/${id}/status?status=${status}`, {});
  }

  deleteDependency(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/dependencies/${id}`);
  }

  // ============= WEBHOOKS (7.9) =============

  listWebhooks(teamId: number): Observable<Webhook[]> {
    return this.http.get<Webhook[]>(`${this.baseUrl}/teams/${teamId}/webhooks`);
  }

  createWebhook(
    teamId: number,
    payload: { label: string; url: string; event: WebhookEvent }
  ): Observable<Webhook> {
    return this.http.post<Webhook>(`${this.baseUrl}/teams/${teamId}/webhooks`, payload);
  }

  setWebhookEnabled(id: number, enabled: boolean): Observable<Webhook> {
    return this.http.put<Webhook>(`${this.baseUrl}/webhooks/${id}/enabled?enabled=${enabled}`, {});
  }

  deleteWebhook(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/webhooks/${id}`);
  }

  /** Story 7.7 — the sprint as a one-page PDF for somebody who will not open a spreadsheet. */
  downloadSprintReportPdf(sprintId: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/reports/sprints/${sprintId}/report.pdf`, {
      responseType: 'blob'
    });
  }

  /** Story 7.3 — how many sprints the backlog will take, with the odds attached. */
  forecastCompletion(teamId: number, backlogPoints: number): Observable<CompletionForecast> {
    return this.http.get<CompletionForecast>(
      `${this.baseUrl}/teams/${teamId}/forecast?backlogPoints=${backlogPoints}`
    );
  }

  downloadCapacityCsv(sprintId: number): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/reports/sprints/${sprintId}/capacity.csv`, {
      responseType: 'blob'
    });
  }

  // ============= RISK REGISTER =============

  listRisks(sprintId: number): Observable<Risk[]> {
    return this.http.get<Risk[]>(`${this.baseUrl}/sprints/${sprintId}/risks`);
  }

  addRisk(
    sprintId: number,
    payload: {
      description: string;
      impact: RiskLevel;
      probability: RiskLevel;
      mitigation?: string;
    }
  ): Observable<Risk> {
    return this.http.post<Risk>(`${this.baseUrl}/sprints/${sprintId}/risks`, payload);
  }

  updateRisk(
    riskId: number,
    payload: {
      description: string;
      impact: RiskLevel;
      probability: RiskLevel;
      mitigation?: string;
    }
  ): Observable<Risk> {
    return this.http.put<Risk>(`${this.baseUrl}/risks/${riskId}`, payload);
  }

  deleteRisk(riskId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/risks/${riskId}`);
  }

  // ============= RETRO ACTIONS =============

  listRetroActions(sprintId: number): Observable<RetroAction[]> {
    return this.http.get<RetroAction[]>(`${this.baseUrl}/sprints/${sprintId}/retro-actions`);
  }

  addRetroAction(
    sprintId: number,
    payload: {
      item: string;
      category?: string;
      owner?: string;
      done?: boolean;
    }
  ): Observable<RetroAction> {
    return this.http.post<RetroAction>(`${this.baseUrl}/sprints/${sprintId}/retro-actions`, payload);
  }

  updateRetroAction(
    actionId: number,
    payload: {
      item: string;
      category?: string;
      owner?: string;
      done?: boolean;
    }
  ): Observable<RetroAction> {
    return this.http.put<RetroAction>(`${this.baseUrl}/retro-actions/${actionId}`, payload);
  }

  deleteRetroAction(actionId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/retro-actions/${actionId}`);
  }

  // ============= PUBLIC HOLIDAYS =============

  listHolidays(teamId: number): Observable<PublicHoliday[]> {
    return this.http.get<PublicHoliday[]>(`${this.baseUrl}/teams/${teamId}/holidays`);
  }

  addHoliday(teamId: number, payload: { date: string; name: string }): Observable<PublicHoliday> {
    return this.http.post<PublicHoliday>(`${this.baseUrl}/teams/${teamId}/holidays`, payload);
  }

  deleteHoliday(holidayId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/holidays/${holidayId}`);
  }

  // ============= SPRINT STORIES =============

  listStories(sprintId: number): Observable<Story[]> {
    return this.http.get<Story[]>(`${this.baseUrl}/sprints/${sprintId}/stories`);
  }

  /** Committed/delivered points, derived by the backend from the stories. */
  getStorySummary(sprintId: number): Observable<StorySummary> {
    return this.http.get<StorySummary>(`${this.baseUrl}/sprints/${sprintId}/stories/summary`);
  }

  addStory(sprintId: number, payload: StoryPayload): Observable<Story> {
    return this.http.post<Story>(`${this.baseUrl}/sprints/${sprintId}/stories`, payload);
  }

  updateStory(storyId: number, payload: StoryPayload): Observable<Story> {
    return this.http.put<Story>(`${this.baseUrl}/stories/${storyId}`, payload);
  }

  deleteStory(storyId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/stories/${storyId}`);
  }

  // ============= TEAM SETTINGS =============

  /** Never 404s: a team with no saved settings gets the documented defaults. */
  getTeamSettings(teamId: number): Observable<TeamSettings> {
    return this.http.get<TeamSettings>(`${this.baseUrl}/teams/${teamId}/settings`);
  }

  saveTeamSettings(teamId: number, payload: Omit<TeamSettings, 'teamId'>): Observable<TeamSettings> {
    return this.http.put<TeamSettings>(`${this.baseUrl}/teams/${teamId}/settings`, payload);
  }

  // ============= RESERVED HOURS =============

  listReservedHours(sprintId: number): Observable<ReservedHours[]> {
    return this.http.get<ReservedHours[]>(`${this.baseUrl}/sprints/${sprintId}/reserved-hours`);
  }

  /** Upsert: setting the same member twice edits the figure rather than adding a row. */
  setReservedHours(sprintId: number, memberId: number, hours: number): Observable<ReservedHours> {
    return this.http.put<ReservedHours>(`${this.baseUrl}/sprints/${sprintId}/reserved-hours`, {
      memberId,
      hours
    });
  }

  deleteReservedHours(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/reserved-hours/${id}`);
  }

  // ============= DAILY CAPACITY =============

  listDailyOverrides(sprintId: number): Observable<DailyCapacityOverride[]> {
    return this.http.get<DailyCapacityOverride[]>(`${this.baseUrl}/sprints/${sprintId}/daily-capacity`);
  }

  setDailyOverride(
    sprintId: number,
    memberId: number,
    date: string,
    hours: number
  ): Observable<DailyCapacityOverride> {
    return this.http.put<DailyCapacityOverride>(`${this.baseUrl}/sprints/${sprintId}/daily-capacity`, {
      memberId,
      date,
      hours
    });
  }

  deleteDailyOverride(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/daily-capacity/${id}`);
  }

  // ============= BURNDOWN =============

  listBurndown(sprintId: number): Observable<BurndownPoint[]> {
    return this.http.get<BurndownPoint[]>(`${this.baseUrl}/sprints/${sprintId}/burndown`);
  }

  recordBurndown(sprintId: number, date: string, remainingPoints: number): Observable<BurndownPoint> {
    return this.http.put<BurndownPoint>(`${this.baseUrl}/sprints/${sprintId}/burndown`, {
      date,
      remainingPoints
    });
  }

  clearBurndown(sprintId: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/sprints/${sprintId}/burndown`);
  }

  deleteBurndownPoint(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/burndown/${id}`);
  }

  // ============= SPRINT COMMITMENTS =============

  listCommitments(sprintId: number): Observable<SprintCommitment[]> {
    return this.http.get<SprintCommitment[]>(`${this.baseUrl}/sprints/${sprintId}/commitments`);
  }

  addCommitment(sprintId: number, payload: CommitmentPayload): Observable<SprintCommitment> {
    return this.http.post<SprintCommitment>(`${this.baseUrl}/sprints/${sprintId}/commitments`, payload);
  }

  updateCommitment(id: number, payload: CommitmentPayload): Observable<SprintCommitment> {
    return this.http.put<SprintCommitment>(`${this.baseUrl}/commitments/${id}`, payload);
  }

  deleteCommitment(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/commitments/${id}`);
  }

  // ============= USERS =============

  listUsers(): Observable<AppUser[]> {
    return this.http.get<AppUser[]>(`${this.baseUrl}/users`);
  }

  createUser(
    username: string,
    password: string,
    role: UserRole,
    scope?: { allTeams: boolean; teamIds: number[] }
  ): Observable<AppUser> {
    return this.http.post<AppUser>(`${this.baseUrl}/users`, {
      username,
      password,
      role,
      allTeams: scope?.allTeams ?? true,
      teamIds: scope?.teamIds ?? []
    });
  }

  updateUser(
    id: number,
    payload: { role?: UserRole; enabled?: boolean; allTeams?: boolean; teamIds?: number[] }
  ): Observable<AppUser> {
    return this.http.put<AppUser>(`${this.baseUrl}/users/${id}`, payload);
  }

  /** A planner resetting somebody else's password; the current one is not required. */
  resetUserPassword(id: number, newPassword: string): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/users/${id}/password`, { newPassword });
  }

  changeOwnPassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/users/me/password`, { currentPassword, newPassword });
  }

  deleteUser(id: number): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/users/${id}`);
  }

  // ============= AUDIT TRAIL =============

  listAuditEvents(page = 0, size = 50, filters: { username?: string; entityType?: string } = {}) {
    let query = `page=${page}&size=${size}`;
    if (filters.username) {
      query += `&username=${encodeURIComponent(filters.username)}`;
    }
    if (filters.entityType) {
      query += `&entityType=${encodeURIComponent(filters.entityType)}`;
    }
    return this.http.get<Page<AuditEvent>>(`${this.baseUrl}/audit-events?${query}`);
  }

  // ============= BACKUP =============

  exportBackup(): Observable<BackupSnapshot> {
    return this.http.get<BackupSnapshot>(`${this.baseUrl}/backup`);
  }

  restoreBackup(snapshot: BackupSnapshot): Observable<RestoreSummary> {
    return this.http.post<RestoreSummary>(`${this.baseUrl}/backup/restore`, snapshot);
  }

  // ============= JIRA INTEGRATION =============

  testJiraConnection(): Observable<JiraConnectionResponse> {
    return this.http.get<JiraConnectionResponse>(`${this.baseUrl}/integrations/jira/test`);
  }

  getJiraIssue(issueKey: string): Observable<JiraIssueResponse> {
    return this.http.get<JiraIssueResponse>(
      `${this.baseUrl}/integrations/jira/issue/${encodeURIComponent(issueKey)}`
    );
  }

  /** With no JQL the configured project's unfinished issues are returned. */
  searchJiraIssues(jql?: string, maxResults = 50): Observable<JiraIssueResponse[]> {
    const query = jql?.trim()
      ? `jql=${encodeURIComponent(jql.trim())}&maxResults=${maxResults}`
      : `maxResults=${maxResults}`;
    return this.http.get<JiraIssueResponse[]>(`${this.baseUrl}/integrations/jira/issues?${query}`);
  }

  /** Tells the UI whether this deployment may push changes back to Jira. */
  getJiraCapabilities(): Observable<{ writeEnabled: boolean }> {
    return this.http.get<{ writeEnabled: boolean }>(`${this.baseUrl}/integrations/jira/capabilities`);
  }

  /** Pushes the sprint's estimates back onto the issues they were imported from. */
  exportJiraPoints(sprintId: number): Observable<JiraImportResult> {
    return this.http.post<JiraImportResult>(
      `${this.baseUrl}/integrations/jira/sprints/${sprintId}/export`,
      {}
    );
  }

  /** Creates a story per issue; issues already imported into the sprint are skipped. */
  importJiraIssues(
    sprintId: number,
    payload: { issueKeys: string[]; storyPoints?: number; complexity?: number }
  ): Observable<JiraImportResult> {
    return this.http.post<JiraImportResult>(
      `${this.baseUrl}/integrations/jira/sprints/${sprintId}/import`,
      payload
    );
  }
}
