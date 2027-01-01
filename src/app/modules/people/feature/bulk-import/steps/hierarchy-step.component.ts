import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { toApiError } from '../../../../../core/errors/api-error';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import {
  DataTableCellDirective,
  DataTableColumn,
  DataTableComponent,
} from '../../../../../shared/ui/data-table/data-table.component';
import { EmptyStateComponent } from '../../../../../shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state/error-state.component';
import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { KpiTile, KpiTilesComponent } from '../../../../../shared/ui/kpi-tiles/kpi-tiles.component';
import { ListPagerComponent } from '../../../../../shared/ui/list-pager/list-pager.component';
import { LoaderComponent } from '../../../../../shared/ui/loader/loader.component';
import { PanZoomCanvasComponent } from '../../../../../shared/ui/pan-zoom-canvas/pan-zoom-canvas.component';
import { TidyTreeComponent } from '../../../../../shared/ui/tidy-tree/tidy-tree.component';
import {
  ViewModeOption,
  ViewModeToggleComponent,
} from '../../../../../shared/ui/view-mode-toggle/view-mode-toggle.component';
import { loadResource } from '../../../../../shared/utils/load-resource';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import {
  ImportChip,
  ImportHierarchy,
  ImportHierarchyNode,
  ImportOrgProposal,
  plural,
} from '../../../models/bulk-import.model';
import { BulkImportRunStore } from '../../../state/bulk-import-run.store';
import { ImportPageComponent } from '../../../ui/bulk-import/import-page.component';
import {
  ImportChipComponent,
  ImportIdentityComponent,
  ImportNoticeComponent,
  ImportSearchComponent,
} from '../../../ui/bulk-import/import-parts.component';
import { IMPORT_TREE_ROOT, ImportTreeCard, importTree } from '../../../utils/bulk-import-tree';
import { ConfirmImportModalComponent } from '../modals/confirm-import-modal.component';
import { RecordDialogComponent, RecordDialogMode } from '../modals/record-dialog.component';

const TABLE_PAGE = 15;
const KIND_CHIPS: Record<ImportHierarchyNode['kind'], ImportChip> = {
  new: { label: 'New', tone: 'accent' },
  updated: { label: 'Changed', tone: 'warning' },
  existing: { label: 'Existing', tone: 'neutral' },
};

