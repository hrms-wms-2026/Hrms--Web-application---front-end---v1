/** The sounds a user can choose. Each key is a file in public/assets/sounds and an accepted backend value. */
export const NOTIFICATION_SOUNDS = [
  { key: 'default', label: 'Default' },
  { key: 'chime', label: 'Chime' },
  { key: 'pop', label: 'Pop' },
  { key: 'bell', label: 'Bell' },
  { key: 'soft', label: 'Soft' },
] as const;

export type NotificationSoundKey = (typeof NOTIFICATION_SOUNDS)[number]['key'];

/** GET/PUT /notifications/preferences/me (NotificationsController). */
export interface NotificationPreference {
  readonly soundKey: NotificationSoundKey;
  readonly soundEnabled: boolean;
  /** Show a desktop popup while the app is in the background. The browser must allow it too. */
  readonly desktopEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCE: NotificationPreference = {
  soundKey: 'default',
  soundEnabled: true,
  desktopEnabled: true,
};
