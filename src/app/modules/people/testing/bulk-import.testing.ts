import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { Provider, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { NotificationService } from '../../../core/services/notification.service';
import {
  ImportCounts,
  ImportHierarchyNode,
  ImportRecord,
  ImportRecordList,
  ImportRevision,
  ImportRun,
} from '../models/bulk-import.model';
import { BulkImportRunStore } from '../state/bulk-import-run.store';

export const RUN_ID = '5b0c3f0e-1111-4222-8333-abcdefabcdef';
const AT = '2026-01-10T08:00:00Z';

export function aCounts(over: Partial<ImportCounts> = {}): ImportCounts {
  return {
    total: 0,
    ready: 0,
    unresolved: 0,
    existing: 0,
    onboarded: 0,
    waiting: 0,
    failed: 0,
    processing: 0,
    needsReview: 0,
    approved: 0,
    updated: 0,
    ...over,
  };
}

export function aRevision(over: Partial<ImportRevision> = {}): ImportRevision {
  return {
    revisionNumber: 1,
    uploadMode: 'initial',
    status: 'validated',
    fileName: 'team.xlsx',
    fileSizeBytes: 2048,
    fileFormat: 'xlsx',
    fileRowCount: 3,
    readyNewCount: 0,
    identicalCount: 0,
    differenceCount: 0,
    unresolvedCount: 0,
    createdEmployeeCount: 0,
    updatedEmployeeCount: 0,
    originalAvailable: true,
    uploadedByName: 'Hana Reed',
    uploadedAt: AT,
    ...over,
  };
}

export function aRun(over: Partial<ImportRun> = {}): ImportRun {
  const revisionNumber = over.revisionNumber ?? 1;
  return {
    id: RUN_ID,
    runNumber: 7,
    legalEntityId: 'company-1',
    fileName: 'team.xlsx',
    status: 'in_review',
    currentStep: 'validate',
    revisionNumber,
    editVersion: 4,
    counts: aCounts(),
    createdByName: 'Hana Reed',
    createdAt: AT,
    lastActivityAt: AT,
    completedAt: null,
    archivedAt: null,
    archivedByName: null,
    revisions: [aRevision({ revisionNumber })],
    orgProposals: [],
    issueGroups: {},
    ...over,
  };
}

export function aRecord(over: Partial<ImportRecord> = {}): ImportRecord {
  return {
    id: 'record-1',
    rowNumber: 1,
    name: 'Ada Lane',
    workEmail: 'ada@example.com',
    employeeNumber: 'E-1',
    status: 'ready',
    updateStatus: 'none',
    department: 'Engineering',
    position: 'Developer',
    manager: null,
    issues: [],
    errorMessage: null,
    employeeId: null,
    revisionNumber: 1,
    differenceCount: 0,
    onboardedAt: null,
    employeeUpdatedAt: null,
    lastActivityAt: AT,
    ...over,
  };
}

export function aRecordList(
  items: readonly ImportRecord[],
  total = items.length,
): ImportRecordList {
  return {
    items,
    total,
    page: 1,
    pageSize: 10,
    counts: aCounts({ total }),
    issueGroups: {},
    editVersion: 4,
  };
}

export function aNode(id: string, over: Partial<ImportHierarchyNode> = {}): ImportHierarchyNode {
  return {
    id,
    parentId: null,
    kind: 'new',
    recordId: id,
    employeeId: null,
    name: `Person ${id}`,
    position: null,
    department: null,
    workEmail: null,
    managerName: null,
    differenceCount: 0,
    needsReview: false,
    ...over,
  };
}

/** The import screens with a server the test answers for. */
export class ImportTestServer {
  readonly errors: string[] = [];
  readonly http: HttpTestingController;

  constructor(providers: readonly Provider[] = []) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        BulkImportRunStore,
        ...providers,
        {
          provide: NotificationService,
          useValue: {
            error: (text: string) => this.errors.push(text),
            success: () => undefined,
          },
        },
      ],
    });
    this.http = TestBed.inject(HttpTestingController);
  }

  /** The one waiting request to `path`, relative to the import ('' is the import itself). */
  request(method: string, path = ''): TestRequest {
    const url = `/onboarding/bulk-batches/${RUN_ID}${path ? `/${path}` : ''}`;
    return this.http.expectOne((r) => r.method === method && r.url.endsWith(url));
  }

  waiting(method: string, path: string): number {
    return this.http.match((r) => r.method === method && r.url.endsWith(`/${path}`)).length;
  }

  refuse(request: TestRequest, status: number, message: string): void {
    request.flush({ title: message, detail: message, status }, { status, statusText: 'Refused' });
  }

  async openRun(run: ImportRun = aRun()): Promise<BulkImportRunStore> {
    const store = TestBed.inject(BulkImportRunStore);
    const opened = store.open(run.id);
    this.request('GET').flush(run);
    await opened;
    return store;
  }

  async mount<T>(
    component: Type<T>,
    inputs: Record<string, unknown> = {},
  ): Promise<ComponentFixture<T>> {
    const fixture = TestBed.createComponent(component);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    await settle(fixture);
    return fixture;
  }

  /** Collects the paths the screen navigates to instead of going there. */
  recordNavigation(): string[] {
    const visited: string[] = [];
    TestBed.inject(Router).navigate = (path) => {
      visited.push(path.join('/'));
      return Promise.resolve(true);
    };
    return visited;
  }
}

/** Lets pending promises and effects finish and draws the result. */
export async function settle(fixture?: ComponentFixture<unknown>): Promise<void> {
  for (let i = 0; i < 4; i++) {
    fixture?.detectChanges();
    TestBed.tick();
    await new Promise((done) => setTimeout(done));
  }
  fixture?.detectChanges();
}

export function textOf(fixture: ComponentFixture<unknown>): string {
  return (fixture.nativeElement as HTMLElement).textContent.replace(/\s+/g, ' ');
}

/** The button with this test id, or inside the element that has it. */
export function buttonOf(fixture: ComponentFixture<unknown>, testId: string): HTMLButtonElement {
  const found = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
    `[data-testid="${testId}"]`,
  );
  const button = found instanceof HTMLButtonElement ? found : found?.querySelector('button');
  if (!button) throw new Error(`No button ${testId}`);
  return button;
}
