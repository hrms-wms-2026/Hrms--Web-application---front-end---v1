/** Wire shapes of NotificationSettingsController (api/v1/settings/notifications). */

export type NotificationChannel = 'in_app' | 'email' | 'tray' | 'web_push';

export const NOTIFICATION_CHANNELS: readonly NotificationChannel[] = [
  'in_app',
  'email',
  'tray',
  'web_push',
];

export const CHANNEL_LABELS: Record<NotificationChannel, string> = {
  in_app: 'In-app',
  email: 'Email',
  tray: 'Tray',
  web_push: 'Browser',
};

export const MODULE_LABELS: Record<string, string> = {
  work_management: 'Work Management',
  leave: 'Time off',
  time_attendance: 'Time & Attendance',
  calendar: 'Calendar',
  onboarding: 'Onboarding',
  conversations: 'Conversations',
  monitoring: 'Monitoring',
  support: 'Support',
};

export interface NotificationTemplateOption {
  readonly id: string;
  readonly name: string;
  readonly isProductDefault: boolean;
}

export interface NotificationSetting {
  readonly eventKey: string;
  readonly module: string;
  readonly displayName: string;
  readonly supportedChannels: readonly NotificationChannel[];
  readonly requiredChannels: readonly NotificationChannel[];
  readonly defaultChannels: readonly NotificationChannel[];
  readonly enabledChannels: readonly NotificationChannel[];
  /** Selected published template; null = the product default template. */
  readonly templateId: string | null;
  readonly recipientRule: string;
  readonly recipientRules: readonly string[];
  readonly templates: readonly NotificationTemplateOption[];
  readonly isOverridden: boolean;
  /** Revision of the saved override; null while the event uses defaults. */
  readonly revision: number | null;
  /** False while the event is still delivered by its built-in (legacy) path, which ignores these settings. */
  readonly configurable: boolean;
  /** Settings row this event belongs to. Every event of a group is shown as one row and saved together. */
  readonly group: string;
  readonly groupLabel: string;
  /** The product always emails this event itself (leave decisions, calendar invites), whatever the channels say. */
  readonly emailAlwaysSent: boolean;
}

/** An email sent whatever these settings say (account, security and calendar mail); shown read-only. */
export interface AlwaysSentEmail {
  readonly key: string;
  readonly name: string;
  readonly description: string;
}

export interface UpdateNotificationSettingRequest {
  readonly enabledChannels: readonly NotificationChannel[];
  readonly templateId: string | null;
  readonly recipientRule: string;
  readonly revision: number | null;
}
