import { HttpClient, HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { toHttpParams } from '../../../shared/data-access/api-params';
import { SILENT_HTTP_ERRORS } from '../../../core/interceptors/error.interceptor';
import {
  ImportColumnMapping,
  ImportDateFormat,
  ImportDecision,
  ImportDifferencePerson,
  ImportDownload,
  ImportEvent,
  ImportFieldOptions,
  ImportFileFormat,
  ImportHierarchy,
  ImportIssueGroup,
  ImportJob,
  ImportMapping,
  ImportMappingTemplate,
  ImportOption,
  ImportOptions,
  ImportOrgChange,
  ImportPreflight,
  ImportRecordDetail,
  ImportRecordFilter,
  ImportRecordList,
  ImportRun,
  ImportRunList,
  ImportRunRef,
  ImportStep,
  ImportTab,
} from '../models/bulk-import.model';

export interface ImportListQuery {
  readonly legalEntityId: string;
  readonly tab: ImportTab;
  readonly search?: string;
  readonly status?: string;
  readonly createdFrom?: string;
  readonly page: number;
  readonly pageSize: number;
}

export interface ImportRecordQuery {
  readonly status?: ImportRecordFilter;
  readonly search?: string;
  readonly issueGroup?: ImportIssueGroup | '';
  readonly currentRevisionOnly?: boolean;
  readonly page: number;
  readonly pageSize: number;
}

export interface CorrectedFileOptions {
  readonly reuseMapping: boolean;
  /** Empty keeps the formats of the previous file. */
  readonly dateFormat: ImportDateFormat | '';
  readonly detectDifferences: boolean;
}

/** The import screens show what went wrong themselves, so the global error message stays quiet. */
const quiet = (): HttpContext => new HttpContext().set(SILENT_HTTP_ERRORS, true);

/**
 * Targets HRMS-Backend-v1 BulkOnboardingController (api/v1/onboarding/bulk-batches).
 * `version` is the run's editVersion: the server refuses a change made from an outdated view.
 */
@Injectable({ providedIn: 'root' })
export class BulkImportApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/onboarding/bulk-batches`;

  list(query: ImportListQuery): Observable<ImportRunList> {
    return this.http.get<ImportRunList>(this.baseUrl, {
      params: toHttpParams({ ...query }),
      context: quiet(),
    });
  }

  get(runId: string): Observable<ImportRun> {
    return this.http.get<ImportRun>(this.url(runId), { context: quiet() });
  }

  upload(legalEntityId: string, file: File): Observable<ImportRunRef> {
    return this.http.post<ImportRunRef>(this.baseUrl, toForm({ file, legalEntityId }), {
      headers: onceOnly(),
      context: quiet(),
    });
  }

  /** Without a file, reads the stored one again from another sheet or header row. */
  replaceSource(
    runId: string,
    source: { readonly file?: File; readonly sheetName?: string; readonly headerRow?: number },
    version: number,
  ): Observable<ImportRunRef> {
    return this.http.put<ImportRunRef>(
      this.url(runId, 'source'),
      toForm({ ...source, expectedVersion: version }),
      { context: quiet() },
    );
  }

  uploadRevision(
    runId: string,
    file: File,
    options: CorrectedFileOptions,
    version: number,
  ): Observable<ImportRunRef> {
    return this.http.post<ImportRunRef>(
      this.url(runId, 'revisions'),
      toForm({ file, ...options, expectedVersion: version }),
      { headers: onceOnly(), context: quiet() },
    );
  }

  setStep(runId: string, step: ImportStep): Observable<ImportRunRef> {
    return this.http.put<ImportRunRef>(this.url(runId, 'step'), { step }, { context: quiet() });
  }

  mapping(runId: string): Observable<ImportMapping> {
    return this.http.get<ImportMapping>(this.url(runId, 'mapping'), { context: quiet() });
  }

  saveMapping(
    runId: string,
    mapping: readonly ImportColumnMapping[],
    options: ImportOptions,
    validate: boolean,
    version: number,
  ): Observable<ImportRunRef> {
    return this.http.put<ImportRunRef>(
      this.url(runId, 'mapping'),
      {
        mapping,
        options,
        validate,
        expectedVersion: version,
      },
      { context: quiet() },
    );
  }

  mappingTemplates(legalEntityId: string): Observable<readonly ImportMappingTemplate[]> {
    return this.http.get<readonly ImportMappingTemplate[]>(`${this.baseUrl}/mapping-templates`, {
      params: toHttpParams({ legalEntityId }),
    });
  }

  saveMappingTemplate(
    runId: string,
    name: string,
    mapping: readonly ImportColumnMapping[],
    options: ImportOptions,
    replace: boolean,
  ): Observable<unknown> {
    return this.http.post(
      this.url(runId, 'mapping-templates'),
      { name, mapping, options, replace },
      { context: quiet() },
    );
  }

  deleteMappingTemplate(templateId: string, legalEntityId: string): Observable<unknown> {
    return this.http.delete(this.url('mapping-templates', templateId), {
      params: toHttpParams({ legalEntityId }),
    });
  }

  records(runId: string, query: ImportRecordQuery): Observable<ImportRecordList> {
    return this.http.get<ImportRecordList>(this.url(runId, 'records'), {
      params: toHttpParams({ ...query }),
      context: quiet(),
    });
  }

  record(runId: string, recordId: string): Observable<ImportRecordDetail> {
    return this.http.get<ImportRecordDetail>(this.url(runId, 'records', recordId), {
      context: quiet(),
    });
  }

  editRecords(
    runId: string,
    recordIds: readonly string[],
    changes: Readonly<Record<string, string | null>>,
    version: number,
  ): Observable<ImportRunRef> {
    return this.http.patch<ImportRunRef>(
      this.url(runId, 'records'),
      { recordIds, changes, expectedVersion: version },
      { context: quiet() },
    );
  }

  /** Says an unmatched row is an earlier person, or (null) somebody new. */
  linkRecord(
    runId: string,
    recordId: string,
    sameAsRecordId: string | null,
    version: number,
  ): Observable<ImportRunRef> {
    return this.http.post<ImportRunRef>(
      this.url(runId, 'records', recordId, 'link'),
      { sameAsRecordId, expectedVersion: version },
      { context: quiet() },
    );
  }

  options(runId: string): Observable<ImportFieldOptions> {
    return this.http.get<ImportFieldOptions>(this.url(runId, 'options'), { context: quiet() });
  }

  managers(runId: string, search: string): Observable<readonly ImportOption[]> {
    return this.http.get<readonly ImportOption[]>(this.url(runId, 'managers'), {
      params: toHttpParams({ search }),
      context: quiet(),
    });
  }

  stageOrgChange(
    runId: string,
    change: ImportOrgChange,
    version: number,
  ): Observable<ImportRunRef> {
    return this.http.post<ImportRunRef>(
      this.url(runId, 'org-changes'),
      { ...change, expectedVersion: version },
      { context: quiet() },
    );
  }

  removeOrgChange(runId: string, proposalId: string, version: number): Observable<ImportRunRef> {
    return this.http.delete<ImportRunRef>(this.url(runId, 'org-changes', proposalId), {
      params: toHttpParams({ expectedVersion: version }),
      context: quiet(),
    });
  }

  hierarchy(runId: string): Observable<ImportHierarchy> {
    return this.http.get<ImportHierarchy>(this.url(runId, 'hierarchy'), { context: quiet() });
  }

  differences(runId: string): Observable<readonly ImportDifferencePerson[]> {
    return this.http.get<readonly ImportDifferencePerson[]>(this.url(runId, 'differences'), {
      context: quiet(),
    });
  }

  decide(
    runId: string,
    decisions: readonly ImportDecision[],
    version: number,
  ): Observable<ImportRunRef> {
    return this.http.post<ImportRunRef>(
      this.url(runId, 'decisions'),
      {
        decisions,
        expectedVersion: version,
      },
      { context: quiet() },
    );
  }

  preflight(runId: string, version: number): Observable<ImportPreflight> {
    return this.http.post<ImportPreflight>(
      this.url(runId, 'preflight'),
      { expectedVersion: version },
      { context: quiet() },
    );
  }

  /** The plan can be confirmed once: pressing Confirm twice returns the same job. */
  finalize(
    runId: string,
    planId: string,
    acknowledgeCreates: boolean,
    acknowledgeUpdates: boolean,
  ): Observable<{ readonly jobId: string }> {
    return this.http.post<{ readonly jobId: string }>(
      this.url(runId, 'finalize'),
      { planId, acknowledgeCreates, acknowledgeUpdates },
      { context: quiet() },
    );
  }

  job(runId: string): Observable<ImportJob> {
    return this.http.get<ImportJob>(this.url(runId, 'job'), { context: quiet() });
  }

  history(runId: string): Observable<readonly ImportEvent[]> {
    return this.http.get<readonly ImportEvent[]>(this.url(runId, 'history'), { context: quiet() });
  }

  archive(runId: string, acknowledgeUnresolved: boolean): Observable<ImportRunRef> {
    return this.http.post<ImportRunRef>(
      this.url(runId, 'archive'),
      { acknowledgeUnresolved },
      { context: quiet() },
    );
  }

  restore(runId: string): Observable<ImportRunRef> {
    return this.http.post<ImportRunRef>(this.url(runId, 'restore'), {}, { context: quiet() });
  }

  template(format: ImportFileFormat): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/template`, {
      params: toHttpParams({ format }),
      responseType: 'blob',
    });
  }

  download(
    runId: string,
    kind: ImportDownload,
    options: { readonly revision?: number; readonly format?: ImportFileFormat } = {},
  ): Observable<Blob> {
    return this.http.get(this.url(runId, 'downloads', kind), {
      params: toHttpParams({ ...options }),
      responseType: 'blob',
    });
  }

  private url(...parts: readonly string[]): string {
    return [this.baseUrl, ...parts.map(encodeURIComponent)].join('/');
  }
}

function onceOnly(): Record<string, string> {
  return { 'Idempotency-Key': crypto.randomUUID() };
}

function toForm(values: Record<string, unknown>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === null || value === '') continue;
    if (value instanceof File) form.append(key, value, value.name);
    else form.append(key, String(value));
  }
  return form;
}
