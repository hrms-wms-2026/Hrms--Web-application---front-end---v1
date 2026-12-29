import { Component, OnDestroy, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, firstValueFrom, merge } from 'rxjs';
import { AuthStore } from '../../../../core/auth/state/auth.store';
import { ClockService } from '../../../../core/clock/clock.service';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { InboxRealtimeService } from '../../../../core/realtime/inbox-realtime.service';
import { NotificationsStore } from '../../../../core/state/notifications.store';
import { TrayPresenceStore } from '../../../../core/tray-presence/state/tray-presence.store';
import { tenantWorkspaceReady } from '../../../../core/tray-presence/utils/tenant-workspace-ready';
import { NotificationItem } from '../../../../core/services/notification-api.service';
import { NotificationNavigationService } from '../../../../core/services/notification-navigation.service';
import { InitialRouteReadyService } from '../../../../core/startup/initial-route-ready.service';
import { PopoverComponent } from '../../../../shared/ui/popover/popover.component';
import { WorkApprovalsApiService } from '../../../../modules/work/data-access/work-approvals-api.service';
import {
  NotificationDecisionState,
  NotificationDropdownComponent,
  isInvitationNotification,
} from './notification-dropdown/notification-dropdown.component';

/** Unread-count poll while the live connection is down: the only way new notifications show up. */
export const BELL_POLL_OFFLINE_MS = 60_000;
/** While connected the hub pushes notificationsChanged, so the poll is only a safety net. */
export const BELL_POLL_LIVE_MS = 5 * 60_000;

@Component({
  selector: 'app-notification-bell',
  standalone: true,
  imports: [PopoverComponent, NotificationDropdownComponent],
  template: `
    <app-popover [open]="isOpen()" ariaLabel="Notifications" (closed)="close()">
      <button
        type="button"
        popover-trigger
        class="notification-bell__btn"
        aria-label="Notifications"
        title="Notifications"
        (click)="toggle()"
        data-testid="notification-bell"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
        @if (store.unreadCount() > 0) {
          <span
            class="notification-bell__badge"
            aria-hidden="true"
            data-testid="notification-badge"
          >
            {{ store.unreadCount() > 9 ? '9+' : store.unreadCount() }}
          </span>
        }
      </button>

      <div popover-panel>
        <app-notification-dropdown
          [items]="store.items()"
          [pendingIds]="pendingDecisionIds()"
          [decisions]="decisions()"
          (itemClicked)="onItemClicked($event)"
          (approveClicked)="onApprove($event)"
          (rejectClicked)="onReject($event)"
          (markAllRead)="onMarkAllRead()"
        />
      </div>
    </app-popover>
  `,
  styles: [
    `
      .notification-bell__btn {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        /* A round chip matched to the rest of the floating top bar (sizes and colours from top-navbar). */
        width: var(--topbar-control-h, 28px);
        height: var(--topbar-control-h, 28px);
        border-radius: 999px;
        border: 1px solid var(--topbar-chip-border, transparent);
        background: var(--topbar-chip-bg, var(--color-surface-secondary));
        box-shadow: var(--topbar-chip-shadow, none);
        color: var(--color-text-secondary);
        cursor: pointer;
        transition:
          background-color 150ms ease,
          color 150ms ease;
      }
      .notification-bell__btn:hover {
        background: var(--topbar-chip-bg-hover, var(--color-border));
        color: var(--color-text-primary);
      }
      .notification-bell__badge {
        position: absolute;
        top: 4px;
        right: 4px;
        min-width: 14px;
        height: 14px;
        padding: 0 3px;
        border-radius: 999px;
        background: var(--color-danger);
        color: var(--color-surface);
        font-size: 9px;
        line-height: 14px;
        text-align: center;
        border: 1.5px solid var(--color-surface);
      }
    `,
  ],
})
export class NotificationBellComponent implements OnDestroy {
  protected readonly store = inject(NotificationsStore);
  private readonly navigation = inject(NotificationNavigationService);
  private readonly permissionService = inject(PermissionService);
  private readonly trayPresence = inject(TrayPresenceStore);
  private readonly authStore = inject(AuthStore);
  private readonly workApprovalsApi = inject(WorkApprovalsApiService);
  private readonly initialRouteReady = inject(InitialRouteReadyService);

