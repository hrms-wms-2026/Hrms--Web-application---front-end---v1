import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import {
  NOTIFICATION_SOUNDS,
  NotificationPreference,
  NotificationSoundKey,
} from '../../../../core/notifications/notification-preference.model';
import { NotificationPreferenceStore } from '../../../../core/notifications/notification-preference.store';
import { NotificationSoundService } from '../../../../core/notifications/notification-sound.service';
import { WebPushService } from '../../../../core/notifications/web-push.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { SelectComponent } from '../../../../shared/ui/select/select.component';

type PopupPermission = NotificationPermission | 'unsupported';

function popupPermission(): PopupPermission {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

/** Every employee's own alert choices (profile menu). The company-wide event rules are a separate admin page. */
@Component({
  selector: 'app-my-notification-preferences',
  standalone: true,
  imports: [SelectComponent],
  templateUrl: './my-notification-preferences.component.html',
  styleUrl: './my-notification-preferences.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MyNotificationPreferencesComponent {
  private readonly store = inject(NotificationPreferenceStore);
  private readonly sound = inject(NotificationSoundService);
  private readonly toasts = inject(NotificationService);
  private readonly webPush = inject(WebPushService);

  protected readonly preference = this.store.preference;
  protected readonly soundOptions = NOTIFICATION_SOUNDS.map(({ key, label }) => ({
    value: key,
    label,
  }));
  protected readonly permission = signal(popupPermission());
  /** Popups are on for the account, but this browser has not been asked yet. */
  protected readonly canAllowHere = computed(
    () => this.preference().desktopEnabled && this.permission() === 'default',
  );

  constructor() {
    void this.store.load();
  }

  protected toggleSound(): void {
    void this.save({ soundEnabled: !this.preference().soundEnabled });
  }

  protected chooseSound(key: string): void {
    const soundKey = key as NotificationSoundKey;
    void this.sound.play(soundKey);
    void this.save({ soundKey });
  }

  protected preview(): void {
    void this.sound.play(this.preference().soundKey);
  }

  protected async togglePopups(event: Event): Promise<void> {
    const box = event.target as HTMLInputElement;
    const desktopEnabled = !this.preference().desktopEnabled;
    // The browser only asks from the click itself, so before saving. The tray app needs no permission.
    if (desktopEnabled) await this.askPermission();
    await this.save({ desktopEnabled });
    void this.webPush.sync(this.preference().desktopEnabled);
    // The browser flips the checkbox on its own, also when the save failed.
    box.checked = this.preference().desktopEnabled;
  }

  protected async allowHere(): Promise<void> {
    await this.askPermission();
    void this.webPush.sync(this.preference().desktopEnabled);
  }

  private async askPermission(): Promise<void> {
    if (this.permission() === 'default') {
      this.permission.set(await Notification.requestPermission());
    }
  }

  private async save(change: Partial<NotificationPreference>): Promise<void> {
    if (!(await this.store.save(change))) {
      this.toasts.error('Could not save your notification preferences. Try again.');
    }
  }
}
