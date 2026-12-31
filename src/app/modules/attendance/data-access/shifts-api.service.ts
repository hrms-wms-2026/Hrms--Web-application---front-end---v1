import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toHttpParams } from '../../../shared/data-access/api-params';
import { SILENT_HTTP_ERRORS } from '../../../core/interceptors/error.interceptor';
import {
  AssignShiftRequest,
  CreateShiftRequest,
  Shift,
  ShiftAssignmentResult,
  ShiftAssignmentTarget,
  ShiftHistory,
  ShiftPeople,
  ShiftPreview,
  ShiftWeek,
  ShiftWeekFilter,
  UpdateShiftRequest,
} from '../models/shift.model';

/** Shifts of one company. Every screen shows its own errors, so the global error toast stays off. */
@Injectable({ providedIn: 'root' })
export class ShiftsApiService {
  private readonly http = inject(HttpClient);

  list(companyId: string): Observable<Shift[]> {
    return this.http.get<Shift[]>(this.path(companyId), this.options());
  }

  create(companyId: string, request: CreateShiftRequest): Observable<Shift> {
    return this.http.post<Shift>(this.path(companyId), request, this.options());
  }

  update(companyId: string, shiftId: string, request: UpdateShiftRequest): Observable<Shift> {
    return this.http.put<Shift>(this.path(companyId, shiftId), request, this.options());
  }

  setActive(companyId: string, shiftId: string, active: boolean): Observable<Shift> {
    const action = active ? 'activate' : 'deactivate';
    return this.http.post<Shift>(this.path(companyId, shiftId, action), {}, this.options());
  }

  week(companyId: string, filter: ShiftWeekFilter): Observable<ShiftWeek> {
    const params = toHttpParams(filter);
    return this.http.get<ShiftWeek>(this.path(companyId, 'week'), { ...this.options(), params });
  }

  people(companyId: string): Observable<ShiftPeople> {
    return this.http.get<ShiftPeople>(this.path(companyId, 'people'), this.options());
  }

  preview(
    companyId: string,
    target: ShiftAssignmentTarget,
    employeeIds: readonly string[],
  ): Observable<ShiftPreview> {
    const body = { ...target, employeeIds };
    return this.http.post<ShiftPreview>(
      this.path(companyId, 'assignments', 'preview'),
      body,
      this.options(),
    );
  }

  assign(companyId: string, request: AssignShiftRequest): Observable<ShiftAssignmentResult> {
    return this.http.post<ShiftAssignmentResult>(
      this.path(companyId, 'assignments'),
      request,
      this.options(),
    );
  }

  /** shiftId null makes it a day off. */
  setDay(
    companyId: string,
    employeeId: string,
    date: string,
    shiftId: string | null,
  ): Observable<void> {
    const path = this.path(companyId, 'employees', employeeId, 'days', date);
    return this.http.put<void>(path, { shiftId }, this.options());
  }

  clearDay(companyId: string, employeeId: string, date: string): Observable<void> {
    return this.http.delete<void>(
      this.path(companyId, 'employees', employeeId, 'days', date),
      this.options(),
    );
  }

  history(companyId: string, employeeId: string): Observable<ShiftHistory> {
    return this.http.get<ShiftHistory>(
      this.path(companyId, 'employees', employeeId, 'history'),
      this.options(),
    );
  }

  private path(companyId: string, ...rest: string[]): string {
    return [
      `${environment.apiUrl}/attendance/legal-entities/${companyId}/shifts`,
      ...rest.map(encodeURIComponent),
    ].join('/');
  }

  private options(): { context: HttpContext } {
    return { context: new HttpContext().set(SILENT_HTTP_ERRORS, true) };
  }
}
