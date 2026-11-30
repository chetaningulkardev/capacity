import { TestBed } from '@angular/core/testing';
import { MembersComponent } from './members.component';
import { Member, Team } from '../models';

/**
 * The two behaviours worth holding: bulk import tells you what it cannot use, and the
 * table reads the member it is standing on rather than searching the list for it.
 */
describe('MembersComponent', () => {
  const team: Team = { id: 1, name: 'Customer Experience' };

  function member(overrides: Partial<Member> = {}): Member {
    return {
      id: 1,
      teamId: 1,
      name: 'Asha',
      allocationPercent: 1,
      role: 'Developer',
      skills: 'React, Node',
      ...overrides
    };
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [MembersComponent] }).compileComponents();
  });

  function render(inputs: Partial<MembersComponent> = {}) {
    const fixture = TestBed.createComponent(MembersComponent);
    Object.assign(fixture.componentInstance, { selectedTeam: team }, inputs);
    fixture.detectChanges();
    return fixture;
  }

  it('splits a member’s own skills rather than looking them up by id', () => {
    const fixture = render({ members: [member()] });

    expect(fixture.componentInstance.skillsOf(member())).toEqual(['React', 'Node']);
  });

  it('handles a member with no skills recorded', () => {
    const fixture = render({ members: [member({ skills: null })] });

    expect(fixture.componentInstance.skillsOf(member({ skills: null }))).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('None recorded');
  });

  it('reports the lines bulk import cannot use instead of dropping them silently', () => {
    const fixture = render();
    const component = fixture.componentInstance;

    component.bulkImportText = 'Asha, Developer, 100, React\n, QA, 80, Cypress\nBen, QA, 80';
    const preview = component.bulkPreview();

    // A line with no name used to vanish, so one typo quietly cost a member.
    expect(preview.valid.length).toBe(2);
    expect(preview.rejected).toEqual([', QA, 80, Cypress']);
  });

  it('parses everything after the third comma as skills', () => {
    const fixture = render();
    fixture.componentInstance.bulkImportText = 'Asha, Developer, 100, React, Node, AWS';

    expect(fixture.componentInstance.bulkPreview().valid[0]).toEqual({
      name: 'Asha',
      role: 'Developer',
      allocationPct: 100,
      skills: 'React, Node, AWS'
    });
  });

  it('clamps an out-of-range allocation rather than sending it', () => {
    const fixture = render();
    fixture.componentInstance.bulkImportText = 'Asha, Developer, 900';

    expect(fixture.componentInstance.bulkPreview().valid[0].allocationPct).toBe(100);
  });

  it('emits nothing when every pasted line is unusable', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    let emitted = false;
    component.bulkImport.subscribe(() => (emitted = true));

    component.bulkImportText = ', , ,\n, QA';
    component.onBulkImport();

    expect(emitted).toBeFalse();
  });

  it('gives the allocation bar a value instead of leaving it as decoration', () => {
    const fixture = render({ members: [member({ allocationPercent: 0.8 })] });

    const bar: HTMLElement = fixture.nativeElement.querySelector('[role="progressbar"]');
    expect(bar.getAttribute('aria-valuenow')).toBe('80');
    expect(bar.getAttribute('aria-label')).toBe('Asha allocation');
  });

  it('searches on name and on role', () => {
    const fixture = render({
      members: [member(), member({ id: 2, name: 'Ben', role: 'QA' })]
    });
    const component = fixture.componentInstance;

    component.memberSearch = 'qa';
    expect(component.filteredMembers().map((m) => m.id)).toEqual([2]);
  });

  it('offers a way back when the search matches nothing', () => {
    const fixture = render({ members: [member()] });

    fixture.componentInstance.memberSearch = 'nobody';
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Clear search');
  });
});
