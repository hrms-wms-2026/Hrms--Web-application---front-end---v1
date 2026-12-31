import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import {
  BulkOnboardingStore,
  POLL_TIMEOUT_MESSAGE,
  POLL_TIMEOUT_MS,
} from './bulk-onboarding.store';
import { DraftsStore } from '../../../shared/state/drafts.store';
import { BulkOnboardingApiService } from '../data-access/bulk-onboarding-api.service';
import { BulkOnboardingBatchResponse } from '../models/bulk-onboarding.model';

describe('BulkOnboardingStore', () => {
  let store: InstanceType<typeof BulkOnboardingStore>;
  let apiMock: {
    upload: ReturnType<typeof vi.fn>;
    preview: ReturnType<typeof vi.fn>;
    validate: ReturnType<typeof vi.fn>;
    requestCreateDrafts: ReturnType<typeof vi.fn>;
    getBatch: ReturnType<typeof vi.fn>;
    requestFinalize: ReturnType<typeof vi.fn>;
  };

  const draftsStoreMock = { load: vi.fn(async () => {}) };

  const emptyFilePayload = {
    file: new File([], 'x.csv'),
    legalEntityId: 'le-1',
    defaultWorkModeId: null,
    defaultEmploymentType: null,
    defaultChecklistTemplateId: null,
  };

  const mappingPendingBatch: BulkOnboardingBatchResponse = {
    id: 'batch-1',
    status: 'mapping_pending',
    totalRows: 2,
    validRows: null,
    invalidRows: null,
    detectedColumns: ['Email'],
    suggestedMapping: { workEmail: 'Email' },
  };

  beforeEach(() => {
    draftsStoreMock.load.mockClear();
    apiMock = {
      upload: vi.fn(),
      preview: vi.fn().mockReturnValue(of(null)),
      validate: vi.fn(),
      requestCreateDrafts: vi.fn(),
      getBatch: vi.fn(),
      requestFinalize: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        BulkOnboardingStore,
        { provide: BulkOnboardingApiService, useValue: apiMock },
        { provide: DraftsStore, useValue: draftsStoreMock },
      ],
    });
    store = TestBed.inject(BulkOnboardingStore);
  });

  it('upload() success stores the batch and suggested mapping', async () => {
    apiMock.upload.mockReturnValue(of(mappingPendingBatch));

    await store.upload(emptyFilePayload);

    expect(store.batch()?.id).toBe('batch-1');
    expect(store.mapping().workEmail).toBe('Email');
    expect(store.loading()).toBe(false);
  });

  it('upload() failure sets error and does not set a batch', async () => {
    apiMock.upload.mockReturnValue(throwError(() => new Error('too many rows')));

    await store.upload(emptyFilePayload);

    expect(store.batch()).toBeNull();
    expect(store.error()).toContain('too many rows');
  });

  it('validate() stores per-row results and valid/invalid counts', async () => {
    apiMock.upload.mockReturnValue(of(mappingPendingBatch));
    await store.upload(emptyFilePayload);

    apiMock.validate.mockReturnValue(
      of({
        validRows: 1,
        invalidRows: 1,
        rows: [
          { rowNumber: 1, status: 'valid', errorMessage: null },
          { rowNumber: 2, status: 'invalid', errorMessage: 'Last name is required.' },
        ],
      }),
    );

    await store.validate();

    expect(store.validationResult()?.invalidRows).toBe(1);
  });

  it('upload() loads the row 1 preview for the suggested mapping right away', async () => {
    apiMock.upload.mockReturnValue(of(mappingPendingBatch));
    apiMock.preview.mockReturnValue(of({ rowNumber: 1, workEmail: 'jane@example.com' }));

    await store.upload(emptyFilePayload);

    expect(apiMock.preview).toHaveBeenCalledWith('batch-1', { workEmail: 'Email' });
    expect(store.preview()?.workEmail).toBe('jane@example.com');
  });

  describe('background jobs', () => {
    const detail = (status: string) => ({ ...mappingPendingBatch, status, rows: [] });

    beforeEach(async () => {
      vi.useFakeTimers();
      apiMock.upload.mockReturnValue(of(mappingPendingBatch));
      await store.upload(emptyFilePayload);
    });

    afterEach(() => vi.useRealTimers());

    it('createDrafts() returns true once accepted and stops polling at a terminal status', async () => {
      apiMock.requestCreateDrafts.mockReturnValue(of(mappingPendingBatch));
      apiMock.getBatch
        .mockReturnValueOnce(of(detail('draft_creation_pending')))
        .mockReturnValueOnce(of(detail('drafts_created')));

      expect(await store.createDrafts()).toBe(true);
      expect(store.polling()).toBe(true);

      await vi.advanceTimersByTimeAsync(2000);

      expect(store.detail()?.status).toBe('drafts_created');
      expect(draftsStoreMock.load).toHaveBeenCalledTimes(1);
      expect(store.polling()).toBe(false);
      expect(store.loading()).toBe(false);
    });

    it('createDrafts() returns false and does not poll when the request is rejected', async () => {
      apiMock.requestCreateDrafts.mockReturnValue(throwError(() => new Error('nope')));

      expect(await store.createDrafts()).toBe(false);
      expect(apiMock.getBatch).not.toHaveBeenCalled();
      expect(store.polling()).toBe(false);
      expect(store.error()).toContain('nope');
    });

    it('a failed status check clears the spinner and shows an error', async () => {
      apiMock.requestCreateDrafts.mockReturnValue(of(mappingPendingBatch));
      apiMock.getBatch.mockReturnValue(throwError(() => new Error('network down')));

      await store.createDrafts();
      await vi.advanceTimersByTimeAsync(0);

      expect(store.polling()).toBe(false);
      expect(store.loading()).toBe(false);
      expect(store.error()).toContain('network down');
    });

    it('stops polling with a message once the timeout passes', async () => {
      apiMock.requestFinalize.mockReturnValue(of(mappingPendingBatch));
      apiMock.getBatch.mockReturnValue(of(detail('finalize_pending')));
      store.toggleRowSelection('draft-1');

      await store.finalizeSelected();
      await vi.advanceTimersByTimeAsync(POLL_TIMEOUT_MS + 2000);

      expect(store.polling()).toBe(false);
      expect(store.error()).toBe(POLL_TIMEOUT_MESSAGE);
      const callsAtTimeout = apiMock.getBatch.mock.calls.length;
      await vi.advanceTimersByTimeAsync(10_000);
      expect(apiMock.getBatch.mock.calls.length).toBe(callsAtTimeout);
    });

    it('reset() stops a running poll', async () => {
      apiMock.requestCreateDrafts.mockReturnValue(of(mappingPendingBatch));
      apiMock.getBatch.mockReturnValue(of(detail('draft_creation_pending')));

      await store.createDrafts();
      await vi.advanceTimersByTimeAsync(0);
      store.reset();
      const callsAtReset = apiMock.getBatch.mock.calls.length;
      await vi.advanceTimersByTimeAsync(10_000);

      expect(apiMock.getBatch.mock.calls.length).toBe(callsAtReset);
      expect(store.detail()).toBeNull();
      expect(store.polling()).toBe(false);
    });
  });

  it('toggleRowSelection() adds and removes a draft id from the selection set', () => {
    store.toggleRowSelection('draft-1');
    expect(store.selectedDraftIds()).toContain('draft-1');

    store.toggleRowSelection('draft-1');
    expect(store.selectedDraftIds()).not.toContain('draft-1');
  });
});
