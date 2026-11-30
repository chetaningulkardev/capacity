import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ConfirmService } from '../core/confirm.service';
import { LoadingService } from '../core/loading.service';
import { PlanningWriteService } from '../core/planning-write.service';
import { TeamContextService } from '../core/team-context.service';
import {
  BulkImportMemberLine,
  CreateMemberEvent,
  MembersComponent,
  UpdateMemberEvent
} from './members.component';

/** Route container for team members. See `../risks/risks.page.ts` for why. */
@Component({
  selector: 'app-members-page',
  standalone: true,
  imports: [MembersComponent],
  template: `
    <app-members
      [members]="context.members()"
      [selectedTeam]="context.selectedTeam()"
      [isBusy]="loading.isLoading()"
      (createMember)="create($event)"
      (updateMember)="update($event)"
      (deleteMember)="confirmDelete($event)"
      (bulkImport)="bulkImport($event)"
      (navigate)="goTo($event)"
    />
  `
})
export class MembersPageComponent {
  readonly context = inject(TeamContextService);
  readonly writes = inject(PlanningWriteService);
  readonly loading = inject(LoadingService);
  private readonly confirm = inject(ConfirmService);
  private readonly router = inject(Router);

  create(event: CreateMemberEvent): void {
    this.writes.createMember(event);
  }

  update(event: UpdateMemberEvent): void {
    this.writes.updateMember(event.id, event);
  }

  bulkImport(rows: BulkImportMemberLine[]): void {
    this.writes.bulkImportMembers(rows);
  }

  confirmDelete(memberId: number): void {
    const member = this.context.members().find((candidate) => candidate.id === memberId);
    this.confirm
      .ask({
        title: 'Remove this member?',
        message: `${member?.name ?? 'This member'} will be removed from the team.`,
        detail: 'Their recorded leave and daily overrides go with them.',
        confirmLabel: 'Remove member'
      })
      .subscribe(() => this.writes.deleteMember(memberId));
  }

  goTo(page: string): void {
    void this.router.navigate([`/${page}`]);
  }
}
