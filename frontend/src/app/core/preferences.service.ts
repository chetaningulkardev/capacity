import { Injectable, signal } from '@angular/core';

/**
 * Browser-local preferences, and only the ones that genuinely belong to a browser.
 *
 * The shell used to read and write these `localStorage` keys inline, mixed in with team
 * and sprint state that had no business being there. Everything operational is server-side
 * now, so what remains is theme, the onboarding flag and the planning defaults cached from
 * the selected team.
 *
 * The defaults are a cache, not a source of truth: `TeamSettingsService` on the server owns
 * them, and they are overwritten as soon as a team is selected. They are kept here so the
 * "create sprint" form is pre-filled sensibly on the very first render, before any team has
 * been chosen.
 */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private static readonly DARK_MODE_KEY = 'darkMode';
  private static readonly ONBOARDED_KEY = 'onboarded';
  private static readonly FOCUS_FACTOR_KEY = 'defaultFocusFactor';
  private static readonly HOURS_PER_DAY_KEY = 'defaultHoursPerDay';
  private static readonly WORKING_DAYS_KEY = 'defaultWorkingDays';

  private readonly dark = signal(this.readFlag(PreferencesService.DARK_MODE_KEY));

  readonly darkMode = this.dark.asReadonly();

  isDarkMode(): boolean {
    return this.dark();
  }

  setDarkMode(enabled: boolean): void {
    this.dark.set(enabled);
    localStorage.setItem(PreferencesService.DARK_MODE_KEY, enabled ? '1' : '0');
  }

  hasCompletedOnboarding(): boolean {
    return localStorage.getItem(PreferencesService.ONBOARDED_KEY) !== null;
  }

  completeOnboarding(): void {
    localStorage.setItem(PreferencesService.ONBOARDED_KEY, '1');
  }

  /** Falls back to the documented defaults rather than to zero, which would be unusable. */
  planningDefaults(): { focusFactor: number; hoursPerDay: number; workingDays: number } {
    return {
      focusFactor: this.readNumber(PreferencesService.FOCUS_FACTOR_KEY, 0.85),
      hoursPerDay: this.readNumber(PreferencesService.HOURS_PER_DAY_KEY, 8),
      workingDays: this.readNumber(PreferencesService.WORKING_DAYS_KEY, 10)
    };
  }

  savePlanningDefaults(defaults: { focusFactor: number; hoursPerDay: number; workingDays: number }): void {
    localStorage.setItem(PreferencesService.FOCUS_FACTOR_KEY, String(defaults.focusFactor));
    localStorage.setItem(PreferencesService.HOURS_PER_DAY_KEY, String(defaults.hoursPerDay));
    localStorage.setItem(PreferencesService.WORKING_DAYS_KEY, String(defaults.workingDays));
  }

  private readFlag(key: string): boolean {
    return localStorage.getItem(key) === '1';
  }

  private readNumber(key: string, fallback: number): number {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : fallback;
  }
}
