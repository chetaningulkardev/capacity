import { CommonModule } from '@angular/common';
import { Component, HostListener, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { CapacityApiService } from './capacity-api.service';
import { AuthService } from './core/auth.service';
import { LoadingService } from './core/loading.service';
import { PreferencesService } from './core/preferences.service';
import { TeamContextService } from './core/team-context.service';
import { CapacityStoreService } from './core/capacity-store.service';
import { StorySummaryStoreService } from './core/story-summary-store.service';
import { SprintDataStoreService, SprintLeaveEntry } from './core/sprint-data-store.service';
import { NotificationService } from './core/notification.service';
import { ToastComponent } from './shared/toast.component';
import { IconComponent } from './shared/icon.component';
import { ApiError } from './core/error.interceptor';
import { countWorkingDays, isWeekend, parseDateInput, todayKey } from './core/date.utils';
import { DEFAULT_ROUTE, isKnownPage, isPlannerOnlyPage } from './app.routes';
import {
  Ceremony,
  LeaveTodayRow,
  Member,
  ReservedHours,
  RetroAction,
  Risk,
  RiskLevel,
  Sprint,
  SprintCapacity,
  Story,
  StorySummary,
  Team,
  TeamSettings
} from './models';
import { MENU_STRUCTURE, MenuItem } from './menu.config';
import { LoginComponent } from './login/login.component';
import { ConfirmDialogComponent } from './shared/confirm-dialog.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterOutlet,
    LoginComponent,
    ConfirmDialogComponent,
    ToastComponent,
    IconComponent
  ],
  template: `
    <!-- Top Navigation -->
    <nav class="top-nav">
      <div class="top-nav-left">
        <button class="menu-toggle" (click)="toggleSidebar()" aria-label="Toggle menu">
          <app-icon name="menu" size="lg" />
        </button>
        <div class="logo"><app-icon name="chart-bar" size="lg" /> Capacity Management</div>
      </div>
      <div class="top-nav-center">
        <h2 class="app-title">Capacity Management</h2>
      </div>
      <div class="top-nav-right">
        <button
          class="theme-toggle"
          (click)="toggleDarkMode()"
          [attr.aria-label]="darkMode ? 'Switch to light mode' : 'Switch to dark mode'"
          [title]="darkMode ? 'Light mode' : 'Dark mode'"
        >
          <app-icon [name]="darkMode ? 'sun' : 'moon'" size="lg" />
        </button>
        <div class="context-pill" *ngIf="selectedTeam">
          <span><app-icon name="users" /> {{ selectedTeam.name }}</span>
        </div>
        <div class="context-pill" *ngIf="selectedSprint">
          <span><app-icon name="sprint" /> {{ selectedSprint.name }}</span>
        </div>
        <span class="user-name" *ngIf="authUsername">{{ authUsername }}</span>
        <div class="user-menu" *ngIf="authUsername">
          <button class="profile-btn" (click)="showUserMenu = !showUserMenu" title="User menu">
            <app-icon name="user" />
          </button>
          <div class="dropdown-menu" *ngIf="showUserMenu">
            <button (click)="navigateTo('access-control')"><app-icon name="shield" /> Access Control</button>
            <button (click)="logout()"><app-icon name="logout" /> Logout</button>
          </div>
        </div>
      </div>
    </nav>

    <div class="loading-bar" *ngIf="isLoadingGlobal"></div>

    <!-- Every destructive action in the application routes through this one dialog. -->
    <app-confirm-dialog />

    <!--
      One renderer for one source. The shell used to render its own message pair here
      while every routed page raised toasts through NotificationService, which nothing
      displayed.
    -->
    <app-toast />

    <!-- Confirmation Modal -->
    <!--
        The backdrop is a mouse convenience, not a control. Escape closes both dialogs
        (globally in handleKeyboard and on the dialog itself), so the keyboard path is
        covered; giving a decorative overlay a tab stop would be worse than the warning.
      -->
    <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus -->
    <div
      class="modal-overlay"
      *ngIf="confirmDialog.show"
      (click)="onBackdropClick($event, 'confirm')"
      (keydown.escape)="cancelConfirm()"
    >
      <div
        class="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby="confirm-message"
      >
        <h3 id="confirm-title">{{ confirmDialog.title }}</h3>
        <p id="confirm-message">{{ confirmDialog.message }}</p>
        <div class="modal-actions">
          <button (click)="cancelConfirm()" class="secondary">Cancel</button>
          <button (click)="acceptConfirm()" class="danger">{{ confirmDialog.confirmLabel }}</button>
        </div>
      </div>
    </div>

    <!--
      Onboarding Wizard.

      Gated on being signed in, not only on the preference. The overlay is a sibling of
      the sign-in panel, so while it rendered for a signed-out user it covered the form
      and swallowed the click on "Sign in" — a fresh browser could not log in at all.
    -->
    <div class="modal-overlay" *ngIf="showOnboarding && isAuthenticated()">
      <div class="modal onboarding-modal" role="dialog" aria-modal="true" aria-label="Welcome tour">
        <div class="onboarding-step" *ngIf="onboardingStep === 1">
          <h2>👋 Welcome to Capacity Management!</h2>
          <p>
            Let's take a quick tour. This tool helps you plan, track and analyze your team's sprint capacity.
          </p>
          <ul>
            <li>📊 Real-time capacity calculations</li>
            <li>🔥 Burndown charts and velocity trends</li>
            <li>🗓️ Daily capacity grids</li>
            <li>📈 Multi-team Program View</li>
          </ul>
        </div>
        <div class="onboarding-step" *ngIf="onboardingStep === 2">
          <h2>🚀 Quick Start in 4 Steps</h2>
          <ol>
            <li><strong>Create a Team</strong> from Planning → Teams</li>
            <li><strong>Add Members</strong> with allocation %</li>
            <li><strong>Create a Sprint</strong> with goals & dates</li>
            <li><strong>View Capacity</strong> in Capacity Analysis</li>
          </ol>
        </div>
        <div class="onboarding-step" *ngIf="onboardingStep === 3">
          <h2>⌨️ Power User Shortcuts</h2>
          <p>Keyboard shortcuts to speed you up:</p>
          <ul class="shortcuts">
            <li><kbd>?</kbd> Show shortcuts overlay</li>
            <li><kbd>g</kbd> then <kbd>d</kbd> Go to Dashboard</li>
            <li><kbd>g</kbd> then <kbd>t</kbd> Go to Teams</li>
            <li><kbd>g</kbd> then <kbd>s</kbd> Go to Sprints</li>
            <li><kbd>n</kbd> New (context-aware)</li>
            <li><kbd>Esc</kbd> Close any modal</li>
          </ul>
        </div>
        <div class="modal-actions onboarding-actions">
          <button *ngIf="onboardingStep > 1" (click)="onboardingStep = onboardingStep - 1" class="secondary">
            ← Back
          </button>
          <span class="step-dots">
            <span class="dot" [class.active]="onboardingStep === 1"></span>
            <span class="dot" [class.active]="onboardingStep === 2"></span>
            <span class="dot" [class.active]="onboardingStep === 3"></span>
          </span>
          <button *ngIf="onboardingStep < 3" (click)="onboardingStep = onboardingStep + 1">Next →</button>
          <button *ngIf="onboardingStep === 3" (click)="finishOnboarding()">
            <app-icon name="party" /> Get Started!
          </button>
        </div>
      </div>
    </div>

    <!-- Keyboard Shortcuts Overlay -->
    <!--
        The backdrop is a mouse convenience, not a control. Escape closes both dialogs
        (globally in handleKeyboard and on the dialog itself), so the keyboard path is
        covered; giving a decorative overlay a tab stop would be worse than the warning.
      -->
    <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus -->
    <div
      class="modal-overlay"
      *ngIf="showShortcuts"
      (click)="onBackdropClick($event, 'shortcuts')"
      (keydown.escape)="showShortcuts = false"
    >
      <div class="modal shortcuts-modal" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">
        <h3 id="shortcuts-title"><span aria-hidden="true">⌨️</span> Keyboard shortcuts</h3>
        <div class="shortcuts-grid">
          <div><kbd>?</kbd> Toggle this overlay</div>
          <div><kbd>g</kbd> + <kbd>d</kbd> Dashboard</div>
          <div><kbd>g</kbd> + <kbd>t</kbd> Teams</div>
          <div><kbd>g</kbd> + <kbd>m</kbd> Members</div>
          <div><kbd>g</kbd> + <kbd>s</kbd> Sprints</div>
          <div><kbd>g</kbd> + <kbd>c</kbd> Capacity Sheet</div>
          <div><kbd>g</kbd> + <kbd>b</kbd> Burndown</div>
          <div><kbd>g</kbd> + <kbd>v</kbd> Velocity Trend</div>
          <div><kbd>g</kbd> + <kbd>r</kbd> Risk Register</div>
          <div><kbd>g</kbd> + <kbd>h</kbd> Help</div>
          <div><kbd>n</kbd> New (context-aware)</div>
          <div><kbd>Esc</kbd> Close modals</div>
        </div>
        <div class="modal-actions">
          <button (click)="showShortcuts = false">Close</button>
        </div>
      </div>
    </div>

    <!--
      Signed out, the login screen owns the whole viewport: none of the chrome above it
      does anything useful without credentials, and showing a disabled shell behind a form
      only invites people to click it.
    -->
    <app-login *ngIf="!isAuthenticated()" (signedIn)="onSignedIn($event)" />

    <div class="main-layout" *ngIf="isAuthenticated()">
      <aside class="sidebar" [class.collapsed]="sidebarCollapsed">
        <div class="sidebar-content">
          <div *ngFor="let item of menuItems" class="menu-section">
            <button
              *ngIf="!item.children && isPageVisible(item.route)"
              [class.active]="currentPage === item.route"
              (click)="navigateTo(item.route)"
              class="menu-item"
              [title]="sidebarCollapsed ? item.label : ''"
            >
              <span class="menu-icon"><app-icon [name]="item.icon" /></span>
              <span class="menu-label" *ngIf="!sidebarCollapsed">{{ item.label }}</span>
            </button>
            <div *ngIf="item.children" class="menu-group">
              <button (click)="toggleMenuGroup(item.label)" class="menu-item group-toggle">
                <span class="menu-icon"><app-icon [name]="item.icon" /></span>
                <span class="menu-label" *ngIf="!sidebarCollapsed">{{ item.label }}</span>
                <span class="expand-icon" *ngIf="!sidebarCollapsed">{{
                  expandedGroups.includes(item.label) ? '▼' : '▶'
                }}</span>
              </button>
              <div
                class="submenu"
                [class.expanded]="expandedGroups.includes(item.label)"
                *ngIf="!sidebarCollapsed"
              >
                <button
                  *ngFor="let child of item.children"
                  [hidden]="!isPageVisible(child.route)"
                  [class.active]="currentPage === child.route"
                  (click)="navigateTo(child.route)"
                  class="menu-item submenu-item"
                >
                  <span class="menu-icon"><app-icon [name]="child.icon" /></span>
                  <span class="menu-label">{{ child.label }}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </aside>

      <div class="main-content">
        <div class="container app-shell">
          <!-- Global Context Bar -->
          <section class="card context-bar" *ngIf="needsTeamContext()">
            <div class="field-row">
              <label class="grow">
                <strong>Active Team:</strong>
                <select [(ngModel)]="selectedTeamId" (change)="onTeamSelected()">
                  <option [ngValue]="null">— Select a team —</option>
                  <option *ngFor="let t of teams" [ngValue]="t.id">{{ t.name }}</option>
                </select>
              </label>
              <label class="grow" *ngIf="needsSprintContext() && selectedTeamId">
                <strong>Active Sprint:</strong>
                <select [(ngModel)]="selectedSprintId" (change)="onSprintSelected()">
                  <option [ngValue]="null">— Select a sprint —</option>
                  <option *ngFor="let s of sprints" [ngValue]="s.id">
                    {{ s.name }} {{ getSprintStatusBadge(s.id) }}
                  </option>
                </select>
              </label>
            </div>
          </section>

          <!--
            Pages that need no state from this shell are routed and lazy-loaded, so their
            code is only downloaded when somebody opens them. Migrating the rest is
            roadmap story 1.3.
          -->
          <router-outlet />

          <!-- RISK REGISTER -->
        </div>
      </div>
    </div>
  `
})
export class AppComponent implements OnInit {
  /**
   * Read-through to {@link TeamContextService}. The shell keeps the setters because its
   * template still binds these directly, but there is only one copy of the data now — a
   * second one drifted out of step the moment a routed page changed it.
   */
  get teams(): Team[] {
    return this.teamContext.teams();
  }
  set teams(teams: Team[]) {
    this.teamContext.setTeams(teams);
  }

