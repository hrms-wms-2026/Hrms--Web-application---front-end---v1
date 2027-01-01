import { Injectable } from '@angular/core';
import { NotificationSoundKey } from './notification-preference.model';

@Injectable({ providedIn: 'root' })
export class NotificationSoundService {
  /** Resolves false when the browser refused (no click on the page yet); the visual alert is enough then. */
  async play(key: NotificationSoundKey): Promise<boolean> {
    try {
      await new Audio(`/assets/sounds/${key}.mp3`).play();
      return true;
    } catch {
      return false;
    }
  }
}
