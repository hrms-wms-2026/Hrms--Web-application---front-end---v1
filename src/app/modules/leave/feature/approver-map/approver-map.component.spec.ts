import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { LeavePolicyApiService } from '../../data-access/leave-policy-api.service';
import { LeaveApproverMap } from '../../models/leave-approver-map.model';
import { LeaveTypeStore } from '../../state/leave-type.store';
import { ApproverMapComponent } from './approver-map.component';

const person = (employeeId: string, name: string, canApprove = false) => ({
  employeeId,
  name,
  positionName: 'Engineer',
  avatarFileId: null,
  canApprove,
});
const MAP: LeaveApproverMap = {
  leaveTypeId: 'annual',
  people: [person('a', 'Asha'), person('m', 'Maya', true), person('r', 'Ravi', true)],
  routes: [
    {
      employeeId: 'a',
      outcome: 'approvers',
      policyId: 'p',
      policyName: 'Annual - standard',
      approvalMode: 'any_one',
      approvers: [{ employeeId: 'm', reason: 'manager', coversForEmployeeId: null }],
      canNoLongerApprove: [],
    },
    ...['m', 'r'].map((employeeId) => ({
      employeeId,
      outcome: 'no_policy' as const,
      policyId: null,
      policyName: null,
      approvalMode: null,
      approvers: [],
      canNoLongerApprove: [],
    })),
  ],
};

async function setup(approverMap = vi.fn(() => of(MAP)), types = ['annual', 'sick']) {
  TestBed.configureTestingModule({
    imports: [ApproverMapComponent],
    providers: [
      provideRouter([]),
      { provide: LeavePolicyApiService, useValue: { approverMap } },
      { provide: PermissionService, useValue: { hasAnyPermission: () => true } },
      {
        provide: LeaveTypeStore,
        useValue: {
          items: signal(types.map((id) => ({ id, name: id }))),
          loaded: signal(true),
          loadError: signal(null),
          load: vi.fn(),
        },
      },
    ],
  });
  const fixture = TestBed.createComponent(ApproverMapComponent);
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await settle();
  const el = fixture.nativeElement as HTMLElement;
  return { fixture, el, settle, panel: () => el.querySelector('.am-panel')?.textContent ?? '' };
}

describe('ApproverMapComponent', () => {
  it('shows the whole company: approvers and who else has permission', async () => {
    const { el, panel } = await setup();
    expect(el.querySelectorAll('.am-node')).toHaveLength(3);
    expect(el.querySelectorAll('.am-link')).toHaveLength(1);
    expect(panel()).toContain('Approves for 1 person');
    expect(panel()).toMatch(/Also has permission \(1\)[\s\S]*Ravi/);
    expect(panel()).toContain('No policy gives this time off to 2 people.');
  });

  it('choosing a person shows who approves them and why, and back', async () => {
    const { el, settle, panel } = await setup();
    el.querySelector<HTMLButtonElement>('.am-node[aria-label^="Asha"]')!.click();
    await settle();
    expect(panel()).toMatch(/Who approves their time off[\s\S]*Maya[\s\S]*Their manager/);
    expect(panel()).toContain('Policy: Annual - standard');
    expect(el.querySelectorAll('.am-node')).toHaveLength(2);
    el.querySelector<HTMLElement>('.am-panel app-button')!.click();
    await settle();
    expect(el.querySelectorAll('.am-node')).toHaveLength(3);
  });

  it('ignores the answer for a type that is no longer chosen', async () => {
    const slow = new Subject<LeaveApproverMap>();
    const approverMap = vi.fn((id: string) =>
      id === 'annual' ? slow : of({ ...MAP, leaveTypeId: id }),
    );
    const { fixture } = await setup(approverMap as never);
    await fixture.componentInstance.selectType('sick');
    slow.next(MAP);
    slow.complete();
    await Promise.resolve();
    expect(fixture.componentInstance.map()?.leaveTypeId).toBe('sick');
  });

  it('offers a retry when loading fails, and says so when there are no types', async () => {
    const failed = await setup(vi.fn(() => throwError(() => new Error('x'))) as never);
    expect(failed.el.querySelector('app-error-state')).toBeTruthy();
    TestBed.resetTestingModule();
    const none = await setup(undefined, []);
    expect(none.el.textContent).toContain('No time off types yet');
  });
});
