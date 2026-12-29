import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiClient } from '../../../shared/data-access/api-client';
import {
  LeaveBlackoutCalendarItem,
  LeaveBlackoutImpactResponse,
  LeaveBlackoutResponse,
  LeaveBlackoutStatusFilter,
  SaveLeaveBlackoutRequest
} from '../models/leave-blackout.model';

/** Client for the backend's LeaveBlackoutsController at /api/v1/leave/blackouts (MTG-12). */
@Injectable({ providedIn: 'root' })
export class LeaveBlackoutApiService {
  private readonly api = inject(ApiClient);

  list(status: LeaveBlackoutStatusFilter, upcoming = false): Observable<LeaveBlackoutResponse[]> {
    return this.api.get<LeaveBlackoutResponse[]>('/leave/blackouts', { params: { status, upcoming } });
  }

  create(payload: SaveLeaveBlackoutRequest): Observable<LeaveBlackoutResponse> {
    return this.api.post<LeaveBlackoutResponse>('/leave/blackouts', payload);
  }

  update(id: string, payload: SaveLeaveBlackoutRequest): Observable<LeaveBlackoutResponse> {
    return this.api.put<LeaveBlackoutResponse>(`/leave/blackouts/${id}`, payload);
  }

  deactivate(id: string): Observable<void> {
    return this.api.post<void>(`/leave/blackouts/${id}/deactivate`, {});
  }

  impact(payload: Pick<SaveLeaveBlackoutRequest, 'startDate' | 'endDate' | 'legalEntityIds' | 'departmentIds' | 'leaveTypeIds'>): Observable<LeaveBlackoutImpactResponse> {
    return this.api.get<LeaveBlackoutImpactResponse>('/leave/blackouts/impact', {
      params: {
        start: payload.startDate,
        end: payload.endDate,
        legalEntityIds: payload.legalEntityIds,
        departmentIds: payload.departmentIds,
        leaveTypeIds: payload.leaveTypeIds
      }
    });
  }

  /** Blackouts that apply to the signed-in employee between two YYYY-MM-DD dates. */
  calendar(from: string, to: string): Observable<LeaveBlackoutCalendarItem[]> {
    return this.api.get<LeaveBlackoutCalendarItem[]>('/leave/blackouts/calendar', { params: { from, to } });
  }
}
