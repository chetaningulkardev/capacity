import { TestBed } from '@angular/core/testing';
import { TeamsComponent } from './teams.component';
import { Team } from '../models';

/**
 * The layout defect is the one worth a test: a filter control that sat below the table it
 * filtered, and only appeared once the list was long enough to need it.
 */
describe('TeamsComponent', () => {
  const teams: Team[] = [
    { id: 1, name: 'Customer Experience' },
    { id: 2, name: 'Guardians' }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [TeamsComponent] }).compileComponents();
  });

  function render(inputs: Partial<TeamsComponent> = {}) {
    const fixture = TestBed.createComponent(TeamsComponent);
    Object.assign(fixture.componentInstance, inputs);
    fixture.detectChanges();
    return fixture;
  }

  it('puts the search above the table it filters', () => {
    const fixture = render({ teams });

    const search = fixture.nativeElement.querySelector('#team-search');
    const table = fixture.nativeElement.querySelector('table');

    // compareDocumentPosition: 4 means the table follows the search box.
    expect(search.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the search with only two teams, not just past a threshold', () => {
    const fixture = render({ teams });

    expect(fixture.nativeElement.querySelector('#team-search')).toBeTruthy();
  });

  it('reports the member count on the row it is actually true for', () => {
    const fixture = render({ teams, selectedTeamId: 1, membersCount: 6 });

    // It used to be a column showing an em dash for every unselected team.
    const badges = fixture.nativeElement.querySelectorAll('.badge');
    expect(badges.length).toBe(1);
    expect(badges[0].textContent).toContain('6 member(s)');
  });

  it('filters teams by name', () => {
    const fixture = render({ teams });
    const component = fixture.componentInstance;

    component.teamSearch = 'guard';
    expect(component.filteredTeams().map((team) => team.id)).toEqual([2]);
  });

  it('explains an empty search result and offers a way back', () => {
    const fixture = render({ teams });

    fixture.componentInstance.teamSearch = 'nothing';
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No team matches');
    expect(fixture.nativeElement.textContent).toContain('Clear search');
  });

  it('refuses to create a team with no name and says so', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    let emitted = false;
    component.createTeam.subscribe(() => (emitted = true));

    component.onCreateTeam();
    fixture.detectChanges();

    expect(emitted).toBeFalse();
    expect(fixture.nativeElement.textContent).toContain('Give the team a name');
  });

  it('trims the name before creating', () => {
    const fixture = render();
    const component = fixture.componentInstance;
    let name = '';
    component.createTeam.subscribe((value) => (name = value));

    component.newTeamName = '  Platform Team  ';
    component.onCreateTeam();

    expect(name).toBe('Platform Team');
  });
});
