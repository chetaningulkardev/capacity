import { TestBed } from '@angular/core/testing';
import { SkeletonComponent } from './skeleton.component';

/**
 * A skeleton is decoration with one job: hold the space so the layout does not jump. The
 * risk is that it becomes noise for a screen reader — eight grey rectangles described one
 * by one — so what matters is that it is hidden and speaks once.
 */
describe('SkeletonComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [SkeletonComponent] }).compileComponents();
  });

  function render(inputs: Partial<SkeletonComponent> = {}) {
    const fixture = TestBed.createComponent(SkeletonComponent);
    Object.assign(fixture.componentInstance, inputs);
    fixture.detectChanges();
    return fixture;
  }

  it('hides the placeholder bars from assistive technology', () => {
    const fixture = render({ rows: 4 });

    expect(fixture.nativeElement.querySelector('.skeleton').getAttribute('aria-hidden')).toBe('true');
  });

  it('announces the wait exactly once', () => {
    const fixture = render({ rows: 6, message: 'Loading the audit trail.' });

    const statuses = fixture.nativeElement.querySelectorAll('[role="status"]');
    expect(statuses.length).toBe(1);
    expect(statuses[0].textContent.trim()).toBe('Loading the audit trail.');
  });

  it('renders the number of rows asked for', () => {
    const fixture = render({ rows: 5 });

    expect(fixture.nativeElement.querySelectorAll('.skeleton-row').length).toBe(5);
  });

  it('never renders an empty skeleton, which would defeat the point', () => {
    const fixture = render({ rows: 0 });

    expect(fixture.nativeElement.querySelectorAll('.skeleton-row').length).toBe(1);
  });

  it('staggers widths in text mode so it does not read as a table', () => {
    const component = render({ variant: 'text' }).componentInstance;

    expect(component.textWidth(0)).toBe(100);
    expect(component.textWidth(1)).toBe(92);
    expect(component.textWidth(2)).toBe(78);
  });
});
