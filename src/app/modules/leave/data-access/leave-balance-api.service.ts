import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '../../../shared/data-access/api-client';
import {
  LeaveBalanceAllFilter,
  LeaveBalanceResponse,
  LeaveBalanceTeamFilter,
  LeaveWorkWindowResponse,
} from '../models/leave-balance.model';

/** Client for ONEVO.Api's LeaveBalancesController at /api/v1/leave/balances. */
@Injectable({ providedIn: 'root' })
export class LeaveBalanceApiService {
  private readonly api = inject(ApiClient);

  my(year: number): Observable<LeaveBalanceResponse[]> {
    return this.api.get<LeaveBalanceResponse[]>('/leave/balances/my', { params: { year } });
  }

  team(year: number, filter: LeaveBalanceTeamFilter): Observable<LeaveBalanceResponse[]> {
    return this.api.get<LeaveBalanceResponse[]>('/leave/balances/team', {
      params: {
        year,
        departmentId: filter.departmentId,
        leaveTypeId: filter.leaveTypeId,
        search: filter.search,
      },
    });
  }

  all(year: number, filter: LeaveBalanceAllFilter): Observable<LeaveBalanceResponse[]> {
    return this.api.get<LeaveBalanceResponse[]>('/leave/balances/all', {
      params: {
        year,
        legalEntityId: filter.legalEntityId,
        departmentId: filter.departmentId,
        leaveTypeId: filter.leaveTypeId,
        employmentStatusId: filter.employmentStatusId,
        search: filter.search,
      },
    });
  }

  /** The work hours in force on `date` (default: today) for the caller, or for `employeeId` (needs leave:manage). */
  workWindow(date?: string, employeeId?: string | null): Observable<LeaveWorkWindowResponse> {
    return this.api.get<LeaveWorkWindowResponse>('/leave/balances/work-window', {
      params: { date, employeeId: employeeId ?? undefined },
    });
  }
}
