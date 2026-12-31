/** Settings → Time Off → Who approves: a picture of who approves whose time off, and who else could. */
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { toSafeErrorMessage } from '../../../../core/services/error-handler.service';
import { buildFileUrl } from '../../../../shared/data-access/file-api.service';
import { AvatarComponent } from '../../../../shared/ui/avatar/avatar.component';
import { BreadcrumbHeaderComponent } from '../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state/error-state.component';
import { LoaderComponent } from '../../../../shared/ui/loader/loader.component';
import { PanZoomCanvasComponent } from '../../../../shared/ui/pan-zoom-canvas/pan-zoom-canvas.component';
import { SelectComponent, SelectOption } from '../../../../shared/ui/select/select.component';
import { LeavePolicyApiService } from '../../data-access/leave-policy-api.service';
import { LeaveApproverMap, LeaveApproverMapPerson } from '../../models/leave-approver-map.model';
import { LeaveTypeStore } from '../../state/leave-type.store';
import { TimeOffSettingsTabsComponent } from '../../ui/time-off-settings-tabs/time-off-settings-tabs.component';
import {
  ApproverMapNode,
  MAX_DECIDES_FOR_DRAWN,
  MAX_PEOPLE_DRAWN,
  NODE_HEIGHT,
  NODE_WIDTH,
  buildApproverMapIndex,
  buildCompanyGraph,
  buildPersonGraph,
  routeSummary,
  stepReason,
} from '../../utils/leave-approver-map.util';

interface ListedPerson {
  readonly person: LeaveApproverMapPerson;
  readonly note: string;
}

const people = (count: number): string => `${count} ${count === 1 ? 'person' : 'people'}`;

@Component({
  selector: 'app-approver-map',
  standalone: true,
  imports: [
    NgTemplateOutlet,
    AvatarComponent,
    BreadcrumbHeaderComponent,
    ButtonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    LoaderComponent,
    PanZoomCanvasComponent,
    SelectComponent,
    TimeOffSettingsTabsComponent,
  ],
  templateUrl: './approver-map.component.html',
  styleUrls: ['../../ui/time-off-chrome.css', './approver-map.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApproverMapComponent implements OnInit {
  private readonly api = inject(LeavePolicyApiService);
  private readonly injector = inject(Injector);
  readonly leaveTypes = inject(LeaveTypeStore);
  private readonly canvas = viewChild(PanZoomCanvasComponent);

  readonly nodeWidth = NODE_WIDTH;
  readonly nodeHeight = NODE_HEIGHT;
  readonly typeId = signal('');
  readonly map = signal<LeaveApproverMap | null>(null);
  readonly error = signal<string | null>(null);
  /** '' = the whole company. */
  readonly personId = signal('');

  readonly typeOptions = computed<readonly SelectOption[]>(() =>
    this.leaveTypes.items().map((t) => ({ value: t.id, label: t.name })),
  );
  readonly index = computed(() => {
    const map = this.map();
    return map ? buildApproverMapIndex(map) : null;
  });
  readonly personOptions = computed<readonly SelectOption[]>(() => [
    { value: '', label: 'Everyone' },
    ...(this.map()?.people ?? [])
      .filter((p) => this.index()?.routes.has(p.employeeId))
      .map((p) => ({
        value: p.employeeId,
        label: p.positionName ? `${p.name} · ${p.positionName}` : p.name,
      })),
  ]);
  readonly graph = computed(() => {
    const index = this.index();
    if (!index) return null;
    return this.personId() ? buildPersonGraph(index, this.personId()) : buildCompanyGraph(index);
  });

  readonly approvers = computed<readonly ListedPerson[]>(() => {
    const index = this.index();
    if (!index) return [];
    return [...index.decidesFor]
      .sort((a, b) => b[1].length - a[1].length)
      .flatMap(([id, ids]) => this.listed(id, `Approves for ${people(ids.length)}`));
  });
  readonly notes = computed<readonly string[]>(() => {
    const index = this.index();
    if (!index) return [];
    const asking = [...index.routes.values()].filter(
      (r) => r.outcome === 'approvers' || r.outcome === 'nobody',
    ).length;
    return [
      ...(asking > MAX_PEOPLE_DRAWN
        ? ['Only the people who approve are drawn. Choose a person above to see who approves them.']
        : []),
      ...(index.automaticCount
        ? [`Approved automatically, without an approver: ${people(index.automaticCount)}.`]
        : []),
      ...(index.noPolicyCount
        ? [`No policy gives this time off to ${people(index.noPolicyCount)}.`]
        : []),
    ];
  });
  /** The side panel of the chosen person. */
  readonly selected = computed(() => {
    const index = this.index();
    const person = index?.people.get(this.personId());
    if (!index || !person) return null;
    const route = index.routes.get(person.employeeId);
    const decidesFor = index.decidesFor.get(person.employeeId) ?? [];
    return {
      person,
      policyName: route?.policyName ?? null,
      summary: route ? routeSummary(route) : '',
      isWarning: route?.outcome === 'nobody',
      approvers: (route?.approvers ?? []).flatMap((step) =>
        this.listed(step.employeeId, route ? stepReason(step, route, index.people) : ''),
      ),
      decidesFor: decidesFor.flatMap((id) => this.listed(id)),
      notAllDrawn: decidesFor.length > MAX_DECIDES_FOR_DRAWN,
      spare: person.canApprove && !decidesFor.length,
    };
  });

  constructor() {
    effect(() => {
      if (this.graph()?.nodes.length)
        afterNextRender(() => this.canvas()?.fit(), { injector: this.injector });
    });
  }

  ngOnInit(): void {
    void this.start();
  }

  async start(): Promise<void> {
    if (!this.leaveTypes.loaded()) await this.leaveTypes.load();
    const first = this.leaveTypes.items()[0];
    if (first) await this.selectType(this.typeId() || first.id);
  }

  async selectType(typeId: string): Promise<void> {
    this.typeId.set(typeId);
    this.map.set(null);
    this.error.set(null);
    try {
      const map = await firstValueFrom(this.api.approverMap(typeId));
      if (this.typeId() === typeId) this.map.set(map);
    } catch (err) {
      if (this.typeId() === typeId)
        this.error.set(toSafeErrorMessage(err, 'Failed to load who approves time off.'));
    }
  }

  listed(id: string, note?: string): ListedPerson[] {
    const person = this.index()?.people.get(id);
    return person ? [{ person, note: note ?? person.positionName ?? '' }] : [];
  }

  photo(person: LeaveApproverMapPerson): string | null {
    return person.avatarFileId ? buildFileUrl(person.avatarFileId) : null;
  }

  nodeNote(node: ApproverMapNode): string {
    if (node.decidesForCount) return `Approves for ${node.decidesForCount}`;
    if (node.isExtra) return 'Has permission';
    return node.person.positionName ?? '';
  }

  nodeLabel(node: ApproverMapNode): string {
    return [
      node.person.name,
      node.step ? `approver ${node.step}` : '',
      this.nodeNote(node),
      node.hasProblem ? 'needs attention' : '',
    ]
      .filter(Boolean)
      .join(', ');
  }
}
