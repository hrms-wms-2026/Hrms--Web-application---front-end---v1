import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { ServerChangesService } from '../state/server-changes.service';
import { serverChangesInterceptor } from './server-changes.interceptor';

describe('serverChangesInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;
  let changes: ServerChangesService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([serverChangesInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
    changes = TestBed.inject(ServerChangesService);
  });

  it('ignores reads', () => {
    http.get('/api/v1/tasks').subscribe();
    backend.expectOne('/api/v1/tasks').flush({});
    expect([changes.data, changes.context]).toEqual([0, 0]);
  });

  it('counts a task change when it is sent and again when it is answered', () => {
    http.patch('/api/v1/tasks/1/status', {}).subscribe();
    expect(changes.data).toBe(1);
    backend.expectOne('/api/v1/tasks/1/status').flush({});
    expect([changes.data, changes.context]).toEqual([2, 0]);
  });

  it('counts a failed change too, because the server may have applied it', () => {
    http.post('/api/v1/projects', {}).subscribe({ error: () => undefined });
    backend.expectOne('/api/v1/projects').flush({}, { status: 500, statusText: 'Error' });
    expect(changes.data).toBe(2);
  });

  it.each([
    '/api/v1/auth/logout',
    '/api/v1/auth/login',
    '/api/v1/session/active-company',
    '/api/v1/legal/acceptances/complete-login',
    '/api/v1/dashboards/d1/layout',
  ])('treats %s as a change of user, company or layout', (url) => {
    http.post(url, {}).subscribe();
    expect(changes.context).toBe(1);
  });

  it.each([
    '/api/v1/notifications/1/read',
    '/api/v1/notifications/read-all',
    '/api/v1/leave/requests/preview',
  ])('does not count %s, which changes nothing a dashboard shows', (url) => {
    http.post(url, {}).subscribe();
    expect(changes.data).toBe(0);
  });
});