  get members(): Member[] {
    return this.teamContext.members();
  }
  set members(members: Member[]) {
    this.teamContext.setMembers(members);
  }

  get sprints(): Sprint[] {
    return this.teamContext.sprints();
  }
  set sprints(sprints: Sprint[]) {
    this.teamContext.setSprints(sprints);
  }
  /**
   * Read-through to {@link CapacityStoreService}, which owns loading it.
   *
   * The shell used to hold and fetch this itself while the store did the same, and the
   * two would have raced on every sprint change. One owner, one request.
   */
  get capacity(): SprintCapacity | null {
    return this.capacityStore.capacity();
  }
  ceremonies: Ceremony[] = [];
  menuItems: MenuItem[] = MENU_STRUCTURE;

  isBusy = false;

  sidebarCollapsed = false;
  expandedGroups: string[] = ['Planning', 'Sprint Operations', 'Capacity Analysis', 'Reports', 'Settings'];
  currentPage = 'dashboard';
  showUserMenu = false;
  authUsername = '';
  authPassword = '';
  /** Whether the signed-in user holds the PLANNER role (resolved from `/api/me`). */
  canWrite = false;

  /**
   * Read-through to {@link TeamContextService}, which owns the selection.
   *
   * The shell held its own copy and pushed changes into the service, which worked only
   * while the shell was the only thing that could change it. Routed pages can now change
   * the team too, and a second copy would have silently disagreed with the context bar.
   */
  get selectedTeamId(): number | null {
    return this.teamContext.selectedTeamId();
  }
  set selectedTeamId(teamId: number | null) {
    this.teamContext.selectTeam(teamId);
  }

  get selectedSprintId(): number | null {
    return this.teamContext.selectedSprintId();
  }
  set selectedSprintId(sprintId: number | null) {
    this.teamContext.selectSprint(sprintId);
  }

  newTeamName = '';
  newMemberName = '';
  newMemberAllocationPct = 100;
  newSprintName = '';
  newSprintStartDate = '';
  newSprintEndDate = '';
  newSprintWorkingDays = 10;
  newSprintHoursPerDay = 8;
  newSprintFocusFactor = 0.85;
  activityMemberId: number | null = null;
  activityHours = 4;
  newCeremonyName = '';
  newCeremonyHours = 1;

  editingTeamId: number | null = null;
  editTeamName = '';
  editingMemberId: number | null = null;
  editMemberName = '';
  editMemberAllocationPct = 100;
  editingSprintId: number | null = null;
  editSprintName = '';
  editSprintStartDate = '';
  editSprintEndDate = '';
  editSprintWorkingDays = 10;
  editSprintHoursPerDay = 8;
  editSprintFocusFactor = 0.85;

  defaultFocusFactor = 0.85;
  defaultHoursPerDay = 8;
  defaultWorkingDays = 10;

  // Search/filter
  teamSearch = '';
  memberSearch = '';
  sprintSearch = '';

  // Member roles
  newMemberRole = 'Developer';
  editMemberRole = 'Developer';

  /** Hours a team needs per story point. */
  readonly hoursPerStoryPoint = 8;

  /** Reserved hours for the selected sprint, cached from the server by member id. */
  reservedHoursByMember: Record<number, ReservedHours> = {};

  // Sprint goals/status/velocity
  currentSprintGoal = '';
  currentCommittedPoints = 0;
  currentDeliveredPoints = 0;
  dailySprintDays: Date[] = [];

  // Activity categories
  activityCategory = 'vacation';
  activityDate = '';
  /** Read-through to {@link SprintDataStoreService}, which owns loading it. */
  get vacationEntries(): SprintLeaveEntry[] {
    return this.sprintData.leave();
  }
  todayLeaveRows: LeaveTodayRow[] = [];
  todayLeaveLoading = false;
  todayDateKey = '';

