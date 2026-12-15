import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { PeopleApiService } from '../../data-access/people-api.service';
import { EmployeeDetailPersonalInformation } from '../../models/employee.model';
import {
  EmployeePersonalEditModalComponent,
  PersonalEditTarget,
  parseAddressDraft,
} from './employee-personal-edit-modal.component';

const info: EmployeeDetailPersonalInformation = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  email: 'ada@test.dev',
  phone: '555-0100',
  dateOfBirth: '1990-04-02',
  gender: 'female',
  nationalityId: 'nat-1',
  displayTimezone: 'Asia/Colombo',
  version: '42',
  addresses: [
    {
      id: 'a-1',
      addressType: 'permanent',
      addressJson: '{"line1":"1 Main St","city":"Colombo"}',
      isPrimary: true,
    },
  ],
};

describe('EmployeePersonalEditModalComponent', () => {
  let api: {
    updatePersonalInformation: ReturnType<typeof vi.fn>;
    addEmergencyContact: ReturnType<typeof vi.fn>;
    updateEmergencyContact: ReturnType<typeof vi.fn>;
    deleteEmergencyContact: ReturnType<typeof vi.fn>;
    updatePayroll: ReturnType<typeof vi.fn>;
  };

  function create(target: PersonalEditTarget) {
    const fixture = TestBed.createComponent(EmployeePersonalEditModalComponent);
    fixture.componentRef.setInput('employeeId', 'emp-1');
    fixture.componentRef.setInput('target', target);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  beforeEach(() => {
    api = {
      updatePersonalInformation: vi.fn(() => of(undefined)),
      addEmergencyContact: vi.fn(() => of({ id: 'c-new' })),
      updateEmergencyContact: vi.fn(() => of(undefined)),
      deleteEmergencyContact: vi.fn(() => of(undefined)),
      updatePayroll: vi.fn(() => of(undefined)),
    };
    TestBed.configureTestingModule({
      imports: [EmployeePersonalEditModalComponent],
      providers: [{ provide: PeopleApiService, useValue: api }],
    });
  });

  it('saves personal information for the employee, keeping addresses and echoing the version', () => {
    const component = create({ kind: 'personal', info });
    const saved = vi.fn();
    component.saved.subscribe(saved);

    component.firstName.set('  Augusta ');
    component.submit();

    expect(api.updatePersonalInformation).toHaveBeenCalledWith(
      'emp-1',
      expect.objectContaining({
        firstName: 'Augusta',
        lastName: 'Lovelace',
        displayTimezone: 'Asia/Colombo',
        nationalityId: 'nat-1',
        version: '42',
        addresses: [
          {
            addressType: 'permanent',
            addressJson: info.addresses[0]!.addressJson,
            isPrimary: true,
          },
        ],
      }),
    );
    expect(saved).toHaveBeenCalledWith('Personal information updated.');
  });

  it('does not save personal information without a first name', () => {
    const component = create({ kind: 'personal', info });
    component.firstName.set(' ');
    component.submit();

    expect(api.updatePersonalInformation).not.toHaveBeenCalled();
    expect(component.fieldError('firstName')).toBe('First name is required.');
  });

  it('saves addresses as JSON, drops empty ones and keeps the primary type', () => {
    const component = create({ kind: 'addresses', info });
    component.setAddress('current', 'city', 'Kandy');
    component.setAddress('permanent', 'line1', '');
    component.setAddress('permanent', 'city', '');
    component.submit();

    const payload = api.updatePersonalInformation.mock.calls[0]![1];
    expect(payload.firstName).toBe('Ada');
    expect(payload.addresses).toEqual([
      { addressType: 'current', addressJson: '{"city":"Kandy"}', isPrimary: true },
    ]);
  });

  it('adds a contact as primary when it is the first one', () => {
    const component = create({ kind: 'contact', contact: null, makePrimary: true });
    component.contactName.set('Sam');
    component.relationship.set('Brother');
    component.contactPhone.set('555');
    component.submit();

    expect(api.addEmergencyContact).toHaveBeenCalledWith('emp-1', {
      name: 'Sam',
      relationship: 'Brother',
      phone: '555',
      email: null,
      isPrimary: true,
    });
  });

  it('removes an existing contact', () => {
    const contact = {
      id: 'c-1',
      name: 'Sam',
      relationship: 'Brother',
      phone: '555',
      email: null,
      isPrimary: false,
    };
    const component = create({ kind: 'contact', contact, makePrimary: false });
    component.removeContact();

    expect(api.deleteEmergencyContact).toHaveBeenCalledWith('emp-1', 'c-1');
  });

  it('requires the full account number for bank details and shows a server refusal', () => {
    api.updatePayroll.mockReturnValue(throwError(() => new Error('nope')));
    const component = create({
      kind: 'bank',
      payroll: {
        hasBankDetailsOnFile: true,
        bankName: 'BOC',
        maskedAccountNumber: '****1234',
        accountType: 'savings',
      },
    });
    expect(component.bankName()).toBe('BOC');
    expect(component.accountNumber()).toBe('');

    component.submit();
    expect(api.updatePayroll).not.toHaveBeenCalled();

    component.branchName.set('Colombo');
    component.accountHolderName.set('Ada Lovelace');
    component.accountNumber.set('0001234');
    component.submit();

    expect(api.updatePayroll).toHaveBeenCalledWith(
      'emp-1',
      expect.objectContaining({ accountNumber: '0001234', routingNumber: null }),
    );
    expect(component.error()).toBeTruthy();
    expect(component.submitting()).toBe(false);
  });

  it('parses stored addresses, keeping non-JSON text in line 1', () => {
    expect(parseAddressDraft('{"street":"2 Hill Rd","zip":"10100"}')).toMatchObject({
      line1: '2 Hill Rd',
      postalCode: '10100',
    });
    expect(parseAddressDraft('somewhere')).toMatchObject({ line1: 'somewhere', city: '' });
  });
});
