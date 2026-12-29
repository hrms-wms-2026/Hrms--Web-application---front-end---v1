import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ErrorHandlerService,
  PERMISSION_REQUIRED_MESSAGE,
  safeServerDetail,
  toSafeErrorMessage,
} from './error-handler.service';
import { NotificationService } from './notification.service';
import { LoggerService } from './logger.service';
import { HttpHeaders } from '@angular/common/http';
import { signal } from '@angular/core';
import { NetworkStatusService } from '../network/network-status.service';
import { rememberCorrelationId } from '../errors/api-error';

describe('ErrorHandlerService & Safe Error Mapper', () => {
  function makeError(status: number, body?: unknown): HttpErrorResponse {
    return new HttpErrorResponse({ status, url: '/api/v1/employees', error: body });
  }

  it('shows a banner for a 500 with safe status message', () => {
    const service = TestBed.inject(ErrorHandlerService);
    const notify = TestBed.inject(NotificationService);

    service.handle(makeError(500));

    expect(notify.notifications()[0].message).toBe(
      'Something went wrong while saving your changes.',
    );
  });

  it('never shows the raw "Http failure response for <url>" text when the server is unreachable', () => {
    const err = new HttpErrorResponse({
      status: 0,
      statusText: 'Unknown Error',
      url: 'https://dapi.onexso.com:7229/api/v1/work/projects/mine',
    });
    const message = toSafeErrorMessage(err, 'Failed to load projects.');
    expect(message).toBe('We could not reach the server. Check your connection and try again.');
    expect(message).not.toContain('http');
  });

  it('prefers the caller fallback over the generic server-error line for a 5xx', () => {
    expect(toSafeErrorMessage(makeError(500), 'Failed to load projects.')).toBe(
      'Failed to load projects.',
    );
  });

  it('keeps a plain sentence that happens to contain an SQL keyword', () => {
    expect(toSafeErrorMessage(makeError(403, { detail: 'Only the author can delete.' }))).toBe(
      'Only the author can delete.',
    );
    expect(
      toSafeErrorMessage(makeError(500, { detail: 'SELECT * FROM employees WHERE id = 1' })),
    ).toBe('Something went wrong while saving your changes.');
  });

  it('maps storage_not_entitled to plan feature error', () => {
    const err = makeError(403, { detail: 'storage_not_entitled' });
    expect(toSafeErrorMessage(err)).toBe('This feature is not included in your current plan.');
  });

  it('maps meeting_provider_not_connected to a Connect-Microsoft prompt, not the generic 409 message', () => {
    const err = makeError(409, { detail: 'meeting_provider_not_connected' });
    expect(toSafeErrorMessage(err)).toBe(
      'Connect a Microsoft account under Settings → Calendar Connections to add a Teams meeting.',
    );
  });

  it('maps not_entitled to plan feature error', () => {
    const err = makeError(403, { detail: 'not_entitled' });
    expect(toSafeErrorMessage(err)).toBe('This feature is not included in your current plan.');
  });

  it('sanitizes snake_case error codes and returns status fallback', () => {
    const err = makeError(400, { detail: 'invalid_company_code_format' });
    expect(toSafeErrorMessage(err)).toBe('Please check the highlighted fields.');
  });

  it('sanitizes camelCase error codes and returns status fallback', () => {
    const err = makeError(409, { detail: 'companyCodeConflict' });
    expect(toSafeErrorMessage(err)).toBe(
      'This change conflicts with existing data. Please review and try again.',
    );
  });

  it('sanitizes GUIDs and raw JSON', () => {
    const errGuid = makeError(500, {
      detail: 'Failed for id 123e4567-e89b-12d3-a456-426614174000',
    });
    expect(toSafeErrorMessage(errGuid)).toBe('Something went wrong while saving your changes.');

    const errJson = makeError(400, '{"code": 400, "message": "bad"}');
    expect(toSafeErrorMessage(errJson)).toBe('Please check the highlighted fields.');
  });

  it('sanitizes stack traces, exception names, and database table names', () => {
    const errStack = makeError(500, {
      detail: 'System.NullReferenceException: Object reference at CompanyController.cs:line 45',
    });
    expect(toSafeErrorMessage(errStack)).toBe('Something went wrong while saving your changes.');

    const errDb = makeError(500, {
      detail: 'Violation of UNIQUE KEY constraint in dbo.LegalEntities',
    });
    expect(toSafeErrorMessage(errDb)).toBe('Something went wrong while saving your changes.');
  });

  it('sanitizes permission implementation details', () => {
    const errPerm = makeError(403, { detail: 'Required permission legal_entity:update missing' });
    expect(toSafeErrorMessage(errPerm)).toBe('You do not have access to perform this action.');
  });

  it("explains the backend's \"Permission 'x:y' required.\" 403 without exposing the code", () => {
    const message = toSafeErrorMessage(
      makeError(403, {
        title: 'Forbidden',
        status: 403,
        detail: "Permission 'projects:create' required.",
      }),
    );
    expect(message).toBe(PERMISSION_REQUIRED_MESSAGE);
    expect(message).not.toContain('projects:create');
    expect(
      safeServerDetail(makeError(403, { detail: "Permission 'leave:approve:team' required." })),
    ).toBe(PERMISSION_REQUIRED_MESSAGE);
  });

  it('still shows readable 403 reasons from a handler as-is', () => {
    expect(
      toSafeErrorMessage(makeError(403, { detail: 'No employee record for the current user.' })),
    ).toBe('No employee record for the current user.');
  });

  it('maps CSRF, XSRF, anti-forgery, and security token/header/cookie details to safe session security message', () => {
    const safeSecurityMessage =
      'Your session security check failed. Refresh the page and try again.';

    expect(
      toSafeErrorMessage(
        makeError(400, { detail: 'A valid CSRF token is required for this request.' }),
      ),
    ).toBe(safeSecurityMessage);
    expect(toSafeErrorMessage(makeError(403, { detail: 'XSRF token validation failed.' }))).toBe(
      safeSecurityMessage,
    );
    expect(toSafeErrorMessage(makeError(400, { detail: 'Anti-forgery token is missing.' }))).toBe(
      safeSecurityMessage,
    );
    expect(toSafeErrorMessage(makeError(400, { detail: 'Antiforgery cookie missing.' }))).toBe(
      safeSecurityMessage,
    );
    expect(toSafeErrorMessage(makeError(400, { detail: 'Invalid token header provided.' }))).toBe(
      safeSecurityMessage,
    );
    expect(
      toSafeErrorMessage(makeError(401, { detail: 'Missing security token in request.' })),
    ).toBe(safeSecurityMessage);
    expect(toSafeErrorMessage(makeError(401, { detail: 'Expired token.' }))).toBe(
      safeSecurityMessage,
    );
    expect(toSafeErrorMessage(makeError(400, { detail: 'Header X-CSRF-Token is invalid.' }))).toBe(
      safeSecurityMessage,
    );
    expect(toSafeErrorMessage(makeError(400, { detail: 'Header X-XSRF-TOKEN is missing.' }))).toBe(
      safeSecurityMessage,
    );
  });

  it('preserves known safe business messages and does not over-sanitize', () => {
    const errSafe = makeError(400, { detail: 'Company name is already in use.' });
    expect(toSafeErrorMessage(errSafe)).toBe('Company name is already in use.');

    const errInvitation = makeError(400, {
      detail: 'This invitation link is invalid or has expired.',
    });
    expect(toSafeErrorMessage(errInvitation)).toBe(
      'This invitation link is invalid or has expired.',
    );
    expect(toSafeErrorMessage('This invitation link is invalid or has expired.')).toBe(
      'This invitation link is invalid or has expired.',
    );

    const errEmail = makeError(400, { detail: 'This work email is already in use.' });
    expect(toSafeErrorMessage(errEmail)).toBe('This work email is already in use.');
  });

  it('uses status fallbacks for 400, 401, 403, 404, 409, 422, 429, 500, 503, 0', () => {
    expect(toSafeErrorMessage(makeError(400))).toBe('Please check the highlighted fields.');
    expect(toSafeErrorMessage(makeError(401))).toBe(
      'Your session has expired. Please sign in again.',
    );
    expect(toSafeErrorMessage(makeError(403))).toBe(
      'You do not have access to perform this action.',
    );
    expect(toSafeErrorMessage(makeError(404))).toBe('The requested record could not be found.');
    expect(toSafeErrorMessage(makeError(409))).toBe(
      'This change conflicts with existing data. Please review and try again.',
    );
    expect(toSafeErrorMessage(makeError(422))).toBe('Please check the highlighted fields.');
    expect(toSafeErrorMessage(makeError(429))).toBe('Too many requests. Please wait a moment.');
    expect(toSafeErrorMessage(makeError(500))).toBe(
      'Something went wrong while saving your changes.',
    );
    expect(toSafeErrorMessage(makeError(503))).toBe(
      'The service is temporarily unavailable. Please try again.',
    );
    expect(toSafeErrorMessage(makeError(0))).toBe(
      'We could not reach the server. Check your connection and try again.',
    );
  });

  it('prefers a field-specific validation error over the generic ValidationProblemDetails wording', () => {
    // Matches ExceptionHandlerMiddleware's actual shape for a FluentValidation failure:
    // title is "Validation Error", the generic sentence lives in detail, and the real
    // per-field message lives in errors - all three are present at once.
    const err = makeError(400, {
      type: 'urn:crownus:error:validation-error',
      title: 'Validation Error',
      status: 400,
      detail: 'One or more validation errors occurred.',
      instance: '/api/v1/onboarding/drafts',
      errors: {
        EmployeeNumber: [
          "The length of 'Employee Number' must be 20 characters or fewer. You entered 23 characters.",
        ],
      },
      correlationId: 'corr-1',
    });

    expect(toSafeErrorMessage(err)).toBe(
      "The length of 'Employee Number' must be 20 characters or fewer. You entered 23 characters.",
    );
  });

  it('falls back to generic friendly message for unmapped unknown status', () => {
    expect(toSafeErrorMessage(makeError(418))).toBe('Something went wrong. Please try again.');
  });

  it('logs original technical details through LoggerService', () => {
    const service = TestBed.inject(ErrorHandlerService);
    const logger = TestBed.inject(LoggerService);
    const spy = vi.spyOn(logger, 'error');

    service.handle(makeError(404, { detail: 'raw_db_not_found' }));

    expect(spy).toHaveBeenCalledWith('[HTTP 404]', {
      url: '/api/v1/employees',
      event: 'resource_not_found',
      detail: 'raw_db_not_found',
    });
  });

  describe('message characterization (task 20 must not change these)', () => {
    it.each([
      [
        'problem detail',
        makeError(409, { title: 'Conflict', detail: 'Code already used.' }),
        undefined,
        'Code already used.',
      ],
      [
        'first field error over the generic validation detail',
        makeError(400, {
          title: 'Validation Error',
          detail: 'One or more validation errors occurred.',
          errors: { Name: ['Name is required.'] },
        }),
        undefined,
        'Name is required.',
      ],
      [
        'legacy message body',
        makeError(400, { message: 'Leave type is inactive.' }),
        undefined,
        'Leave type is inactive.',
      ],
      [
        'plain string body',
        makeError(422, 'Balance is too low.'),
        undefined,
        'Balance is too low.',
      ],
      ['5xx with a caller fallback', makeError(503), 'Failed to load.', 'Failed to load.'],
      [
        'network with no body',
        makeError(0),
        undefined,
        'We could not reach the server. Check your connection and try again.',
      ],
      ['unknown status', makeError(418), undefined, 'Something went wrong. Please try again.'],
      [
        '403 without detail',
        makeError(403),
        undefined,
        'You do not have access to perform this action.',
      ],
      ['429 without detail', makeError(429), undefined, 'Too many requests. Please wait a moment.'],
    ])('%s', (_name, err, fallback, expected) => {
      expect(toSafeErrorMessage(err, fallback)).toBe(expected);
    });
  });

  describe('toasts built from ApiError (task 20)', () => {
    const online = signal(true);
    beforeEach(() => {
      online.set(true);
      TestBed.configureTestingModule({
        providers: [{ provide: NetworkStatusService, useValue: { online } }],
      });
    });
    const lastToast = () => TestBed.inject(NotificationService).notifications().at(-1)?.message;

    it('adds the correlation id to a server-error toast so support can find the request', () => {
      const err = makeError(500);
      rememberCorrelationId(err, 'abc-123');
      TestBed.inject(ErrorHandlerService).handle(err);
      expect(lastToast()).toBe(
        'Something went wrong while saving your changes. Reference: abc-123',
      );
    });

    it('says how long to wait on a 429 when the wait is known, and keeps the old text when it is not', () => {
      const service = TestBed.inject(ErrorHandlerService);
      service.handle(
        new HttpErrorResponse({
          status: 429,
          error: { detail: 'Too many requests. Please try again later.' },
          headers: new HttpHeaders({ 'Retry-After': '30' }),
        }),
      );
      expect(lastToast()).toBe('Too many requests. Please wait 30 seconds and try again.');
      service.handle(makeError(429));
      expect(lastToast()).toBe('Too many requests. Please wait a moment.');
    });

    it('does not toast a network failure while the browser is offline, because the banner already says so', () => {
      online.set(false);
      TestBed.inject(ErrorHandlerService).handle(makeError(0));
      expect(lastToast()).toBeUndefined();
    });

    it('still toasts a 403', () => {
      TestBed.inject(ErrorHandlerService).handle(makeError(403));
      expect(lastToast()).toBe('You do not have access to perform this action.');
    });
  });

  it('shows a long rate-limit wait in minutes', () => {
    TestBed.inject(ErrorHandlerService).handle(
      new HttpErrorResponse({ status: 429, headers: new HttpHeaders({ 'Retry-After': '900' }) }),
    );
    expect(TestBed.inject(NotificationService).notifications().at(-1)?.message).toBe(
      'Too many requests. Please wait 15 minutes and try again.',
    );
  });
});