  // Holidays
  newHolidayName = '';
  newHolidayDate = '';

  // Burndown
  burndownTodayValue = 0;

  // Theme
  darkMode = false;

  // Onboarding & shortcuts
  showOnboarding = false;
  onboardingStep = 1;
  showShortcuts = false;
  private gPrefixActive = false;
  private gPrefixTimer: ReturnType<typeof setTimeout> | undefined;

  // Bulk import
  showBulkImport = false;
  bulkImportText = '';
  newMemberSkills = '';
  editMemberSkills = '';

  // Risks
  newRiskDesc = '';
  newRiskImpact: 'low' | 'medium' | 'high' = 'medium';
  newRiskProb: 'low' | 'medium' | 'high' = 'medium';
  cachedRisks: Risk[] = [];

  // Calendar
  calYear: number = new Date().getFullYear();
  calMonth: number = new Date().getMonth(); // 0-indexed

  // Retro
  newRetroAction = '';
  newRetroOwner = '';
  newRetroCategory: 'went-well' | 'improve' | 'stop' = 'improve';
  cachedRetros: RetroAction[] = [];

  // Stories
  suggestedStoryPoints = [1, 2, 3, 5, 8, 13, 21];
  storyView: 'by-member' | 'all' = 'by-member';
  storySearch = '';
  storyStatusFilter = '';
  /** Read-through to {@link SprintDataStoreService}, which owns loading it. */
  get cachedStories(): Story[] {
    return this.sprintData.stories();
  }
  /** Server-derived committed/delivered points, keyed by sprint id. */
  get storySummaries(): Record<number, StorySummary> {
    return this.storySummaryStore.summaries();
  }

  // Program data
  programData: {
    totalMembers: number;
    totalEffective: number;
    teams: Array<{ id: number; name: string; memberCount: number; sprintCount: number; effective: number }>;
  } = { totalMembers: 0, totalEffective: 0, teams: [] };

  confirmDialog: {
    show: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } = {
    show: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    onConfirm: () => {}
  };

  constructor(
    private api: CapacityApiService,
    private router: Router,
    private auth: AuthService,
    private loading: LoadingService,
    private preferences: PreferencesService,
    private teamContext: TeamContextService,
    private capacityStore: CapacityStoreService,
    private storySummaryStore: StorySummaryStoreService,
    private notifications: NotificationService,
    private sprintData: SprintDataStoreService
  ) {}

  /** True while any HTTP request is in flight, or during a local operation. */
  get isLoadingGlobal(): boolean {
    return this.isBusy || this.loading.isLoading();
  }

  ngOnInit(): void {
    // Credentials survive a refresh in sessionStorage; nothing is ever pre-filled.
    this.authUsername = this.auth.username();
    if (this.auth.isAuthenticated()) {
      this.resolveCurrentUser();
    }

    // The URL is the source of truth for the active page: deep links, browser
    // back/forward and refresh all work because we derive state from the route.
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe((event) => this.syncPageFromUrl(event.urlAfterRedirects));
    this.syncPageFromUrl(this.router.url);

    this.todayDateKey = todayKey();
    this.darkMode = this.preferences.isDarkMode();
    this.restorePreferences();
    this.applyTheme();
    this.showOnboarding = !this.preferences.hasCompletedOnboarding();
    if (this.auth.isAuthenticated()) {
      this.loadTeams();
    }
  }

  isAuthenticated(): boolean {
    return this.auth.isAuthenticated();
  }

  /**
   * Picks up after the login screen has already had the credentials accepted.
   *
   * The verification lives in {@link AuthService}, so this only has to load the data the
   * shell needs and re-enter the page the guard cancelled while we were signed out.
   */
  onSignedIn(username: string): void {
    this.authUsername = username;
    this.canWrite = this.auth.isPlanner();
    this.loadTeams();
    this.showSuccess(`Signed in as ${username}`);
    // The tour is held back until now, so a first-time user sees it once they are in
    // rather than over a form they still have to fill.
    this.showOnboarding = !this.preferences.hasCompletedOnboarding();
    this.navigateTo(this.currentPage);
  }

  /**
   * Pre-fills the planning defaults before any team has been selected.
   *
   * The team's own saved settings replace these the moment a team is chosen — they are a
   * cache so the "create sprint" form is sensible on first render, not a source of truth.
   */
  private restorePreferences(): void {
    const defaults = this.preferences.planningDefaults();
    this.defaultFocusFactor = defaults.focusFactor;
    this.defaultHoursPerDay = defaults.hoursPerDay;
    this.defaultWorkingDays = defaults.workingDays;
  }

  /** Reads the active page out of the URL and applies any page-entry side effects. */
  private syncPageFromUrl(url: string): void {
    const path = url.split('?')[0].split('#')[0].replace(/^\/+/, '');
    const page = isKnownPage(path) ? path : DEFAULT_ROUTE;
    if (this.currentPage === page) {
      return;
    }
    this.currentPage = page;
    this.showUserMenu = false;
    this.applyPageContext(page);
  }

  private applyPageContext(page: string): void {
    if (page === 'calendar') {
      this.calGoToday();
      if (this.selectedTeamId) this.loadSprints();
    }
    // No capacity fetch here: the store loads it when the sprint changes, so refetching
    // on every navigation between capacity pages only repeated a request already made.
  }

  finishOnboarding(): void {
    this.preferences.completeOnboarding();
    this.showOnboarding = false;
  }

  @HostListener('window:keydown', ['$event'])
  handleKeyboard(event: KeyboardEvent): void {
    // Don't trigger shortcuts when user is typing
    const target = event.target as HTMLElement;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
    ) {
      if (event.key === 'Escape') (target as HTMLInputElement).blur();
      return;
    }
    if (event.key === 'Escape') {
      this.showShortcuts = false;
      this.showOnboarding = false;
      this.confirmDialog.show = false;
      this.showBulkImport = false;
      return;
    }
    if (event.key === '?') {
      this.showShortcuts = !this.showShortcuts;
      return;
    }

