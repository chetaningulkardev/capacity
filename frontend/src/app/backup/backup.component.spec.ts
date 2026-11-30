import { TestBed } from '@angular/core/testing';
import { BackupComponent } from './backup.component';

describe('BackupComponent', () => {
  it('explains that backup and restore are disabled in this portfolio build', async () => {
    await TestBed.configureTestingModule({ imports: [BackupComponent] }).compileComponents();
    const fixture = TestBed.createComponent(BackupComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Backup and restore are disabled');
  });
});
