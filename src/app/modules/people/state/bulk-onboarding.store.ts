import { HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { toSafeErrorMessage } from '../../../core/services/error-handler.service';
import { DraftsStore } from '../../../shared/state/drafts.store';
import { BulkOnboardingApiService } from '../data-access/bulk-onboarding-api.service';
import {
  BulkOnboardingBatchDetailResponse,
  BulkOnboardingBatchResponse,
  BulkOnboardingColumnMapping,
  BulkOnboardingSystemField,
  ResolveBulkOnboardingIssuesPayload,
  RowPreviewResponse,
  UploadBulkOnboardingBatchPayload,
  ValidateBulkOnboardingBatchResponse,
} from '../models/bulk-onboarding.model';

export interface BulkOnboardingState {
  readonly batch: BulkOnboardingBatchResponse | null;
  readonly mapping: BulkOnboardingColumnMapping;
  readonly preview: RowPreviewResponse | null;
  readonly validationResult: ValidateBulkOnboardingBatchResponse | null;
  readonly detail: BulkOnboardingBatchDetailResponse | null;
  readonly selectedDraftIds: readonly string[];
  readonly loading: boolean;
  readonly polling: boolean;
  readonly error: string | null;
}

const TERMINAL_STATUSES = new Set(['drafts_created', 'finalize_completed']);
const POLL_INTERVAL_MS = 2000;
/** A 200-row batch finishes well inside this; past it we stop waiting and say the job is still running. */
export const POLL_TIMEOUT_MS = 5 * 60_000;
export const POLL_TIMEOUT_MESSAGE =
  'This is taking longer than expected. The import keeps running in the background. Check the drafts bar at the bottom of the page later.';

const initialState: BulkOnboardingState = {
  batch: null,
  mapping: {},
  preview: null,
  validationResult: null,
  detail: null,
  selectedDraftIds: [],
  loading: false,
  polling: false,
  error: null,
};

export const BulkOnboardingStore = signalStore(
  { providedIn: 'root' },
  withState<BulkOnboardingState>(initialState),
  withMethods((store, api = inject(BulkOnboardingApiService)) => {
    // Bumped by every new poll and by reset(), so a loop left over from an earlier run or a
    // destroyed page stops at its next check instead of writing into fresh state.
    let pollRun = 0;
    const draftsStore = inject(DraftsStore);

    return {
      async upload(payload: UploadBulkOnboardingBatchPayload): Promise<void> {
        patchState(store, { loading: true, error: null });
        try {
          const batch = await firstValueFrom(api.upload(payload));
          patchState(store, {
            batch,
            mapping: { ...batch.suggestedMapping },
            preview: null,
            loading: false,
          });
        } catch (err: unknown) {
          patchState(store, {
            error: toSafeErrorMessage(err, 'Failed to upload the file.'),
            loading: false,
          });
          return;
        }
        // Show row 1 for the suggested mapping straight away, not only after the first change.
        await this.refreshPreview();
      },

      updateMapping(field: BulkOnboardingSystemField, csvColumn: string | null): void {
        patchState(store, (state) => ({ mapping: { ...state.mapping, [field]: csvColumn } }));
        void this.refreshPreview();
      },

      async refreshPreview(): Promise<void> {
        const batch = store.batch();
        if (!batch) return;
        try {
          const preview = await firstValueFrom(api.preview(batch.id, store.mapping()));
          patchState(store, { preview });
        } catch (err: unknown) {
          patchState(store, { error: toSafeErrorMessage(err, 'Failed to preview the mapping.') });
        }
      },

      async validate(): Promise<void> {
        const batch = store.batch();
        if (!batch) return;
        patchState(store, { loading: true, error: null });
        try {
          const validationResult = await firstValueFrom(api.validate(batch.id, store.mapping()));
          patchState(store, { validationResult, loading: false });
        } catch (err: unknown) {
          patchState(store, {
            error: toSafeErrorMessage(err, 'Failed to validate the batch.'),
            loading: false,
          });
        }
      },

      async resolveIssue(payload: ResolveBulkOnboardingIssuesPayload): Promise<boolean> {
        const batch = store.batch();
        if (!batch) return false;
        patchState(store, { loading: true, error: null });
        try {
          const validationResult = await firstValueFrom(api.resolveIssues(batch.id, payload));
          patchState(store, { validationResult, loading: false });
          return true;
        } catch (err: unknown) {
          const message =
            err instanceof HttpErrorResponse && err.status === 403
              ? 'You do not have permission to create or update organization setup.'
              : toSafeErrorMessage(err, 'Could not apply this fix. Try again.');
          patchState(store, { error: message, loading: false });
          return false;
        }
      },

      /**
       * Resolves true once the server accepted the request; progress is then polled in the
       * background (watch `polling`), so the page can move to the next step right away.
       */
      async createDrafts(): Promise<boolean> {
        const batch = store.batch();
        if (!batch) return false;
        patchState(store, { loading: true, error: null });
        try {
          await firstValueFrom(api.requestCreateDrafts(batch.id));
        } catch (err: unknown) {
          patchState(store, {
            error: toSafeErrorMessage(err, 'Failed to start draft creation.'),
            loading: false,
          });
          return false;
        }
        void this.pollUntilTerminal(batch.id, 'Could not check draft creation progress.');
        return true;
      },

      toggleRowSelection(onboardingDraftId: string): void {
        patchState(store, (state) => ({
          selectedDraftIds: state.selectedDraftIds.includes(onboardingDraftId)
            ? state.selectedDraftIds.filter((id) => id !== onboardingDraftId)
            : [...state.selectedDraftIds, onboardingDraftId],
        }));
      },

      /** Same contract as createDrafts(): true once the request was accepted, then polls in the background. */
      async finalizeSelected(): Promise<boolean> {
        const batch = store.batch();
        if (!batch || store.selectedDraftIds().length === 0) return false;
        patchState(store, { loading: true, error: null });
        try {
          await firstValueFrom(api.requestFinalize(batch.id, store.selectedDraftIds()));
        } catch (err: unknown) {
          patchState(store, {
            error: toSafeErrorMessage(err, 'Failed to start finalize.'),
            loading: false,
          });
          return false;
        }
        void this.pollUntilTerminal(batch.id, 'Could not check finalize progress.');
        return true;
      },

      /**
       * Polls the batch until the background job reaches a terminal status. Always clears
       * `polling`/`loading` when it stops: on success, on a failed status request, on timeout,
       * or when reset() supersedes it.
       */
      async pollUntilTerminal(
        batchId: string,
        failureMessage = 'Could not check import progress.',
      ): Promise<void> {
        const run = ++pollRun;
        const deadline = Date.now() + POLL_TIMEOUT_MS;
        patchState(store, { polling: true });
        try {
          while (run === pollRun) {
            const detail = await firstValueFrom(api.getBatch(batchId));
            if (run !== pollRun) return;
            patchState(store, { detail });
            if (TERMINAL_STATUSES.has(detail.status)) {
              // Drafts were just created or finalized, so the drafts bar is out of date.
              void draftsStore.load();
              return;
            }
            if (Date.now() >= deadline) {
              patchState(store, { error: POLL_TIMEOUT_MESSAGE });
              return;
            }
            await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
          }
        } catch (err: unknown) {
          if (run === pollRun)
            patchState(store, { error: toSafeErrorMessage(err, failureMessage) });
        } finally {
          if (run === pollRun) patchState(store, { polling: false, loading: false });
        }
      },

      reset(): void {
        pollRun++;
        patchState(store, initialState);
      },
    };
  }),
);
