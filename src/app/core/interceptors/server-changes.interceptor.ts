import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs';
import { ServerChangesService } from '../state/server-changes.service';

const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];
/** Sign-in and sign-out, switching company, accepting legal terms (completes a sign-in), and dashboard layouts. */
const CONTEXT_PATH = /\/(?:auth|session|legal|dashboards)(?:\/|$)/;
/** Requests that write nothing a dashboard shows: read receipts and dry runs. Everything else counts as a change. */
const HARMLESS_PATH = /\/(?:read|read-all|preview|bulk-preview)$/;

/**
 * Records every request that may change server data. It counts at the start (a copy read before the change is stale)
 * and again at the end, whatever the outcome (a copy read while the change was running may be stale too).
 */
export const serverChangesInterceptor: HttpInterceptorFn = (req, next) => {
  const path = req.url.split('?')[0];
  if (SAFE_METHODS.includes(req.method) || HARMLESS_PATH.test(path)) return next(req);

  const changes = inject(ServerChangesService);
  const mark = (): void => (CONTEXT_PATH.test(path) ? changes.markContext() : changes.markData());
  mark();
  return next(req).pipe(finalize(mark));
};
