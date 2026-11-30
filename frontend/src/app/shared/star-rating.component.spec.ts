import { TestBed } from '@angular/core/testing';
import { StarRatingComponent } from './star-rating.component';

/**
 * This control exists because the widget it replaced could not be reached by keyboard and
 * announced nothing. Both of those are what these tests hold in place.
 */
describe('StarRatingComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [StarRatingComponent] }).compileComponents();
  });

  function render(inputs: Partial<StarRatingComponent> = {}) {
    const fixture = TestBed.createComponent(StarRatingComponent);
    Object.assign(fixture.componentInstance, inputs);
    fixture.detectChanges();
    return fixture;
  }

  it('is built from real radio inputs, so the browser supplies keyboard support', () => {
    const fixture = render({ value: 3, name: 'complexity' });

    const radios: HTMLInputElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('input[type="radio"]')
    );

    // The widget this replaced was five spans with click handlers: unreachable by Tab,
    // unmovable by arrow key, and invisible to assistive technology.
    expect(radios.length).toBe(5);
    expect(radios[2].checked).toBeTrue();
  });

  it('gives each star a name that says what choosing it means', () => {
    const fixture = render({ value: 2, name: 'complexity' });

    const labels: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('label.star'));

    expect(labels[0].textContent).toContain('1 out of 5');
    expect(labels[4].textContent).toContain('5 out of 5');
  });

  it('emits the chosen value', () => {
    const fixture = render({ value: 1, name: 'complexity' });
    const component = fixture.componentInstance;
    let emitted = 0;
    component.valueChange.subscribe((value) => (emitted = value));

    component.select(4);

    expect(emitted).toBe(4);
    expect(component.value).toBe(4);
  });

  it('announces read-only ratings once as a number, not five times as a glyph', () => {
    const fixture = render({ value: 4, readOnly: true, label: 'Complexity of Login page' });

    expect(fixture.nativeElement.querySelectorAll('input').length).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('Complexity of Login page: 4 out of 5');
  });

  it('scopes the radio group by name, so two ratings on a page stay independent', () => {
    const first = render({ name: 'story-1', value: 2 });
    const second = render({ name: 'story-2', value: 5 });

    const nameOf = (fixture: typeof first) =>
      (fixture.nativeElement.querySelector('input') as HTMLInputElement).name;

    // Radios group by name; sharing one would make choosing in one row clear the other.
    expect(nameOf(first)).not.toBe(nameOf(second));
  });
});
