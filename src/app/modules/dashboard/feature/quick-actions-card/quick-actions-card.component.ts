import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { TimeTrackingStore } from '../../../attendance/state/time-tracking.store';
import { NewLeaveRequestHostComponent } from '../../../leave/ui/new-leave-request-host/new-leave-request-host.component';
import { canRequestTimeOff, QUICK_ACTIONS_METRICS } from './quick-actions-footprint';

/** Icon tint of a tile (the CSS maps each tone to its accent colour). */
export type QuickActionTone = 'emerald' | 'blue' | 'slate';

/**
 * One tile. The card builds its list from these, in display order, so a later customization step can
 * filter or reorder them without touching the template. Each tile is a router link or a button.
 */
export interface QuickAction {
  id: string;
  label: string;
  /** SVG path data on a 24x24 stroked icon. */
  iconPaths: readonly string[];
  tone: QuickActionTone;
  route?: string;
  run?: () => void;
  disabled?: boolean;
  busy?: boolean;
  /** Label shown while busy. */
  busyLabel?: string;
}

const ICONS = {
  breakCup: ['M18 8h1a4 4 0 010 8h-1M2 8h16v9a4 4 0 01-4 4H6a4 4 0 01-4-4V8zM6 1v3M10 1v3M14 1v3'],
  home: ['M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10'],
  team: [
    'M17 20h5v-2a3 3 0 00-5.36-1.86M17 20H7m10 0v-2c0-.66-.13-1.28-.36-1.86M7 20H2v-2a3 3 0 015.36-1.86M7 20v-2c0-.66.13-1.28.36-1.86m0 0a5 5 0 019.28 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z',
  ],
  timeOff: [
    'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 012 2v6M3 6a2 2 0 012-2M3 6v13a2 2 0 002 2h7',
    'M18 15v6M15 18h6',
  ],
} as const;

/**
 * The Quick Actions card, shared by My Work and My Team. The dashboard grid pins it to its top-right corner
 * (never dragged, resized or removed). The shell reserves a deterministic permission-derived footprint from the
 * same tile metrics used here; where the grid is too narrow the grid accounts for the wrapped rows.
 */
@Component({
  selector: 'app-quick-actions-card',
  standalone: true,
  imports: [RouterLink, NgTemplateOutlet, NewLeaveRequestHostComponent],
  host: { class: 'block h-full' },
  templateUrl: './quick-actions-card.component.html',
  styleUrl: './quick-actions-card.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QuickActionsCardComponent implements OnInit {
  private readonly store = inject(TimeTrackingStore);
  private readonly permissions = inject(PermissionService);

  /** Which dashboard the card sits on: the second action links to the other one - My Team on the
   * personal dashboard, My Work on the My Team dashboard. */
  readonly onTeamDashboard = input(false);

  /** The first attendance read reached a presentable success, empty or error state. */
  readonly initialSettled = output<void>();
  private didSettleInitial = false;
  protected readonly metrics = QUICK_ACTIONS_METRICS;

  protected readonly today = this.store.today;
  private readonly todayLoading = this.store.todayLoading;
  private readonly todayError = this.store.todayError;
  private readonly todayLoadedAt = this.store.todayLoadedAt;
  protected readonly actionLoading = this.store.actionLoading;
  protected readonly activeAction = this.store.activeAction;

  /** Request Time Off shows to viewers who can open Time Off, by the same rule as the sidebar (nav-items.config):
   * the leave module is on and they can read their own leave. Unlike Settings, that is every ordinary employee. */
  protected readonly canRequestTimeOff = computed(() => canRequestTimeOff(this.permissions));

  /** The New Leave Request popup, opened from the tile in place. */
  protected readonly leaveRequestOpen = signal(false);

  protected readonly onBreak = computed(() => this.today()?.canEndBreak ?? false);
  protected readonly breakDisabled = computed(() => {
    const today = this.today();
    if (!today) return true;
    return !today.canStartBreak && !today.canEndBreak;
  });

  protected readonly breakLabel = computed(() => (this.onBreak() ? 'End Break' : 'Start Break'));
  protected readonly breakBusy = computed(
    () =>
      this.actionLoading() &&
      (this.activeAction() === 'startBreak' || this.activeAction() === 'endBreak'),
  );

  /** The tiles to show, in order: Break, the switch to the other dashboard, then Request Time Off. */
  protected readonly actions = computed<QuickAction[]>(() => {
    const team = this.onTeamDashboard();
    const actions: QuickAction[] = [
      {
        id: 'break',
        label: this.breakLabel(),
        iconPaths: ICONS.breakCup,
        tone: 'emerald',
        run: () => this.toggleBreak(),
        disabled: this.breakDisabled(),
        busy: this.breakBusy(),
        busyLabel: 'Working…',
      },
      team
        ? {
            id: 'my-work',
            label: 'My Work',
            iconPaths: ICONS.home,
            tone: 'blue',
            route: '/dashboard',
          }
        : {
            id: 'my-team',
            label: 'My Team',
            iconPaths: ICONS.team,
            tone: 'blue',
            route: '/dashboard/my-team',
          },
    ];
    if (this.canRequestTimeOff()) {
      actions.push({
        id: 'time-off',
        label: 'Time Off',
        iconPaths: ICONS.timeOff,
        tone: 'slate',
        run: () => this.leaveRequestOpen.set(true),
      });
    }
    return actions;
  });

  constructor() {
    effect(() => {
      if (this.todayLoading()) return;
      const terminal =
        this.today() !== null || this.todayLoadedAt() !== null || this.todayError() !== null;
      if (terminal) untracked(() => this.settleInitial());
    });
  }

  ngOnInit(): void {
    void this.store.loadToday();
  }

  private settleInitial(): void {
    if (this.didSettleInitial) return;
    this.didSettleInitial = true;
    this.initialSettled.emit();
  }

  protected toggleBreak(): void {
    if (this.actionLoading()) return;
    if (this.onBreak()) {
      void this.store.endBreak();
    } else if (this.today()?.canStartBreak) {
      void this.store.startBreak();
    }
  }
}