    // 'g' prefix navigation
    if (event.key === 'g' && !this.gPrefixActive) {
      this.gPrefixActive = true;
      if (this.gPrefixTimer) clearTimeout(this.gPrefixTimer);
      this.gPrefixTimer = setTimeout(() => (this.gPrefixActive = false), 1500);
      return;
    }
    if (this.gPrefixActive) {
      this.gPrefixActive = false;
      const map: Record<string, string> = {
        d: 'dashboard',
        t: 'teams',
        m: 'members',
        s: 'sprints',
        c: 'capacity-sheet',
        b: 'burndown',
        v: 'velocity',
        r: 'risks',
        h: 'help',
        p: 'program-view'
      };
      if (map[event.key]) {
        this.navigateTo(map[event.key]);
        return;
      }
    }
    // 'n' for new (context-aware)
    if (event.key === 'n') {
      if (this.currentPage === 'teams')
        document.querySelector<HTMLInputElement>('input[placeholder="Platform Team"]')?.focus();
      else if (this.currentPage === 'members')
        document.querySelector<HTMLInputElement>('input[placeholder="John Doe"]')?.focus();
    }
  }

  toggleDarkMode(): void {
    this.darkMode = !this.darkMode;
    this.preferences.setDarkMode(this.darkMode);
    this.applyTheme();
  }

  applyTheme(): void {
    if (this.darkMode) document.body.classList.add('dark');
    else document.body.classList.remove('dark');
  }

  toggleSidebar(): void {
    this.sidebarCollapsed = !this.sidebarCollapsed;
  }

  /**
   * Hides navigation a VIEWER cannot use. The route guard enforces the same rule, so
   * this is presentation only — the API remains the real authority.
   */
  isPageVisible(route?: string): boolean {
    if (!route) return false;
    return this.canWrite || !isPlannerOnlyPage(route);
  }

  toggleMenuGroup(label: string): void {
    const i = this.expandedGroups.indexOf(label);
    if (i > -1) this.expandedGroups.splice(i, 1);
    else this.expandedGroups.push(label);
  }

  navigateTo(route?: string): void {
    if (!route) return;
    this.showUserMenu = false;
    // Navigation goes through the router so the URL, history and view stay in sync.
    // syncPageFromUrl() picks up the change and applies page-entry side effects.
    void this.router.navigateByUrl(`/${route}`);
  }

  needsTeamContext(): boolean {
    return [
      'members',
      'sprints',
      'capacity-sheet',
      'team-capacity',
      'member-capacity',
      'sprint-metrics',
      'export-capacity',
      'utilization-report',
      'forecast',
      'team-settings',
      'holidays',
      'daily-capacity',
      'sprint-capacity-reports',
      'burndown',
      'velocity',
      'risks',
      'retro',
      'stories'
    ].includes(this.currentPage);
  }

  needsSprintContext(): boolean {
    return [
      'team-capacity',
      'member-capacity',
      'export-capacity',
      'utilization-report',
      'daily-capacity',
      'sprint-capacity-reports',
      'burndown',
      'risks',
      'retro',
      'stories'
    ].includes(this.currentPage);
  }

  get selectedTeam(): Team | null {
    return this.teams.find((t) => t.id === this.selectedTeamId) ?? null;
  }
  get selectedSprint(): Sprint | null {
    return this.sprints.find((s) => s.id === this.selectedSprintId) ?? null;
  }
  get selectedSprintSummary(): StorySummary | null {
    return this.selectedSprintId ? (this.storySummaries[this.selectedSprintId] ?? null) : null;
  }

  onTeamSelected(): void {
    this.teamContext.selectTeam(this.selectedTeamId);
    this.selectedSprintId = null;
    this.ceremonies = [];
    this.dailySprintDays = [];
    this.reservedHoursByMember = {};
    this.loadMembers();
    this.loadSprints();
    this.loadTeamSettings();
  }

  /** The team's shared planning defaults, replacing the old per-browser preferences. */
  private loadTeamSettings(): void {
    if (!this.selectedTeamId) {
      return;
    }
    this.api.getTeamSettings(this.selectedTeamId).subscribe({
      next: (settings) => this.onTeamSettingsSaved(settings)
    });
  }

  onSprintSelected(): void {
    this.teamContext.selectSprint(this.selectedSprintId);
    if (this.selectedSprintId) {
      this.syncDailySprintDays();
      this.loadReservedHours();
      this.currentSprintGoal = this.getSprintGoal(this.selectedSprintId);
      this.currentCommittedPoints = this.getSprintCommitted(this.selectedSprintId);
      this.currentDeliveredPoints = this.getSprintDelivered(this.selectedSprintId);
      this.loadCeremonies();
      this.loadRisksCache();
      this.loadRetrosCache();
    } else {
      this.dailySprintDays = [];
      this.reservedHoursByMember = {};
      this.ceremonies = [];
      this.currentSprintGoal = '';
      this.currentCommittedPoints = 0;
      this.currentDeliveredPoints = 0;
      this.cachedRisks = [];
      this.cachedRetros = [];
    }
  }

  private showSuccess(msg: string): void {
    this.notifications.success(msg);
  }

  private showError(msg: string): void {
    this.notifications.error(msg);
  }

  logout(): void {
    this.authUsername = '';
    this.authPassword = '';
    this.canWrite = false;
    this.auth.clear();
    this.teams = [];
    this.members = [];
    this.sprints = [];
    this.selectedTeamId = null;
    this.selectedSprintId = null;
    this.showUserMenu = false;
    // Back to the landing page so the next sign-in starts from a known state. The
    // guard cancels the navigation, and the shell shows the sign-in panel instead.
    this.currentPage = DEFAULT_ROUTE;
    void this.router.navigateByUrl(`/${DEFAULT_ROUTE}`);
    this.showSuccess('Logged out');
  }

  updateCredentials(): void {
    if (!this.authUsername.trim() || !this.authPassword) {
      this.showError('Username and password are required');
      return;
    }
    this.auth.setCredentials(this.authUsername, this.authPassword);
    this.resolveCurrentUser();
    this.loadTeams();
    this.showSuccess('Credentials updated');
  }

  /**
   * Asks the server who we are. The role drives route guards and write controls, so it
   * must come from the backend rather than being inferred from the username.
   */
  private resolveCurrentUser(): void {
    if (!this.auth.isAuthenticated()) {
      return;
    }
    this.api.getCurrentUser().subscribe({
      next: (user) => {
        this.canWrite = user.canWrite;
        this.auth.setRole(user.canWrite ? 'PLANNER' : 'VIEWER');
      },
      error: (err: ApiError) => {
        // Stored credentials the server no longer accepts are worse than none: every
        // later call fails while the sign-in panel stays hidden.
        if (err?.status === 401) {
          this.auth.clear();
          this.showError('Your session has expired. Please sign in again.');
        }
        // Assume the least privilege until the server confirms otherwise.
        this.canWrite = false;
      }
    });
  }

  /** A restore replaces everything on the server, so nothing cached here is still valid. */
  onBackupRestored(): void {
    this.teamContext.clear();
    this.selectedTeamId = null;
    this.selectedSprintId = null;
    this.members = [];
    this.sprints = [];
    this.loadTeams();
  }

  /**
   * A team's saved defaults become the defaults for its next sprint, which is the whole
   * point of moving them off individual browsers.
   */
  onTeamSettingsSaved(settings: TeamSettings): void {
    this.teamContext.setTeamSettings(settings);
    this.defaultFocusFactor = settings.focusFactor;
    this.defaultHoursPerDay = settings.hoursPerDay;
    this.defaultWorkingDays = settings.workingDays;
  }

  createTeam(): void {
    if (!this.newTeamName.trim()) {
      this.showError('Team name required');
      return;
    }
    this.isBusy = true;
    this.api.createTeam(this.newTeamName.trim()).subscribe({
      next: () => {
        this.newTeamName = '';
        this.isBusy = false;
        this.showSuccess('Team created!');
        this.loadTeams();
      },
      error: (err) => {
        this.isBusy = false;
        this.handleApiError('create team', err);
      }
    });
  }

  startEditTeam(t: Team): void {
    this.editingTeamId = t.id;
    this.editTeamName = t.name;
  }

  saveEditTeam(id: number): void {
    if (!this.editTeamName.trim()) {
      this.showError('Name required');
      return;
    }
    this.api.updateTeam(id, this.editTeamName.trim()).subscribe({
      next: () => {
        this.editingTeamId = null;
        this.showSuccess('Team updated!');
        this.loadTeams();
      },
      error: (err) => this.handleApiError('update team', err)
    });
  }

  cancelEditTeam(): void {
    this.editingTeamId = null;
  }

  createMember(): void {
    if (!this.selectedTeamId || !this.newMemberName.trim()) {
      this.showError('Member name required');
      return;
    }
    this.isBusy = true;
    const alloc = this.newMemberAllocationPct / 100;
    const role = this.newMemberRole;
    const skills = this.newMemberSkills;
    this.api.createMember(this.selectedTeamId, this.newMemberName.trim(), alloc, role, skills).subscribe({
      next: () => {
        this.newMemberName = '';
        this.newMemberSkills = '';
        this.isBusy = false;
        this.showSuccess('Member added!');
        this.loadMembers();
      },
      error: (err) => {
        this.isBusy = false;
        this.handleApiError('add member', err);
      }
    });
  }

  startEditMember(m: Member): void {
    this.editingMemberId = m.id;
    this.editMemberName = m.name;
    this.editMemberAllocationPct = Math.round(m.allocationPercent * 100);
    this.editMemberRole = this.getMemberRole(m.id);
    this.editMemberSkills = this.getMemberSkillsRaw(m.id);
  }

  saveEditMember(id: number): void {
    if (!this.editMemberName.trim()) return;
    const alloc = this.editMemberAllocationPct / 100;
    this.api
      .updateMember(id, this.editMemberName.trim(), alloc, this.editMemberRole, this.editMemberSkills)
      .subscribe({
        next: () => {
          this.editingMemberId = null;
          this.showSuccess('Member updated!');
          this.loadMembers();
        },
        error: (err) => this.handleApiError('update member', err)
      });
  }

  cancelEditMember(): void {
    this.editingMemberId = null;
  }

  deleteMember(id: number): void {
    this.showConfirm('Delete Member?', 'This member will be removed from the team.', '🗑️ Delete', () => {
      this.api.deleteMember(id).subscribe({
        next: () => {
          this.clearMemberLocalState(id);
          // The backend unassigns this member's stories rather than deleting them, so
          // the sprint's committed points survive. Reload to pick that up.
          this.showSuccess('Member deleted');
          this.loadMembers();
        },
        error: (err) => this.handleApiError('delete member', err)
      });
    });
  }

  createSprint(): void {
    if (
      !this.selectedTeamId ||
      !this.newSprintName.trim() ||
      !this.newSprintStartDate ||
      !this.newSprintEndDate
    ) {
      this.showError('All sprint fields required');
      return;
    }
    this.isBusy = true;
    this.api
      .createSprint(this.selectedTeamId, {
        name: this.newSprintName.trim(),
        startDate: this.newSprintStartDate,
        endDate: this.newSprintEndDate,
        workingDays: this.newSprintWorkingDays,
        hoursPerDay: this.newSprintHoursPerDay,
        focusFactor: this.newSprintFocusFactor
      })
      .subscribe({
        next: () => {
          this.newSprintName = '';
          this.isBusy = false;
          this.showSuccess('Sprint created!');
          this.loadSprints();
        },
        error: (err) => {
          this.isBusy = false;
          this.handleApiError('create sprint', err);
        }
      });
  }

  startEditSprint(s: Sprint): void {
    this.editingSprintId = s.id;
    this.editSprintName = s.name;
    this.editSprintStartDate = s.startDate;
    this.editSprintEndDate = s.endDate;
    this.editSprintWorkingDays = s.workingDays;
    this.editSprintHoursPerDay = s.hoursPerDay;
    this.editSprintFocusFactor = s.focusFactor;
  }

  saveEditSprint(id: number): void {
    const s = this.sprints.find((x) => x.id === id);
    if (!s || !this.editSprintName.trim() || !this.editSprintStartDate || !this.editSprintEndDate) {
      this.showError('All sprint fields required');
      return;
    }
    this.api
      .updateSprint(id, {
        name: this.editSprintName.trim(),
        startDate: this.editSprintStartDate,
        endDate: this.editSprintEndDate,
        workingDays: this.editSprintWorkingDays,
        hoursPerDay: this.editSprintHoursPerDay,
        focusFactor: this.editSprintFocusFactor
      })
      .subscribe({
        next: () => {
          this.editingSprintId = null;
          this.showSuccess('Sprint updated!');
          this.loadSprints();
        },
        error: (err) => this.handleApiError('update sprint', err)
      });
  }

  cancelEditSprint(): void {
    this.editingSprintId = null;
  }

  /**
   * Re-reads the capacity after something that feeds the formula has changed.
   *
   * Selecting a sprint does not need this — the store reacts to the selection itself.
   * This is only for edits the store cannot see, such as a holiday or a reserved-hours
   * change.
   */
  refreshCapacity(): void {
    this.capacityStore.refresh();
  }

  calcGross(m: Member): number {
    const hpd = this.selectedSprint?.hoursPerDay || this.defaultHoursPerDay;
    const wd = this.selectedSprint?.workingDays || this.defaultWorkingDays;
    return wd * hpd * m.allocationPercent;
  }

  calcEffective(m: Member): number {
    return this.calcGross(m) * (this.selectedSprint?.focusFactor ?? this.defaultFocusFactor);
  }
  totalGross(): number {
    return this.members.reduce((s, m) => s + this.calcGross(m), 0);
  }
  totalEffective(): number {
    return this.members.reduce((s, m) => s + this.calcEffective(m), 0);
  }
  memberGrossSP(m: Member): number {
    return this.toStoryPoints(this.calcGross(m));
  }
  memberEffectiveSP(m: Member): number {
    return this.toStoryPoints(this.calcEffective(m));
  }
  totalGrossSP(): number {
    return this.toStoryPoints(this.totalGross());
  }
  totalEffectiveSP(): number {
    return this.toStoryPoints(this.totalEffective());
  }
  totalCapacityStoryPoints(): number {
    return this.hoursToStoryPoints(this.capacity?.totalGrossHours || 0);
  }
  availableCapacityStoryPoints(): number {
    const netHours = this.capacity?.totalNetHours || 0;
    const focus = this.capacity?.focusFactor ?? 0.85;
    return this.hoursToStoryPoints(netHours * focus);
  }

  utilizationRate(): number {
    if (!this.capacity || this.capacity.totalGrossHours === 0) return 0;
    return (this.capacity.totalEffectiveHours / this.capacity.totalGrossHours) * 100;
  }

  forecast(days: number): number {
    return this.members.reduce((s, m) => s + days * this.defaultHoursPerDay * m.allocationPercent, 0);
  }

  forecastSP(days: number): number {
    return this.toStoryPoints(this.forecast(days));
  }

  forecastEffectiveSP(days: number): number {
    return this.toStoryPoints(this.forecast(days) * this.defaultFocusFactor);
  }

  /**
   * Reserved hours for a member of the selected sprint.
   *
   * These lived in `localStorage`, where the capacity engine never saw them: the Team
   * Capacity page subtracted them in the browser while the exported CSV did not, so the
   * two disagreed. They are a stored input to the server's formula now, and this map is
   * only a cache of what the server returned.
   */
  getMemberReservedHours(memberId: number): number {
    return this.reservedHoursByMember[memberId]?.hours ?? 0;
  }

  private loadReservedHours(): void {
    this.reservedHoursByMember = {};
    if (!this.selectedSprintId) return;
    this.api.listReservedHours(this.selectedSprintId).subscribe({
      next: (rows) => {
        const byMember: Record<number, ReservedHours> = {};
        rows.forEach((row) => (byMember[row.memberId] = row));
        this.reservedHoursByMember = byMember;
      }
    });
  }

  memberReservedCapacityHours(member: { memberId: number }): number {
    return this.getMemberReservedHours(member.memberId);
  }

  // Available Capacity = Gross − Leaves − Training − Ceremony − Holidays − Reserved
  memberAvailableCapacityHours(m: {
    memberId: number;
    grossHours: number;
    leaveHours: number;
    trainingHours: number;
    ceremonyHours: number;
    holidayHours?: number;
  }): number {
    const reserved = this.getMemberReservedHours(m.memberId);
    return Math.max(
      0,
      (m.grossHours || 0) -
        (m.leaveHours || 0) -
        (m.trainingHours || 0) -
        (m.ceremonyHours || 0) -
        (m.holidayHours || 0) -
        reserved
    );
  }

  // Final Capacity = Available Capacity × Focus Factor
  memberFinalCapacityHours(m: {
    memberId: number;
    grossHours: number;
    leaveHours: number;
    trainingHours: number;
    ceremonyHours: number;
    holidayHours?: number;
  }): number {
    const focus = this.capacity?.focusFactor ?? 0.85;
    return this.memberAvailableCapacityHours(m) * focus;
  }

  // SP Available = Final Capacity / 8 (full precision, e.g. 5.73)
  memberSPAvailable(m: {
    memberId: number;
    grossHours: number;
    leaveHours: number;
    trainingHours: number;
    ceremonyHours: number;
    holidayHours?: number;
  }): number {
    return this.memberFinalCapacityHours(m) / this.hoursPerStoryPoint;
  }

  memberDaysAndSP(member: { effectiveHours: number }): string {
    const hours = member.effectiveHours || 0;
    const sp = (hours / this.hoursPerStoryPoint).toFixed(2);
    return `${sp} SP`;
  }

  assignedStoryPointsForMember(memberId: number): number {
    if (!this.selectedSprintId) return 0;
    const total = this.cachedStories
      .filter((s) => s.memberId === memberId)
      .reduce((sum, s) => sum + (s.storyPoints || 0), 0);
    return this.roundToHalf(total);
  }

  // ===== MEMBER BREAKDOWN TOTALS =====

  breakdownTotal(
    field: 'leaveHours' | 'trainingHours' | 'ceremonyHours' | 'grossHours' | 'effectiveHours'
  ): number {
    if (!this.capacity?.memberCapacities) return 0;
    return this.capacity.memberCapacities.reduce((sum, m) => sum + (m[field] || 0), 0);
  }

  breakdownTotalReserved(): number {
    if (!this.capacity?.memberCapacities) return 0;
    return this.capacity.memberCapacities.reduce((sum, m) => sum + this.memberReservedCapacityHours(m), 0);
  }

  breakdownTotalAvailableCapacity(): number {
    if (!this.capacity?.memberCapacities) return 0;
    return this.capacity.memberCapacities.reduce((sum, m) => sum + this.memberAvailableCapacityHours(m), 0);
  }

  breakdownTotalFinalCapacity(): number {
    if (!this.capacity?.memberCapacities) return 0;
    return this.capacity.memberCapacities.reduce((sum, m) => sum + this.memberFinalCapacityHours(m), 0);
  }

  breakdownTotalSPAvailable(): number {
    return this.breakdownTotalFinalCapacity() / this.hoursPerStoryPoint;
  }

  breakdownTotalDaysAndSP(): string {
    return this.breakdownTotalSPAvailable().toFixed(2) + ' SP';
  }

  breakdownTotalAssignedSP(): number {
    if (!this.capacity?.memberCapacities) return 0;
    return this.roundToHalf(
      this.capacity.memberCapacities.reduce(
        (sum, m) => sum + this.assignedStoryPointsForMember(m.memberId),
        0
      )
    );
  }

  breakdownAssignedExceedsCapacity(): boolean {
    return this.breakdownTotalAssignedSP() > this.breakdownTotalSPAvailable();
  }

  sprintCapacitySP(sprint: Sprint): number {
    const gross = this.members.reduce(
      (sum, m) => sum + sprint.workingDays * sprint.hoursPerDay * m.allocationPercent,
      0
    );
    const effective = gross * sprint.focusFactor;
    return this.toStoryPoints(effective);
  }

  totalSPPresentInSprint(sprintId: number): number {
    return this.roundToHalf(this.getSprintCommitted(sprintId));
  }

  savePreferences(): void {
    this.showSuccess('Preferences saved');
  }

  filteredTeams(): Team[] {
    const q = this.teamSearch.trim().toLowerCase();
    return q ? this.teams.filter((t) => t.name.toLowerCase().includes(q)) : this.teams;
  }

  filteredMembers(): Member[] {
    const q = this.memberSearch.trim().toLowerCase();
    if (!q) return this.members;
    return this.members.filter(
      (m) => m.name.toLowerCase().includes(q) || this.getMemberRole(m.id).toLowerCase().includes(q)
    );
  }

  filteredSprints(): Sprint[] {
    const q = this.sprintSearch.trim().toLowerCase();
    return q ? this.sprints.filter((s) => s.name.toLowerCase().includes(q)) : this.sprints;
  }

  /** The member's stored role; "Developer" only until somebody fills the profile in. */
  getMemberRole(memberId: number): string {
    return this.members.find((member) => member.id === memberId)?.role || 'Developer';
  }

  setMemberRole(memberId: number, role: string): void {
    const member = this.members.find((candidate) => candidate.id === memberId);
    if (!member) return;
    this.api.updateMember(memberId, member.name, member.allocationPercent, role, member.skills).subscribe({
      next: (updated) => this.replaceMember(updated)
    });
  }

  /** Keeps the in-memory list in step with what the server just stored. */
  private replaceMember(updated: Member): void {
    this.teamContext.replaceMember(updated);
  }

  /**
   * Sprint status, lower-cased for the badges and filters this UI already had.
   *
   * The server's vocabulary is PLANNING/ACTIVE/CLOSED; the UI has always said
   * "completed", so the two are mapped here rather than renaming either side.
   */
  getSprintStatus(sprintId: number): string {
    const status = this.sprints.find((sprint) => sprint.id === sprintId)?.status ?? 'PLANNING';
    return status === 'CLOSED' ? 'completed' : status.toLowerCase();
  }

  /** `selectedSprint` is derived from this list, so replacing the row is enough. */
  private replaceSprint(updated: Sprint): void {
    this.teamContext.replaceSprint(updated);
  }

  getSprintStatusBadge(sprintId: number): string {
    const s = this.getSprintStatus(sprintId);
    return s === 'active' ? '🔥' : s === 'completed' ? '✅' : '📝';
  }

  getSprintGoal(sprintId: number): string {
    return this.sprints.find((sprint) => sprint.id === sprintId)?.goal ?? '';
  }

  saveSprintGoal(): void {
    if (this.selectedSprintId) {
      this.onSprintsSaveGoal({ sprintId: this.selectedSprintId, goal: this.currentSprintGoal });
    }
  }

  // Sprint velocity (story points).
  //
  // Derived by the server from the sprint's own stories. Nothing is typed in separately,
  // which is what stops the velocity chart disagreeing with the backlog it summarises.
  getSprintCommitted(sprintId: number): number {
    return this.storySummaries[sprintId]?.committedPoints ?? 0;
  }

  getSprintDelivered(sprintId: number): number {
    return this.storySummaries[sprintId]?.deliveredPoints ?? 0;
  }

  getSprintVelocity(sprintId: number): number {
    const c = this.getSprintCommitted(sprintId);
    const d = this.getSprintDelivered(sprintId);
    return c > 0 ? Math.round((d / c) * 100) : 0;
  }

  getVelocityClass(sprintId: number): string {
    const v = this.getSprintVelocity(sprintId);
    if (v >= 90) return 'velocity-high';
    if (v >= 70) return 'velocity-mid';
    return 'velocity-low';
  }

  velocityRate(): number {
    if (this.currentCommittedPoints === 0) return 0;
    return Math.round((this.currentDeliveredPoints / this.currentCommittedPoints) * 100);
  }

  avgVelocity(): number {
    const sprints = this.sprints.filter((s) => this.getSprintCommitted(s.id) > 0);
    if (sprints.length === 0) return 0;
    return sprints.reduce((sum, s) => sum + this.getSprintDelivered(s.id), 0) / sprints.length;
  }

  avgCommitmentHit(): number {
    const sprints = this.sprints.filter((s) => this.getSprintCommitted(s.id) > 0);
    if (sprints.length === 0) return 0;
    return sprints.reduce((sum, s) => sum + this.getSprintVelocity(s.id), 0) / sprints.length;
  }

  // Auto-calc working days from start/end excluding weekends
  autoCalcWorkingDays(): void {
    if (!this.newSprintStartDate || !this.newSprintEndDate) return;
    this.newSprintWorkingDays = countWorkingDays(this.newSprintStartDate, this.newSprintEndDate);
  }

  // Quick add Standard Scrum Ceremonies
  // Capacity health indicators
  dashboardHealth(): string {
    if (!this.capacity) return 'unknown';
    const u = this.utilizationRate();
    if (u >= 70) return 'healthy';
    if (u >= 50) return 'warning';
    return 'critical';
  }

  // Custom confirmation modal
  showConfirm(title: string, message: string, confirmLabel: string, onConfirm: () => void): void {
    this.confirmDialog = { show: true, title, message, confirmLabel, onConfirm };
  }

  acceptConfirm(): void {
    this.confirmDialog.onConfirm();
    this.confirmDialog.show = false;
  }

  /**
   * Closes a dialog only when the backdrop itself was clicked.
   *
   * The alternative was a `stopPropagation` handler on the dialog, which made a plain
   * container look like an interactive element to both linters and assistive technology.
   * Comparing target to currentTarget keeps the behaviour and drops the handler.
   */
  onBackdropClick(event: MouseEvent, dialog: 'confirm' | 'shortcuts'): void {
    if (event.target !== event.currentTarget) {
      return;
    }
    if (dialog === 'confirm') {
      this.cancelConfirm();
    } else {
      this.showShortcuts = false;
    }
  }

  cancelConfirm(): void {
    this.confirmDialog.show = false;
  }

  // ===== PUBLIC HOLIDAYS =====
  // Owned by HolidaysComponent, which reads and writes them through the API.
  // The shell only reacts to changes so dependent capacity views stay accurate.

  // ===== ACTIVITY CATEGORIES =====

  addCategorizedActivity(): void {
    if (!this.selectedSprintId || !this.activityMemberId) {
      this.showError('Select member');
      return;
    }
    if (!this.activityDate) {
      this.showError('Select activity date');
      return;
    }
    if (!this.isDateInsideSelectedSprint(this.activityDate)) {
      this.showError('Activity date must be inside selected sprint');
      return;
    }
    if (isWeekend(parseDateInput(this.activityDate))) {
      this.showError('Activity date cannot be on weekend');
      return;
    }
    const isTraining = this.activityCategory === 'training';
    const fn = isTraining ? this.api.addTraining.bind(this.api) : this.api.addLeave.bind(this.api);
    fn(this.selectedSprintId, this.activityMemberId, this.activityHours, this.activityDate).subscribe({
      next: () => {
        this.activityDate = '';
        void this.loadTodayLeavesOverview();
        this.showSuccess(`${this.activityCategory} added!`);
      },
      error: (err) => this.handleApiError('add activity', err)
    });
  }

  sprintBusinessDays(): Date[] {
    return this.dailySprintDays.filter((d) => !isWeekend(d));
  }

  private leaveHoursOnDate(memberId: number, date: string): number {
    return this.roundToHalf(
      this.vacationEntries
        .filter((v) => v.memberId === memberId && v.date === date && v.type === 'LEAVE')
        .reduce((sum, v) => sum + Number(v.hours || 0), 0)
    );
  }

  private trainingHoursOnDate(memberId: number, date: string): number {
    return this.roundToHalf(
      this.vacationEntries
        .filter((v) => v.memberId === memberId && v.date === date && v.type === 'TRAINING')
        .reduce((sum, v) => sum + Number(v.hours || 0), 0)
    );
  }

  dayActivityLabel(memberId: number, date: string): string {
    const leave = this.leaveHoursOnDate(memberId, date);
    const training = this.trainingHoursOnDate(memberId, date);
    if (!leave && !training) return '—';
    if (leave && training) return `L${leave}h / T${training}h`;
    return leave ? `L${leave}h` : `T${training}h`;
  }

  memberLeaveHoursTotal(memberId: number): number {
    return this.roundToHalf(
      this.vacationEntries
        .filter((v) => v.memberId === memberId && v.type === 'LEAVE')
        .reduce((sum, v) => sum + Number(v.hours || 0), 0)
    );
  }

  memberTrainingHoursTotal(memberId: number): number {
    return this.roundToHalf(
      this.vacationEntries
        .filter((v) => v.memberId === memberId && v.type === 'TRAINING')
        .reduce((sum, v) => sum + Number(v.hours || 0), 0)
    );
  }

  private isDateInsideSelectedSprint(date: string): boolean {
    if (!this.selectedSprint) return false;
    const d = parseDateInput(date);
    const start = parseDateInput(this.selectedSprint.startDate);
    const end = parseDateInput(this.selectedSprint.endDate);
    return d >= start && d <= end;
  }

  // ===== SPRINT CLONING =====

  // ===== PROGRAM VIEW =====

  programActiveSprintCount(): number {
    return this.programData.teams.reduce((sum, t) => sum + (t.sprintCount > 0 ? 1 : 0), 0);
  }

  // ===== MEMBER SKILLS =====

  /** Skills are stored on the member, so they follow the person rather than the browser. */
  getMemberSkills(memberId: number): string[] {
    return this.getMemberSkillsRaw(memberId)
      .split(',')
      .map((skill) => skill.trim())
      .filter((skill) => skill.length > 0);
  }

  getMemberSkillsRaw(memberId: number): string {
    return this.members.find((member) => member.id === memberId)?.skills ?? '';
  }

  setMemberSkills(memberId: number, raw: string): void {
    const member = this.members.find((candidate) => candidate.id === memberId);
    if (!member) return;
    this.api.updateMember(memberId, member.name, member.allocationPercent, member.role, raw).subscribe({
      next: (updated) => this.replaceMember(updated)
    });
  }

  // ===== BULK MEMBER IMPORT =====

  importMembersBulk(): void {
    if (!this.selectedTeamId || !this.bulkImportText.trim()) {
      this.showError('Paste members first');
      return;
    }
    const lines = this.bulkImportText
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l.length);
    const validLines = lines.filter((l) => l.split(',')[0]?.trim());
    if (!validLines.length) {
      this.showError('No valid member lines found');
      return;
    }
    let pending = validLines.length;
    let success = 0;
    const finish = () => {
      this.bulkImportText = '';
      this.showBulkImport = false;
      if (success > 0) {
        this.showSuccess(`Imported ${success} of ${validLines.length} members`);
        this.loadMembers();
      } else {
        this.showError('Bulk import failed');
      }
    };
    validLines.forEach((line) => {
      const parts = line.split(',').map((p) => p.trim());
      const name = parts[0];
      const role = parts[1] || 'Developer';
      const allocation = parts[2] ? Math.max(0, Math.min(100, Number(parts[2]) || 100)) / 100 : 1;
      const skills = parts.slice(3).join(', ');
      this.api.createMember(this.selectedTeamId!, name, allocation, role, skills).subscribe({
        next: () => {
          success++;
          if (--pending === 0) finish();
        },
        error: () => {
          if (--pending === 0) finish();
        }
      });
    });
  }

  // ===== RISKS =====
  // Backed by the API (previously localStorage, which lost data on browser clear).

  loadRisksCache(): void {
    if (!this.selectedSprintId) {
      this.cachedRisks = [];
      return;
    }
    this.api.listRisks(this.selectedSprintId).subscribe({
      next: (risks) => (this.cachedRisks = risks),
      error: (err) => {
        this.cachedRisks = [];
        this.handleApiError('load risks', err);
      }
    });
  }

  risks(): Risk[] {
    return this.cachedRisks;
  }

  addRisk(): void {
    if (!this.selectedSprintId || !this.newRiskDesc.trim()) {
      this.showError('Risk description required');
      return;
    }
    const sprintId = this.selectedSprintId;
    this.api
      .addRisk(sprintId, {
        description: this.newRiskDesc.trim(),
        impact: this.toRiskLevel(this.newRiskImpact),
        probability: this.toRiskLevel(this.newRiskProb),
        mitigation: ''
      })
      .subscribe({
        next: (risk) => {
          this.cachedRisks = [...this.cachedRisks, risk];
          this.newRiskDesc = '';
          this.showSuccess('Risk added');
        },
        error: (err) => this.handleApiError('add risk', err)
      });
  }

  deleteRisk(id: number): void {
    if (!this.selectedSprintId) return;
    this.api.deleteRisk(id).subscribe({
      next: () => {
        this.cachedRisks = this.cachedRisks.filter((r) => r.id !== id);
        this.showSuccess('Risk deleted');
      },
      error: (err) => this.handleApiError('delete risk', err)
    });
  }

  /** Maps the UI's lowercase select values onto the API enum. */
  private toRiskLevel(value: string): RiskLevel {
    const normalised = (value || 'low').toUpperCase();
    return (['LOW', 'MEDIUM', 'HIGH'].includes(normalised) ? normalised : 'LOW') as RiskLevel;
  }

  riskScore(r: {
    score?: number;
    level?: string;
    impact: string;
    prob?: string;
    probability?: string;
  }): number {
    if (typeof r.score === 'number') return r.score;
    const map: Record<string, number> = { low: 1, medium: 2, high: 3, LOW: 1, MEDIUM: 2, HIGH: 3 };
    return (map[r.impact] || 1) * (map[r.probability ?? r.prob ?? 'low'] || 1);
  }

  riskLevel(r: { level?: string; impact: string; prob?: string; probability?: string }): string {
    if (r.level) return r.level.toLowerCase();
    const score = this.riskScore(r);
    if (score >= 6) return 'high';
    if (score >= 3) return 'medium';
    return 'low';
  }

  // ===== RETRO ACTIONS =====
  // Backed by the API so agreed actions survive across devices and sprints.

  loadRetrosCache(): void {
    if (!this.selectedSprintId) {
      this.cachedRetros = [];
      return;
    }
    this.api.listRetroActions(this.selectedSprintId).subscribe({
      next: (actions) => (this.cachedRetros = actions),
      error: (err) => {
        this.cachedRetros = [];
        this.handleApiError('load retro actions', err);
      }
    });
  }

  retroActions(): RetroAction[] {
    return this.cachedRetros;
  }

  addRetroAction(): void {
    if (!this.selectedSprintId || !this.newRetroAction.trim()) {
      this.showError('Action required');
      return;
    }
    this.api
      .addRetroAction(this.selectedSprintId, {
        item: this.newRetroAction.trim(),
        category: this.newRetroCategory,
        owner: this.newRetroOwner.trim() || 'Unassigned',
        done: false
      })
      .subscribe({
        next: (action) => {
          this.cachedRetros = [...this.cachedRetros, action];
          this.newRetroAction = '';
          this.newRetroOwner = '';
          this.showSuccess('Action item added');
        },
        error: (err) => this.handleApiError('add action item', err)
      });
  }

  /** Persists the done/not-done toggle instead of only mutating local state. */
  toggleRetroAction(action: RetroAction): void {
    this.api
      .updateRetroAction(action.id, {
        item: action.item,
        category: action.category,
        owner: action.owner,
        done: !action.done
      })
      .subscribe({
        next: (updated) => {
          this.cachedRetros = this.cachedRetros.map((a) => (a.id === updated.id ? updated : a));
        },
        error: (err) => this.handleApiError('update action item', err)
      });
  }

  deleteRetroAction(id: number): void {
    if (!this.selectedSprintId) return;
    this.api.deleteRetroAction(id).subscribe({
      next: () => {
        this.cachedRetros = this.cachedRetros.filter((a) => a.id !== id);
        this.showSuccess('Action removed');
      },
      error: (err) => this.handleApiError('remove action item', err)
    });
  }

  // ===== SPRINT STORIES =====

  stories(): Story[] {
    return this.cachedStories;
  }

  memberNameById(id: number | null): string {
    if (id === null) return '— Unassigned —';
    return this.members.find((m) => m.id === id)?.name || 'Unknown';
  }

  // The shell's own story editor was superseded by <app-stories>, which talks to the API
  // directly. The duplicate implementation has been removed rather than migrated: it was
  // unreachable from the template and was the last writer of `stories_*` in localStorage.

  // ===== SPRINT CALENDAR =====

  calGoToday(): void {
    const now = new Date();
    this.calYear = now.getFullYear();
    this.calMonth = now.getMonth();
  }

  // ===== VELOCITY TREND =====

  // ===== CHILD COMPONENT EVENT HANDLERS =====

  onSprintsSaveGoal(event: { sprintId: number; goal: string }): void {
    const sprint = this.sprints.find((candidate) => candidate.id === event.sprintId);
    if (!sprint) return;
    this.api
      .updateSprint(event.sprintId, {
        name: sprint.name,
        startDate: sprint.startDate,
        endDate: sprint.endDate,
        workingDays: sprint.workingDays,
        hoursPerDay: sprint.hoursPerDay,
        focusFactor: sprint.focusFactor,
        goal: event.goal,
        version: sprint.version
      })
      .subscribe({
        next: (updated) => {
          this.replaceSprint(updated);
          this.showSuccess('Sprint goal saved');
        }
      });
  }

  // ===== DATA LOADERS =====

  /**
   * Loads the teams into both the shell and {@link TeamContextService}.
   *
   * The facade is the target state: a routed page reads the current team from it rather
   * than receiving it through an `@Input` chain from a 2,800-line shell. The shell's own
   * fields stay for now because its template still binds them directly, so the two are
   * kept in step here rather than migrating every page in one change.
   */
  private loadTeams(): void {
    this.teamContext.loadTeams().subscribe({
      next: (t) => {
        this.teams = t;
        // Only now can a remembered id be checked against a real list.
        this.teamContext.restoreSelection();
        void this.loadTodayLeavesOverview();
      },
      error: (err) => this.handleApiError('load teams', err)
    });
  }

  private loadTodayLeavesOverview(): void {
    const today = this.todayDateKey || todayKey();
    this.todayLeaveLoading = true;
    this.api.listLeavesByDate(today).subscribe({
      next: (rows) => {
        this.todayLeaveRows = rows;
        this.todayLeaveLoading = false;
      },
      error: () => {
        this.todayLeaveRows = [];
        this.todayLeaveLoading = false;
      }
    });
  }

  private loadMembers(): void {
    if (!this.selectedTeamId) {
      this.members = [];
      return;
    }
    this.api.listMembers(this.selectedTeamId).subscribe({
      next: (m) => (this.members = m),
      error: (err) => this.handleApiError('load members', err)
    });
  }

  loadSprints(): void {
    if (!this.selectedTeamId) {
      this.sprints = [];
      return;
    }
    this.api.listSprints(this.selectedTeamId).subscribe({
      next: (s) => {
        this.sprints = s;
        this.syncDailySprintDays();
      },
      error: (err) => this.handleApiError('load sprints', err)
    });
  }

  /** Story points are quoted in halves, so every derived figure is rounded the same way. */
  roundToHalf(value: number): number {
    return Math.round((value || 0) * 2) / 2;
  }

  /** Rebuilds the day columns of the daily grid from the selected sprint's window. */
  syncDailySprintDays(): void {
    const sprint = this.selectedSprint;
    if (!sprint) {
      this.dailySprintDays = [];
      return;
    }
    const days: Date[] = [];
    const cursor = parseDateInput(sprint.startDate);
    const end = parseDateInput(sprint.endDate);
    while (cursor <= end) {
      days.push(new Date(cursor));
      cursor.setDate(cursor.getDate() + 1);
    }
    this.dailySprintDays = days;
  }

  private hoursToStoryPoints(hours: number): number {
    return this.roundToHalf((hours || 0) / this.hoursPerStoryPoint);
  }

  toStoryPoints(hours: number): number {
    return this.hoursToStoryPoints(hours);
  }

  private handleApiError(action: string, error: unknown): void {
    const apiError = error as ApiError;

    // The errorInterceptor normalises every failure, so we can rely on the
    // backend's ProblemDetail message and field errors instead of guessing.
    if (apiError?.fieldErrors && Object.keys(apiError.fieldErrors).length > 0) {
      const details = Object.entries(apiError.fieldErrors)
        .map(([field, message]) => `${field}: ${message}`)
        .join(', ');
      this.showError(`Could not ${action} — ${details}`);
      return;
    }

    if (apiError?.message) {
      this.showError(`Could not ${action} — ${apiError.message}`);
      return;
    }

    this.showError(`Unable to ${action}`);
  }

  /**
   * Removes the keys an older build of this app left in the browser.
   *
   * Everything these held is server-side now and is deleted by the backend along with the
   * member; the sweep only stops stale values reappearing for people who used the app
   * before the migration.
   */
  private clearMemberLocalState(memberId: number): void {
    localStorage.removeItem(`role_${memberId}`);
    localStorage.removeItem(`skills_${memberId}`);
    this.removeKeysByPattern(new RegExp(`^daily_\\d+_${memberId}_`));
    this.removeKeysByPattern(new RegExp(`^actCat_\\d+_${memberId}_`));
    this.removeKeysByPattern(new RegExp(`^reserved_\\d+_${memberId}$`));
  }

  private clearSprintLocalState(sprintId: number): void {
    localStorage.removeItem(`status_${sprintId}`);
    localStorage.removeItem(`goal_${sprintId}`);
    localStorage.removeItem(`committed_${sprintId}`);
    localStorage.removeItem(`delivered_${sprintId}`);
    localStorage.removeItem(`vacation_${sprintId}`);
    // Risks and retro actions are server-side now and are removed by the backend
    // when the sprint is deleted. Legacy keys are cleaned up for older installs.
    localStorage.removeItem(`risks_${sprintId}`);
    localStorage.removeItem(`retro_${sprintId}`);
    localStorage.removeItem(`stories_${sprintId}`);
    this.removeKeysByPrefix(`daily_${sprintId}_`);
    this.removeKeysByPrefix(`actCat_${sprintId}_`);
    this.removeKeysByPrefix(`reserved_${sprintId}_`);
  }

  private removeKeysByPrefix(prefix: string): void {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith(prefix)) keysToRemove.push(key);
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  }

  private removeKeysByPattern(pattern: RegExp): void {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && pattern.test(key)) keysToRemove.push(key);
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  }

  private loadCeremonies(): void {
    if (!this.selectedSprintId) {
      this.ceremonies = [];
      return;
    }
    this.api.listCeremonies(this.selectedSprintId).subscribe({
      next: (c) => {
        this.ceremonies = c;
      },
      error: () => {
        this.ceremonies = [];
      }
    });
  }
}
