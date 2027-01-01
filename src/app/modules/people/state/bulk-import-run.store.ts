import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';
import { toApiError } from '../../../core/errors/api-error';
import { NotificationService } from '../../../core/services/notification.service';
import { BulkImportApiService } from '../data-access/bulk-import-api.service';
import { ImportRun } from '../models/bulk-import.model';

/** The id comes from the address bar; anything else must not end up in a request path. */
const RUN_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export type ImportOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: string; readonly conflict: boolean };

/**
 * The import one screen works on. Everything is staged on the server, so this holds no edits of its own:
 * after each change it loads the run again and raises `changes`, which tells the screens to reload what they show.
 */
@Injectable()
export class BulkImportRunStore {
  private readonly api = inject(BulkImportApiService);
  private readonly notifications = inject(NotificationService);

  private readonly runState = signal<ImportRun | null>(null);
  private readonly errorState = signal<string | null>(null);
  private readonly busyState = signal(false);
  private readonly changeCount = signal(0);
  private runId: string | null = null;

  readonly run = this.runState.asReadonly();
  readonly loadError = this.errorState.asReadonly();
  /** A change is being saved. */
  readonly busy = this.busyState.asReadonly();
  readonly changes = this.changeCount.asReadonly();

  readonly revision = computed(
    () =>
      this.runState()?.revisions.find(
        (revision) => revision.revisionNumber === this.runState()?.revisionNumber,
      ) ?? null,
  );
  /** Later files are compared with who is already in the import. */
  readonly corrected = computed(() => (this.runState()?.revisionNumber ?? 1) > 1);

  async open(runId: string): Promise<void> {
    if (this.runId !== runId) this.runState.set(null);
    if (!RUN_ID.test(runId)) {
      this.runId = null;
      this.errorState.set('This import does not exist.');
      return;
    }
    this.runId = runId;
    await this.refresh();
  }

  /** Loads the run's numbers again without disturbing the lists on screen. */
  async refresh(): Promise<void> {
    const runId = this.runId;
    if (!runId) return;
    try {
      const run = await firstValueFrom(this.api.get(runId));
      if (this.runId !== runId) return;
      this.runState.set(run);
      this.errorState.set(null);
    } catch (error) {
      if (this.runId !== runId) return;
      if (!this.runState()) {
        this.errorState.set(toApiError(error, 'This import could not be loaded.').message);
      }
    }
  }

  async reload(): Promise<void> {
    await this.refresh();
    this.changeCount.update((n) => n + 1);
  }

  /** Sends one change made from the version on screen. The caller shows the error. */
  async attempt<T>(
    request: (runId: string, version: number) => Observable<T>,
  ): Promise<ImportOutcome<T>> {
    const run = this.runState();
    if (!run) return { ok: false, error: 'The import is still loading.', conflict: false };
    this.busyState.set(true);
    try {
      const value = await firstValueFrom(request(run.id, run.editVersion));
      await this.reload();
      return { ok: true, value };
    } catch (error) {
      const problem = toApiError(error, 'The change could not be saved. Try again.');
      const conflict = problem.kind === 'conflict';
      // Someone else changed the import: show what it looks like now.
      if (conflict) await this.reload();
      return { ok: false, error: problem.message, conflict };
    } finally {
      this.busyState.set(false);
    }
  }

  /** `attempt` for a change without a form of its own: a failure is shown as a message. */
  async change<T>(request: (runId: string, version: number) => Observable<T>): Promise<T | null> {
    const outcome = await this.attempt(request);
    if (outcome.ok) return outcome.value;
    this.notifications.error(outcome.error);
    return null;
  }
}
