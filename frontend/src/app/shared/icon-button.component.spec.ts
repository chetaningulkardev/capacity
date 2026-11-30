import { TestBed } from '@angular/core/testing';
import { IconButtonComponent } from './icon-button.component';

/**
 * Icon-only controls are the pattern most often done badly. These hold the three things
 * that make it acceptable: a real button, an accessible name that identifies the subject,
 * and a tooltip that appears for the keyboard as well as the mouse.
 */
describe('IconButtonComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [IconButtonComponent] }).compileComponents();
  });

  function render(inputs: Partial<IconButtonComponent> = {}) {
    const fixture = TestBed.createComponent(IconButtonComponent);
    Object.assign(fixture.componentInstance, inputs);
    fixture.detectChanges();
    return fixture;
  }

  it('renders a real button, not a clickable glyph', () => {
    const fixture = render({ icon: '🗑', label: 'Delete Sprint 14' });

    const button = fixture.nativeElement.querySelector('button');
    expect(button).toBeTruthy();
    expect(button.getAttribute('type')).toBe('button');
  });

  it('names the subject, so the action survives out of context', () => {
    const fixture = render({ icon: '🗑', label: 'Delete Sprint 14' });

    // A column of fifteen buttons all called "Delete" is indistinguishable.
    expect(fixture.nativeElement.querySelector('button').getAttribute('aria-label')).toBe('Delete Sprint 14');
  });

  it('hides the icon from assistive technology, since the label already says it', () => {
    const fixture = render({ icon: 'trash', label: 'Delete Sprint 14' });

    // An SVG now, not an emoji. Emoji are text: each glyph carries its own advance width
    // and baseline, so a row of them sat at visibly different heights however square the
    // buttons were.
    const svg = fixture.nativeElement.querySelector('button svg');
    expect(svg).not.toBeNull();
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    // Not focusable: IE and some screen readers put SVGs in the tab order otherwise,
    // which would give every action button two stops.
    expect(svg.getAttribute('focusable')).toBe('false');
  });

  it('draws every icon on the same grid, so a column of them lines up', () => {
    const fixture = render({ icon: 'trash', label: 'Delete' });
    const svg = fixture.nativeElement.querySelector('button svg');

    // One viewBox for the whole set is what makes the optical centres agree.
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
  });

  it('falls back to the label for the tooltip, which is usually what is wanted', () => {
    const fixture = render({ icon: 'edit', label: 'Edit Sprint 14' });

    expect(fixture.nativeElement.querySelector('.tooltip').textContent.trim()).toBe('Edit Sprint 14');
  });

  it('uses a short tooltip when one is given, since the column repeats the verb', () => {
    const fixture = render({ icon: '✎', label: 'Edit Sprint 14', tooltip: 'Edit' });

    expect(fixture.nativeElement.querySelector('.tooltip').textContent.trim()).toBe('Edit');
  });

  it('keeps the tooltip out of the accessibility tree to avoid saying it twice', () => {
    const fixture = render({ icon: 'edit', label: 'Edit Sprint 14' });

    expect(fixture.nativeElement.querySelector('.tooltip').getAttribute('aria-hidden')).toBe('true');
  });

  it('emits its action when pressed', () => {
    const fixture = render({ icon: '🗑', label: 'Delete' });
    let fired = 0;
    fixture.componentInstance.action.subscribe(() => fired++);

    fixture.nativeElement.querySelector('button').click();

    expect(fired).toBe(1);
  });

  it('does not fire when disabled', () => {
    const fixture = render({ icon: '→', label: 'Select', disabled: true });
    let fired = 0;
    fixture.componentInstance.action.subscribe(() => fired++);

    fixture.nativeElement.querySelector('button').click();

    expect(fired).toBe(0);
  });

  it('marks the destructive variant so it can be styled apart', () => {
    const fixture = render({ icon: '🗑', label: 'Delete', variant: 'danger' });

    expect(fixture.nativeElement.querySelector('button').classList).toContain('danger');
  });
});
