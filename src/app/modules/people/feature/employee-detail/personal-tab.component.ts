import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';
import {
  EmployeeDetailEmergencyContact,
  EmployeeDetailResponse,
} from '../../models/employee.model';
import { EmployeeEmergencyContactsComponent } from '../../ui/employee-emergency-contacts/employee-emergency-contacts.component';
import { EmployeePayrollComponent } from '../../ui/employee-payroll/employee-payroll.component';
import { EmployeePersonalInfoComponent } from '../../ui/employee-personal-info/employee-personal-info.component';
import { EmployeeDocumentsComponent } from '../../ui/employee-documents/employee-documents.component';
import {
  EmployeePersonalEditModalComponent,
  PersonalEditTarget,
} from '../../ui/employee-personal-edit-modal/employee-personal-edit-modal.component';

/**
 * Personal tab, laid out like the Employment tab (no KPI strip - there is nothing to count here):
 * Personal Information + Addresses, then Emergency Contacts + Payroll, then the employee's
 * uploaded Documents (read-only). Payroll renders only when the server included it
 * (employees:read:sensitive is enforced there); without it, Emergency Contacts takes the whole row.
 * With `canEdit` (employees:write) each card gets Edit, which opens one shared edit popup.
 */
@Component({
  selector: 'app-employee-personal-tab',
  standalone: true,
  imports: [
    EmployeePersonalInfoComponent,
    EmployeeEmergencyContactsComponent,
    EmployeePayrollComponent,
    EmployeeDocumentsComponent,
    EmployeePersonalEditModalComponent,
  ],
  template: `
    <div class="space-y-3">
      <!-- The personal-info component renders two cards straight into this grid (3/5 + 2/5). -->
      <div class="grid grid-cols-1 gap-3 xl:grid-cols-5">
        <app-employee-personal-info
          [personalInformation]="employee().personalInformation"
          [canEdit]="canEdit()"
          (editPersonal)="
            editTarget.set({ kind: 'personal', info: employee().personalInformation })
          "
          (editAddresses)="
            editTarget.set({ kind: 'addresses', info: employee().personalInformation })
          "
        />
      </div>

      <div class="grid grid-cols-1 gap-3 xl:grid-cols-5">
        <app-employee-emergency-contacts
          [class.xl:col-span-3]="!!employee().payroll"
          [class.xl:col-span-5]="!employee().payroll"
          [emergencyContacts]="employee().emergencyContacts"
          [canEdit]="canEdit()"
          (addContact)="openContact(null)"
          (editContact)="openContact($event)"
        />
        @if (employee().payroll; as payroll) {
          <app-employee-payroll
            class="xl:col-span-2"
            [employeeId]="employee().id"
            [payroll]="payroll"
            [canEdit]="canEdit()"
            (edit)="editTarget.set({ kind: 'bank', payroll })"
          />
        }
      </div>

      <app-employee-documents [employeeId]="employee().id" />
    </div>

    @if (canEdit()) {
      <app-employee-personal-edit-modal
        [employeeId]="employee().id"
        [target]="editTarget()"
        (closed)="editTarget.set(null)"
        (saved)="onSaved($event)"
      />
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeePersonalTabComponent {
  readonly employee = input.required<EmployeeDetailResponse>();
  readonly canEdit = input(false);
  /** A section was saved; carries the toast message. The page reloads the employee. */
  readonly changed = output<string>();

  readonly editTarget = signal<PersonalEditTarget | null>(null);

  openContact(contact: EmployeeDetailEmergencyContact | null): void {
    this.editTarget.set({
      kind: 'contact',
      contact,
      makePrimary: this.employee().emergencyContacts.length === 0,
    });
  }

  onSaved(message: string): void {
    this.editTarget.set(null);
    this.changed.emit(message);
  }
}