/** Step 4: the organization as it will look, before anything is applied. */
@Component({
  selector: 'app-hierarchy-step',
  standalone: true,
  imports: [
    ButtonComponent,
    ConfirmImportModalComponent,
    DataTableCellDirective,
    DataTableComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    IconComponent,
    ImportChipComponent,
    ImportIdentityComponent,
    ImportNoticeComponent,
    ImportPageComponent,
    ImportSearchComponent,
    KpiTilesComponent,
    ListPagerComponent,
    LoaderComponent,
    PanZoomCanvasComponent,
    RecordDialogComponent,
    TidyTreeComponent,
    ViewModeToggleComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-import-page
      icon="hierarchy"
      heading="Review projected hierarchy"
      subtitle="Check where everybody will report before anything is applied."
      step="hierarchy"
      [run]="store.run()"
      [footer]="true"
    >
      <ng-container importActions>
        <app-import-search (searched)="search($event)" />
        <app-view-mode-toggle [modes]="modes" [value]="view()" (valueChange)="view.set($event)" />
      </ng-container>

      <app-kpi-tiles class="flush" ariaLabel="Import totals" [tiles]="tiles()" />

      @if (data(); as loaded) {
        @if (loaded.unresolvedCount > 0) {
          <app-import-notice tone="warning">
            {{ plural(loaded.unresolvedCount, 'unresolved employee') }} kept separately; not part of
            this hierarchy.
            <button noticeAction type="button" class="link-btn" (click)="go('validate')">
              View unresolved
            </button>
          </app-import-notice>
        }
        @if (loaded.needsReviewCount > 0) {
          <app-import-notice tone="warning">
            {{ plural(loaded.needsReviewCount, 'employee needs', 'employees need') }} a decision
            about changed details.
            <button noticeAction type="button" class="link-btn" (click)="go('changes')">
              Review changes
            </button>
          </app-import-notice>
        }
        @if (!loaded.nodes.length) {
          <app-empty-state
            title="Nobody to show yet"
            description="Resolve at least one employee to see where they will report."
          />
        } @else {
          <div class="toolbar">
            <app-import-chip [chip]="chips.existing" />
            <app-import-chip [chip]="chips.new" />
            <app-import-chip [chip]="chips.updated" />
            <span class="spacer"></span>
            @if (view() === 'tree') {
              <button type="button" class="link-btn" (click)="toggleAll()">
                <app-icon name="expand" [size]="14" />{{
                  expanded() === 'all' ? 'Collapse' : 'Expand all'
                }}
              </button>
            }
          </div>
          <div class="stage" [class.stage--open]="selected()">
            @if (view() === 'tree') {
              <app-pan-zoom-canvas
                class="canvas"
                label="Projected hierarchy"
                cardSelector=".node"
                [initialZoom]="0.85"
                [minZoom]="0.6"
              >
                <app-tidy-tree
                  label="Projected hierarchy"
                  [root]="root"
                  [childrenOf]="childrenOf()"
                  [keyOf]="keyOf"
                  [nodeWidth]="216"
                  [nodeHeight]="84"
                  [siblingGap]="20"
                >
                  <ng-template let-card>
                    @if (card.person; as person) {
                      <button
                        type="button"
                        class="node"
                        [attr.data-kind]="person.kind"
                        [attr.data-node]="person.id"
                        [class.node--on]="person.id === selectedId()"
                        [attr.aria-pressed]="person.id === selectedId()"
                        (click)="selectedId.set(person.id)"
                      >
                        <app-import-identity
                          [name]="person.name"
                          [detail]="person.position || 'No position'"
                        />
                        @if (person.kind !== 'existing') {
                          <app-import-chip [chip]="chipOf(person)" />
                        }
                      </button>
                    } @else if (card.foldedUnder) {
                      <button
                        type="button"
                        class="node node--more"
                        (click)="unfold(card.foldedUnder)"
                      >
                        + {{ card.foldedCount }} more
                      </button>
                    } @else {
                      <div class="node node--root">Company</div>
                    }
                  </ng-template>
                </app-tidy-tree>
              </app-pan-zoom-canvas>
            } @else {
              <div class="table">
                <app-data-table
                  caption="Projected hierarchy"
                  minWidth="720px"
                  emptyMessage="No employees match"
                  [columns]="columns"
                  [rows]="tableRows()"
                  [trackBy]="trackById"
                  [rowClickable]="true"
                  [activeRowId]="selectedId()"
                  (rowClicked)="selectedId.set($any($event).id)"
                >
                  <ng-template appDataTableCell="employee" let-row
                    ><app-import-identity [name]="row.name" [detail]="row.workEmail || ''"
                  /></ng-template>
                  <ng-template appDataTableCell="department" let-row>{{
                    row.department || '—'
                  }}</ng-template>
                  <ng-template appDataTableCell="position" let-row>{{
                    row.position || '—'
                  }}</ng-template>
                  <ng-template appDataTableCell="manager" let-row>{{
                    row.managerName || '—'
                  }}</ng-template>
                  <ng-template appDataTableCell="kind" let-row
                    ><app-import-chip [chip]="chipOf(row)"
                  /></ng-template>
                </app-data-table>
                <app-list-pager
                  noun="employees"
                  [page]="page()"
                  [pageSize]="tablePage"
                  [total]="matches().length"
                  (pageChanged)="page.set($event)"
                />
              </div>
            }
            @if (selected(); as person) {
              <aside class="card inspector" aria-label="Employee">
                <div class="toolbar">
                  <app-import-chip [chip]="chips[person.kind]" />
                  <span class="spacer"></span>
                  <button
                    type="button"
                    class="kebab"
                    aria-label="Close"
                    (click)="selectedId.set('')"
                  >
                    <app-icon name="x" [size]="15" />
                  </button>
                </div>
                <app-import-identity [name]="person.name" [detail]="person.workEmail || ''" />
                <dl>
                  <dt>Department</dt>
                  <dd>{{ person.department || '—' }}</dd>
                  <dt>Position</dt>
                  <dd>{{ person.position || '—' }}</dd>
                  <dt>Reporting manager</dt>
                  <dd>{{ person.managerName || '—' }}</dd>
                  @if (person.differenceCount) {
                    <dt>Proposed changes</dt>
                    <dd>{{ plural(person.differenceCount, 'field') }}</dd>
                  }
                </dl>
                @if (person.recordId) {
                  <app-button
                    size="sm"
                    data-testid="edit-employee"
                    (pressed)="edit(person.recordId, 'edit')"
                  >
                    <span class="with-icon"><app-icon name="edit" [size]="14" />Edit employee</span>
                  </app-button>
                  <app-button
                    variant="secondary"
                    size="sm"
                    (pressed)="edit(person.recordId, 'view')"
                    >Details</app-button
                  >
                } @else {
                  <p class="small">Already in Crownus and not part of this import.</p>
                }
              </aside>
            }
          </div>
        }
        @if (proposals().length) {
          <section class="card" aria-label="Proposed organization changes">
            <h2>Proposed organization changes</h2>
            <ul class="proposals">
              @for (proposal of proposals(); track proposal.id) {
                <li>
                  <span>{{ describe(proposal) }}</span>
                  @if (proposal.errorMessage) {
                    <span class="failed">{{ proposal.errorMessage }}</span>
                  }
                  <span class="spacer"></span>
                  <button
                    type="button"
                    class="link-btn"
                    [attr.aria-label]="'Remove ' + describe(proposal)"
                    [disabled]="store.busy()"
                    (click)="removeProposal(proposal)"
                  >
                    Remove
                  </button>
                </li>
              }
            </ul>
          </section>
        }
      } @else if (source.error()) {
        <app-error-state [message]="loadError()" [retryable]="true" (retry)="source.reload()" />
      } @else {
        <app-loader label="Loading hierarchy" />
      }

      <ng-container importFooter>
        <button type="button" class="link-btn" (click)="go('validate')">
          <app-icon name="chevron-left" [size]="15" />Back
        </button>
        <span class="hint">{{ footerHint() }}</span>
        <span class="spacer"></span>
        <app-button
          data-testid="open-confirm"
          [disabled]="!canConfirm()"
          (pressed)="confirming.set(true)"
        >
          <span class="with-icon"
            >{{ confirmLabel() }}<app-icon name="arrow-right" [size]="15"
          /></span>
        </app-button>
      </ng-container>
    </app-import-page>

    @if (opened(); as target) {
      <app-record-dialog [recordId]="target.id" [mode]="target.mode" (closed)="opened.set(null)" />
    }
    @if (confirming()) {
      <app-confirm-import-modal (closed)="confirming.set(false)" (confirmed)="onConfirmed()" />
    }
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    .proposals {
      margin: 0.5rem 0 0;
      padding: 0;
      font-size: 0.8125rem;
      list-style: none;
    }
    .proposals li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.6rem;
      padding: 0.25rem 0;
    }
    .failed {
      color: var(--color-danger-text);
    }
    .stage {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-items: start;
      gap: 1rem;
    }
    .stage--open {
      grid-template-columns: minmax(0, 1fr) 17rem;
    }
    .canvas {
      display: block;
      height: 32rem;
      overflow: hidden;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-content);
    }
    .table {
      min-width: 0;
    }
    .node {
      display: flex;
      width: 100%;
      height: 100%;
      flex-direction: column;
      align-items: flex-start;
      justify-content: center;
      gap: 0.3rem;
      padding: 0.5rem 0.65rem;
      border: 1px solid var(--color-border);
      border-radius: 10px;
      background: var(--color-surface);
      color: var(--color-text-primary);
      font: inherit;
      text-align: left;
    }
    .node app-import-identity {
      width: 100%;
    }
    button.node {
      cursor: pointer;
    }
    button.node:focus-visible {
      outline: 2px solid var(--color-focus-ring);
    }
    .node[data-kind='new'] {
      border-color: var(--color-accent);
      background: color-mix(in srgb, var(--color-accent) 6%, var(--color-surface));
    }
    .node[data-kind='updated'] {
      border-color: var(--color-warning);
      background: color-mix(in srgb, var(--color-warning) 7%, var(--color-surface));
    }
    .node--on {
      box-shadow: 0 0 0 2px var(--color-accent);
    }
    .node--more,
    .node--root {
      align-items: center;
      border-style: dashed;
      font-size: 0.8125rem;
      font-weight: 600;
    }
    .inspector {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }
    .inspector dl {
      margin: 0;
      font-size: 0.8125rem;
    }
    .inspector dt {
      color: var(--color-text-secondary);
      font-size: 0.75rem;
    }
    .inspector dd {
      margin: 0.1rem 0 0.65rem;
      overflow-wrap: anywhere;
      font-weight: 500;
    }
    @media (max-width: 1000px) {
      .stage--open {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class HierarchyStepComponent {
  private readonly api = inject(BulkImportApiService);
  private readonly router = inject(Router);
  protected readonly store = inject(BulkImportRunStore);

  protected readonly plural = plural;
  protected readonly chips = KIND_CHIPS;
  protected readonly tablePage = TABLE_PAGE;
  protected readonly modes: readonly ViewModeOption[] = [
    { value: 'tree', label: 'Hierarchy', icon: 'tree' },
    { value: 'table', label: 'Table', icon: 'table' },
  ];
  protected readonly view = signal('tree');
  protected readonly text = signal('');
  protected readonly page = signal(1);
  protected readonly selectedId = signal('');
  protected readonly expanded = signal<ReadonlySet<string> | 'all'>(new Set());
  protected readonly opened = signal<{
    readonly id: string;
    readonly mode: RecordDialogMode;
  } | null>(null);
  protected readonly confirming = signal(false);
  private readonly canvas = viewChild(PanZoomCanvasComponent);

  protected readonly source = loadResource({
    params: () => {
      const run = this.store.run();
      return run ? { id: run.id, change: this.store.changes() } : undefined;
    },
    stream: ({ params }) => this.api.hierarchy(params.id),
  });
  protected readonly data = signal<ImportHierarchy | null>(null);
  protected readonly loadError = computed(
    () => toApiError(this.source.error(), 'The hierarchy could not be loaded.').message,
  );
  /** What confirming would do. It includes people who failed or waited before and are tried again. */
  private readonly totals = computed(() => {
    const data = this.data();
    const { ready, approved, unresolved } = this.store.run()!.counts;
    return data
      ? { ready: data.newCount, approved: data.updateCount, unresolved: data.unresolvedCount }
      : { ready, approved, unresolved };
  });
  protected readonly proposals = computed(() =>
    this.store.run()!.orgProposals.filter((p) => p.status === 'staged' || p.status === 'failed'),
  );
  protected readonly tiles = computed<readonly KpiTile[]>(() => {
    const { ready, approved, unresolved: kept } = this.totals();
    const revision = this.store.revision();
    const unresolved: KpiTile = {
      label: 'Unresolved',
      value: kept,
      tone: kept ? 'warning' : 'neutral',
    };
    return this.store.corrected()
      ? [
          { label: 'New employees', value: ready, tone: 'success' },
          { label: 'Approved updates', value: approved, tone: 'accent' },
          { label: 'Unchanged', value: revision?.identicalCount ?? 0 },
          unresolved,
        ]
      : [
          { label: 'Ready to onboard', value: ready, tone: 'success' },
          { label: 'Existing updates', value: approved },
          unresolved,
        ];
  });

  // ── Tree ────────────────────────────────────────────────────────────────
  protected readonly root: ImportTreeCard = {
    id: IMPORT_TREE_ROOT,
    person: null,
    foldedUnder: null,
    foldedCount: 0,
  };
  private readonly tree = computed(() => importTree(this.data()?.nodes ?? [], this.expanded()));
  protected readonly childrenOf = computed(() => {
    const tree = this.tree();
    return (card: ImportTreeCard): readonly ImportTreeCard[] => tree.get(card.id) ?? [];
  });
  protected readonly keyOf = (card: ImportTreeCard): string => card.id;
  protected readonly selected = computed(
    () => this.data()?.nodes.find((n) => n.id === this.selectedId()) ?? null,
  );

  // ── Table ───────────────────────────────────────────────────────────────
  protected readonly matches = computed(() => {
    const text = this.text().toLowerCase();
    const order = { updated: 0, new: 1, existing: 2 };
    return (this.data()?.nodes ?? [])
      .filter(
        (n) =>
          !text ||
          `${n.name} ${n.workEmail ?? ''} ${n.position ?? ''} ${n.department ?? ''}`
            .toLowerCase()
            .includes(text),
      )
      .sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
  });
  protected readonly tableRows = computed(() =>
    this.matches().slice((this.page() - 1) * TABLE_PAGE, this.page() * TABLE_PAGE),
  );
  protected readonly columns: readonly DataTableColumn[] = [
    { key: 'employee', label: 'Employee', width: '260px' },
    { key: 'department', label: 'Department' },
    { key: 'position', label: 'Position' },
    { key: 'manager', label: 'Reporting manager' },
    { key: 'kind', label: 'Status' },
  ];
  protected readonly trackById = (row: ImportHierarchyNode): string => row.id;

  // ── Footer ──────────────────────────────────────────────────────────────
  protected readonly canConfirm = computed(() => {
    const data = this.data();
    if (!data || data.needsReviewCount > 0 || this.store.busy()) return false;
    return data.newCount + data.updateCount > 0;
  });
  protected readonly footerHint = computed(() => {
    const review = this.data()?.needsReviewCount ?? 0;
    if (review)
      return `${plural(review, 'employee requires', 'employees require')} a decision first`;
    const { ready, unresolved } = this.totals();
    return `${ready} ready · ${unresolved} kept in this import`;
  });
  protected readonly confirmLabel = computed(() => {
    const { ready, approved } = this.totals();
    if (this.store.corrected() && approved)
      return `Confirm ${ready} new & ${plural(approved, 'update')}`;
    return 'Confirm onboarding';
  });

  constructor() {
    effect(() => {
      if (!this.source.hasValue()) return;
      const first = untracked(this.data) === null;
      this.data.set(this.source.value());
      if (first) setTimeout(() => this.canvas()?.fit());
    });
  }

  protected chipOf(row: ImportHierarchyNode): ImportChip {
    return KIND_CHIPS[row.kind];
  }

  protected search(text: string): void {
    this.text.set(text);
    this.page.set(1);
    const match = text ? this.matches().at(0) : undefined;
    if (!match) return;
    this.selectedId.set(match.id);
    if (this.view() !== 'tree') return;
    // The person may be folded away under a large team.
    if (match.parentId) this.unfold(match.parentId);
    setTimeout(() => this.canvas()?.centerOnMatch(`[data-node="${match.id}"]`));
  }

  protected unfold(parentId: string): void {
    this.expanded.update((expanded) =>
      expanded === 'all' ? expanded : new Set([...expanded, parentId]),
    );
  }

  protected toggleAll(): void {
    this.expanded.update((expanded) => (expanded === 'all' ? new Set<string>() : 'all'));
    setTimeout(() => this.canvas()?.fit());
  }

  protected edit(id: string, mode: RecordDialogMode): void {
    this.opened.set({ id, mode });
  }

  protected describe(proposal: ImportOrgProposal): string {
    if (proposal.type === 'create_department') return `New department: ${proposal.name}`;
    if (proposal.type === 'create_position')
      return `New position: ${proposal.name}${proposal.departmentName ? ` in ${proposal.departmentName}` : ''}, ${plural(proposal.capacity ?? 0, 'place')}`;
    return `${proposal.name}: from ${proposal.baselineCapacity} to ${plural(proposal.capacity ?? 0, 'place')}`;
  }

  protected async removeProposal(proposal: ImportOrgProposal): Promise<void> {
    await this.store.change((id, version) => this.api.removeOrgChange(id, proposal.id, version));
  }

  protected async onConfirmed(): Promise<void> {
    this.confirming.set(false);
    await this.store.refresh();
    this.go('progress');
  }

  protected go(step: string): void {
    void this.router.navigate(['/settings/bulk-onboarding', this.store.run()!.id, step]);
  }
}
