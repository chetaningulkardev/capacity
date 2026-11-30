import { TestBed } from '@angular/core/testing';
import { CapacitySheetComponent } from './capacity-sheet.component';
import { Member, Sprint, SprintCapacity } from '../models';

const MEMBERS: Member[] = [
  { id: 1, teamId: 1, name: 'Asha', allocationPercent: 1 } as Member,
  { id: 2, teamId: 1, name: 'Ben', allocationPercent: 0.5 } as Member
];

const SPRINT = { id: 9, teamId: 1, name: 'S1', workingDays: 10, hoursPerDay: 8, focusFactor: 0.8 } as Sprint;

/** Gross 80h for Asha, but 20h of it lost to leave and holidays. */
const CAPACITY: SprintCapacity = {
  sprintId: 9,
  sprintName: 'S1',
  focusFactor: 0.8,
  totalGrossHours: 120,
  totalNetHours: 100,
  totalEffectiveHours: 80,
  memberCapacities: [
    {
      memberId: 1,
      memberName: 'Asha',
      grossHours: 80,
      leaveHours: 16,
      trainingHours: 0,
      ceremonyHours: 4,
      holidayHours: 0,
      reservedHours: 0,
      netHours: 60,
      effectiveHours: 48
    },
    {
      memberId: 2,
      memberName: 'Ben',
      grossHours: 40,
      leaveHours: 0,
      trainingHours: 0,
      ceremonyHours: 0,
      holidayHours: 0,
      reservedHours: 0,
      netHours: 40,
      effectiveHours: 32
    }
  ]
};

/**
 * This page used to compute capacity itself, which ignored leave, public holidays,
 * ceremonies, reserved hours and daily overrides. On the seeded demo data it claimed 313.6
 * effective hours where the server computed 247.2 — and exported that as a CSV that reads
 * as authoritative. These specs pin the figures to the server's.
 */
describe('CapacitySheetComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [CapacitySheetComponent] }).compileComponents();
  });

  function render(inputs: Partial<Record<string, unknown>>) {
    const fixture = TestBed.createComponent(CapacitySheetComponent);
    Object.entries(inputs).forEach(([key, value]) => fixture.componentRef.setInput(key, value));
    fixture.detectChanges();
    return fixture;
  }

  it('reports the server figures, not a recomputed estimate', () => {
    const fixture = render({ members: MEMBERS, capacity: CAPACITY, selectedSprint: SPRINT });
    const component = fixture.componentInstance;
    component.selectedTeamId = 1;
    fixture.detectChanges();

    // The old formula gave 120 x 0.8 = 96 here. The server says 80, because 20 hours went
    // to leave and ceremonies before the focus factor was applied.
    expect(component.totalEffective()).toBe(80);
    expect(component.totalGross()).toBe(120);
  });

  it('takes each member\u2019s allocation from the member, not the capacity payload', () => {
    const fixture = render({ members: MEMBERS, capacity: CAPACITY, selectedSprint: SPRINT });

    const rows = fixture.componentInstance.rows();
    expect(rows[0].allocationPercent).toBe(1);
    expect(rows[1].allocationPercent).toBe(0.5);
  });

  it('shows no percentage for a member who has left the team mid-sprint', () => {
    // The capacity still lists them; the member row is gone.
    const fixture = render({ members: [MEMBERS[0]], capacity: CAPACITY, selectedSprint: SPRINT });

    expect(fixture.componentInstance.rows()[1].allocationPercent).toBe(0);
  });

  it('falls back to a plainly-labelled estimate when no sprint is selected', () => {
    const fixture = render({ members: MEMBERS, capacity: null, selectedSprint: null });
    const component = fixture.componentInstance;
    component.selectedTeamId = 1;
    component.defaultWorkingDays = 10;
    component.defaultHoursPerDay = 8;
    component.defaultFocusFactor = 0.85;
    fixture.detectChanges();

    // 10 x 8 x 1.5 allocation = 120 gross. This is what a member *could* work, and the
    // page says so rather than calling it capacity.
    expect(component.totalGross()).toBe(120);
    expect(fixture.nativeElement.textContent).toContain('planning estimates');
  });

  it('will not export an estimate as if it were capacity', () => {
    const fixture = render({ members: MEMBERS, capacity: null, selectedSprint: null });
    fixture.componentInstance.selectedTeamId = 1;
    fixture.detectChanges();

    // Exporting the old client-side numbers is exactly how a wrong figure escaped into a
    // file that gets mailed around.
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.disabled).toBeTrue();
  });
});