  protected readonly isOpen = signal(false);
  protected readonly pendingDecisionIds = signal<ReadonlySet<string>>(new Set());
  protected readonly decisions = signal<ReadonlyMap<string, NotificationDecisionState>>(new Map());
  private readonly clock = inject(ClockService);
  private readonly realtime = inject(InboxRealtimeService);
  private stopPoll: (() => void) | null = null;
  private pollPeriodMs = 0;

  constructor() {
    effect(() => {
      const unlocked = tenantWorkspaceReady(
        this.authStore,
        this.permissionService,
        this.trayPresence,
      );
      // Tracked so a connect or disconnect switches the poll period.
      this.realtime.connected();
      untracked(() => {
        if (unlocked) this.initialRouteReady.runNonCritical(() => this.startPolling());
        else this.stopPolling();
      });
    });
    // A pushed change or a reconnect (events may have been missed) refreshes the badge at once.
    merge(this.realtime.notificationsChanged$, this.realtime.reconnected$)
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        if (this.stopPoll) void this.store.refreshUnreadCount();
      });
  }

  ngOnDestroy(): void {
    this.stopPolling();
  }

  /** Polls while the tab is visible (and once when it is visible again); only the period changes with the connection. */
  private startPolling(): void {
    const periodMs = this.realtime.connected() ? BELL_POLL_LIVE_MS : BELL_POLL_OFFLINE_MS;
    if (this.stopPoll && this.pollPeriodMs === periodMs) return;
    const alreadyPolling = this.stopPoll !== null;
    this.stopPolling();
    // A period switch is not a new reason to fetch: a reconnect already refreshes through reconnected$.
    if (!alreadyPolling) void this.store.refreshUnreadCount();
    this.pollPeriodMs = periodMs;
    this.stopPoll = this.clock.poll(() => void this.store.refreshUnreadCount(), periodMs);
  }

  private stopPolling(): void {
    this.stopPoll?.();
    this.stopPoll = null;
    this.pollPeriodMs = 0;
  }

  toggle(): void {
    const next = !this.isOpen();
    this.isOpen.set(next);
    if (next) {
      // Opening the panel skips the startup deferral, but never the workspace (tray) gate.
      if (tenantWorkspaceReady(this.authStore, this.permissionService, this.trayPresence)) {
        this.startPolling();
      }
      void this.openAndClear();
    }
  }

  // Opening the panel is the "I've seen these" signal - clear the unread badge
  // right away instead of waiting for a separate "Mark all read" click.
  private async openAndClear(): Promise<void> {
    await this.store.loadMine();
    await this.store.markAllRead();
  }

  close(): void {
    this.isOpen.set(false);
  }

  async onItemClicked(item: NotificationItem): Promise<void> {
    await this.store.markRead(item.id);
    this.close();
    await this.navigation.navigate(item);
  }

  async onMarkAllRead(): Promise<void> {
    await this.store.markAllRead();
  }

  async onApprove(item: NotificationItem): Promise<void> {
    const call = isInvitationNotification(item)
      ? () => this.workApprovalsApi.acceptObjectiveInvitation(item.relatedEntityId!)
      : () => this.workApprovalsApi.approveWorkApproval(item.relatedEntityId!);
    await this.decide(item, call, 'approved');
  }

  async onReject(item: NotificationItem): Promise<void> {
    const call = isInvitationNotification(item)
      ? () => this.workApprovalsApi.rejectObjectiveInvitation(item.relatedEntityId!)
      : () => this.workApprovalsApi.rejectWorkApproval(item.relatedEntityId!);
    await this.decide(item, call, 'rejected');
  }

  private async decide(
    item: NotificationItem,
    call: () => Observable<unknown>,
    successState: NotificationDecisionState,
  ): Promise<void> {
    if (!item.relatedEntityId || this.pendingDecisionIds().has(item.id)) return;

    this.pendingDecisionIds.update((ids) => new Set(ids).add(item.id));
    try {
      await firstValueFrom(call());
      this.decisions.update((map) => new Map(map).set(item.id, successState));
      if (!item.isRead) await this.store.markRead(item.id);
    } catch {
      // Already decided/cancelled by someone else, or no longer the approver - surface it inline.
      this.decisions.update((map) => new Map(map).set(item.id, 'error'));
    } finally {
      this.pendingDecisionIds.update((ids) => {
        const next = new Set(ids);
        next.delete(item.id);
        return next;
      });
    }
  }
}
