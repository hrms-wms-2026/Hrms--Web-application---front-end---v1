import { Signal, computed, effect, inject, linkedSignal, signal } from '@angular/core';
import { toApiError } from '../../../core/errors/api-error';
import { loadResource } from '../../../shared/utils/load-resource';
import { BulkImportApiService } from '../data-access/bulk-import-api.service';
import {
  ImportIssueGroup,
  ImportRecordFilter,
  ImportRecordList,
} from '../models/bulk-import.model';
import { BulkImportRunStore } from './bulk-import-run.store';

/** The paged people of the open import, reloaded whenever the import changes. Call in an injection context. */
export function importRecordList(options: {
  readonly filter: Signal<ImportRecordFilter>;
  readonly issueGroup?: Signal<ImportIssueGroup | ''>;
  readonly currentRevisionOnly?: boolean;
  readonly pageSize?: number;
}) {
  const api = inject(BulkImportApiService);
  const store = inject(BulkImportRunStore);
  const pageSize = options.pageSize ?? 10;
  const search = signal('');
  const issueGroup = options.issueGroup ?? signal<ImportIssueGroup | ''>('');
  // Another filter or search starts at its first page.
  const page = linkedSignal({
    source: () => ({ filter: options.filter(), search: search(), group: issueGroup() }),
    computation: () => 1,
  });
  const resource = loadResource({
    params: () => {
      const runId = store.run()?.id;
      if (!runId) return undefined;
      return {
        runId,
        change: store.changes(),
        query: {
          status: options.filter(),
          search: search(),
          issueGroup: issueGroup(),
          currentRevisionOnly: options.currentRevisionOnly,
          page: page(),
          pageSize,
        },
      };
    },
    stream: ({ params }) => api.records(params.runId, params.query),
  });
  const data = signal<ImportRecordList | null>(null);
  effect(() => {
    if (!resource.hasValue()) return;
    const value = resource.value();
    data.set(value);
    // Resolving the last person of the last page leaves it empty.
    if (value.items.length === 0 && value.total > 0 && page() > 1) page.set(1);
  });
  return {
    page,
    pageSize,
    search,
    /** The last answer stays on screen while the next one loads. */
    data: data.asReadonly(),
    rows: computed(() => data()?.items ?? []),
    total: computed(() => data()?.total ?? 0),
    loading: computed(() => data() === null && !resource.error()),
    error: computed(() =>
      resource.error() && data() === null
        ? toApiError(resource.error(), 'The employees could not be loaded.').message
        : null,
    ),
    reload: (): void => {
      resource.reload();
    },
  };
}
