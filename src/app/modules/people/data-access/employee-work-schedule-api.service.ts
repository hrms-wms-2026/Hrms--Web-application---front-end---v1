import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import {
  EmployeeWorkScheduleRequest,
  EmployeeWorkScheduleResponse,
} from '../models/employee-work-schedule.model';

/** An employee's own working hours (Employee detail > Employment). Editing needs employees:write and coverage. */
@Injectable({ providedIn: 'root' })
export class EmployeeWorkScheduleApiService {
  private readonly http = inject(HttpClient);

  private url(employeeId: string, versionId?: string): string {
    const base = `${environment.apiUrl}/employees/${employeeId}/work-schedule`;
    return versionId ? `${base}/${versionId}` : base;
  }

  get(employeeId: string): Observable<EmployeeWorkScheduleResponse> {
    return this.http.get<EmployeeWorkScheduleResponse>(this.url(employeeId));
  }

  add(employeeId: string, body: EmployeeWorkScheduleRequest): Observable<{ id: string }> {
    return this.http.post<{ id: string }>(this.url(employeeId), body);
  }

  update(
    employeeId: string,
    versionId: string,
    body: EmployeeWorkScheduleRequest,
  ): Observable<void> {
    return this.http.put<void>(this.url(employeeId, versionId), body);
  }

  remove(employeeId: string, versionId: string): Observable<void> {
    return this.http.delete<void>(this.url(employeeId, versionId));
  }
}
