import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { TrayPresenceStore } from '../../core/tray-presence/state/tray-presence.store';
import { TrayActivationGateComponent } from '../../core/tray-presence/feature/tray-activation-gate/tray-activation-gate.component';
import { LockedWorkspacePreviewComponent } from '../../core/tray-presence/ui/locked-workspace-preview/locked-workspace-preview.component';

import { AuthStore } from '../../core/auth/state/auth.store';
import { PermissionService } from '../../core/auth/state/permission.service';
import { PlannerAvailabilityService } from '../../modules/work/planner/state/planner-availability.service';
import { NavigationStateService } from './nav/navigation-state.service';
import { SideNavbarComponent } from './side-navbar/side-navbar.component';
import { SubSidebarComponent } from './sub-sidebar/sub-sidebar.component';
import { InboxChatSidebarComponent } from '@modules/inbox/ui/chat-sidebar/inbox-chat-sidebar.component';
import { TopNavbarComponent } from './top-navbar/top-navbar.component';
import { ProfileStore } from '@modules/profile/state/profile.store';
import { FileApiService } from '../../shared/data-access/file-api.service';

import { ToastHostComponent } from '../../shared/ui/toast/toast-host.component';
import { MobileBottomNavComponent } from './mobile-bottom-nav/mobile-bottom-nav.component';
import { MobileSectionNavComponent } from './mobile-section-nav/mobile-section-nav.component';
import { UnsavedChangesDialogComponent } from '../../shared/ui/unsaved-changes-dialog/unsaved-changes-dialog.component';
import { DraftsBarComponent } from './drafts-bar/drafts-bar.component';
import { DraftModalHostComponent } from './draft-modal-host/draft-modal-host.component';
import { AnnouncementBannerComponent } from './announcement-banner/announcement-banner.component';
import { OwnerSetupGuideComponent } from './owner-setup-guide/owner-setup-guide.component';
import { QuickSearchDialogComponent } from './quick-search/quick-search-dialog.component';
import { QuickSearchService } from './quick-search/quick-search.service';
import { NewLeaveRequestHostComponent } from '@modules/leave/ui/new-leave-request-host/new-leave-request-host.component';
import { NotificationAlertService } from '../../core/notifications/notification-alert.service';
import { InitialRouteReadyService } from '../../core/startup/initial-route-ready.service';

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    RouterOutlet,
    SideNavbarComponent,
    TopNavbarComponent,
    SubSidebarComponent,
    InboxChatSidebarComponent,
    ToastHostComponent,
    MobileBottomNavComponent,
    MobileSectionNavComponent,
    DraftsBarComponent,
    DraftModalHostComponent,
    UnsavedChangesDialogComponent,
    TrayActivationGateComponent,
    LockedWorkspacePreviewComponent,
    AnnouncementBannerComponent,
    OwnerSetupGuideComponent,
    QuickSearchDialogComponent,
    NewLeaveRequestHostComponent,
  ],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainLayoutComponent {
  private readonly authStore = inject(AuthStore);
  private readonly permissionService = inject(PermissionService);
  private readonly profileStore = inject(ProfileStore);
  private readonly fileApi = inject(FileApiService);
  readonly trayPresence = inject(TrayPresenceStore);

  readonly navState = inject(NavigationStateService);
  readonly quickSearch = inject(QuickSearchService);
  private readonly plannerAvailability = inject(PlannerAvailabilityService);
  private readonly initialRouteReady = inject(InitialRouteReadyService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly email = this.authStore.email;
  readonly announcementMessage = signal('');

  readonly userName = computed(() => {
    const info = this.profileStore.profile()?.personalInformation;
    if (!info) return null;
    return [info.firstName, info.lastName].filter(Boolean).join(' ').trim() || null;
  });

  readonly avatarUrl = computed(() => {
    const fileId = this.profileStore.profile()?.personalInformation.avatarFileId;
    return fileId ? this.fileApi.getFileUrl(fileId) : null;
  });

  /** Tenants that never enabled the monitoring module have no tray app to connect. */
  readonly monitoringEnabled = this.permissionService.hasModule('activity_monitoring');

  constructor() {
    if (this.monitoringEnabled) {
      this.trayPresence.start();
    }
    this.initialRouteReady.runNonCritical(() => {
      this.profileStore.loadProfile();
      void this.plannerAvailability.probe();
      // This runs late: the layout may be gone already (signed out).
      if (!this.destroyRef.destroyed) this.injector.get(NotificationAlertService).start();
    });
    afterNextRender(() => {
      if (!this.router.url.startsWith('/dashboard')) this.initialRouteReady.markReady();
    });
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    // Ctrl/Cmd+K opens Quick Search from anywhere, even while typing in a field (and closes it again).
    if (
      !event.defaultPrevented &&
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === 'k'
    ) {
      event.preventDefault();
      this.quickSearch.toggle();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key === '\\') {
      if (this.navState.hasSubSidebar()) {
        event.preventDefault();
        this.navState.toggleSubSidebar();
      }
    }
  }
}
