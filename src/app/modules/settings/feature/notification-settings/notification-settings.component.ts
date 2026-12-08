import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { BreadcrumbHeaderComponent } from '../../../../shared/ui/breadcrumb-header/breadcrumb-header.component';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { EmptyStateComponent } from '../../../../shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../../shared/ui/error-state/error-state.component';
import { SelectComponent, SelectOption } from '../../../../shared/ui/select/select.component';
import { UnsavedChangesService } from '../../../../shared/services/unsaved-changes.service';
import { NotificationSettingsStore } from '../../state/notification-settings.store';
import {
  CHANNEL_LABELS,
  MODULE_LABELS,
  NOTIFICATION_CHANNELS,
  NotificationChannel,
  NotificationSetting,
} from '../../models/notification-setting.model';

interface RowEdit {
  readonly channels: readonly NotificationChannel[];
  readonly recipientRule: string;
}

/**
 * One settings row: the events of one catalog group (e.g. "Leave cancelled" = cancelled by employee, by HR and
 * partially). The backend guarantees a group's events agree on supported, required and built-in channels, so the
 * first event speaks for the row; a save writes the row's channels to every event of the group.
 */
interface SettingRow {
  readonly key: string;
  readonly label: string;
  readonly module: string;
  readonly members: readonly NotificationSetting[];
  readonly first: NotificationSetting;
}

interface ModuleGroup {
  readonly module: string;
  readonly label: string;
  readonly rows: readonly SettingRow[];
}

/**
 * Settings → Notification Settings. Each row routes a group of events to In-app / Email / Tray. Edits stay local
 * until Save; a stale save (409) keeps the edits and offers a reload. Templates and wording are managed in Platform
 * Administration, not here - this screen only routes, and each event's saved templateId is passed back unchanged.
 * Emails the product always sends (account, security, calendar) are listed read-only at the top.
 */
@Component({
  selector: 'app-notification-settings',
  standalone: true,
  imports: [
    BreadcrumbHeaderComponent,
    ButtonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    SelectComponent,
  ],
  templateUrl: './notification-settings.component.html',
  styleUrl: './notification-settings.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationSettingsComponent implements OnInit {
  protected readonly store = inject(NotificationSettingsStore);
  private readonly unsaved = inject(UnsavedChangesService);

  readonly search = signal('');
  protected readonly searchExpanded = signal(false);
  protected readonly saving = signal(false);
  private readonly edits = signal<Readonly<Record<string, RowEdit | undefined>>>({});

  protected readonly channels = NOTIFICATION_CHANNELS;
  protected readonly channelLabels = CHANNEL_LABELS;

  readonly isDirty = computed(() => Object.keys(this.edits()).length > 0);
  protected readonly dirtyCount = computed(() => Object.keys(this.edits()).length);

  private readonly rows = computed<SettingRow[]>(() => {
    const byGroup = new Map<string, NotificationSetting[]>();
    for (const s of this.store.settings()) {
      const key = s.group || s.eventKey;
      byGroup.set(key, [...(byGroup.get(key) ?? []), s]);
    }
    return [...byGroup.entries()].map(([key, members]) => ({
      key,
      label: members[0].groupLabel || members[0].displayName,
      module: members[0].module,
      members,
      first: members[0],
    }));
  });

  protected readonly groups = computed<ModuleGroup[]>(() => {
    const term = this.search().trim().toLowerCase();
    const byModule = new Map<string, SettingRow[]>();
    for (const r of this.rows()) {
      const moduleLabel = MODULE_LABELS[r.module] ?? r.module;
      const matches =
        !term ||
        r.label.toLowerCase().includes(term) ||
        moduleLabel.toLowerCase().includes(term) ||
        r.members.some((m) => m.displayName.toLowerCase().includes(term));
      if (matches) byModule.set(r.module, [...(byModule.get(r.module) ?? []), r]);
    }
    return [...byModule.entries()]
      .map(([module, rows]) => ({ module, label: MODULE_LABELS[module] ?? module, rows }))
      .sort((a, b) => a.label.localeCompare(b.label));
  });

  constructor() {
    const unregister = this.unsaved.register({
      isDirty: () => this.isDirty(),
      canSaveDraft: () => false,
      saveDraft: async () => false,
      discard: () => this.edits.set({}),
    });
    inject(DestroyRef).onDestroy(unregister);
  }

  ngOnInit(): void {
    this.reload();
  }

  reload(): void {
    this.edits.set({});
    void this.store.load();
  }

  /** Channels on for every event of the row (they normally all match; an old per-event override may differ). */
  private savedChannels(r: SettingRow): NotificationChannel[] {
    return NOTIFICATION_CHANNELS.filter((c) =>
      r.members.every((m) => m.enabledChannels.includes(c)),
    );
  }

  protected row(r: SettingRow): RowEdit {
    return (
      this.edits()[r.key] ?? {
        channels: this.savedChannels(r),
        recipientRule: r.first.recipientRule,
      }
    );
  }

  protected isRowDirty(r: SettingRow): boolean {
    return this.edits()[r.key] !== undefined;
  }

  protected isOverridden(r: SettingRow): boolean {
    return r.members.some((m) => m.isOverridden);
  }

  /** The product emails this row's events itself, so email is always on and cannot be changed here. */
  protected isAlwaysEmailed(r: SettingRow, channel: NotificationChannel): boolean {
    return channel === 'email' && r.first.emailAlwaysSent;
  }

  protected isEnabled(r: SettingRow, channel: NotificationChannel): boolean {
    return this.isAlwaysEmailed(r, channel) || this.row(r).channels.includes(channel);
  }

  protected isSupported(r: SettingRow, channel: NotificationChannel): boolean {
    return r.first.supportedChannels.includes(channel);
  }

  protected isRequired(r: SettingRow, channel: NotificationChannel): boolean {
    return r.first.requiredChannels.includes(channel);
  }

  protected isLocked(r: SettingRow, channel: NotificationChannel): boolean {
    return (
      this.isAlwaysEmailed(r, channel) ||
      !r.first.configurable ||
      !this.isSupported(r, channel) ||
      this.isRequired(r, channel)
    );
  }

  protected toggleTitle(r: SettingRow, channel: NotificationChannel): string {
    if (this.isAlwaysEmailed(r, channel)) return 'Always emailed by the product';
    if (!this.isSupported(r, channel)) return 'Not available for this notification';
    if (this.isRequired(r, channel)) return 'Required for this notification';
    if (!r.first.configurable) return 'Uses built-in delivery for now';
    return `${CHANNEL_LABELS[channel]} on or off`;
  }

  protected toggle(r: SettingRow, channel: NotificationChannel): void {
    if (this.isLocked(r, channel)) return;
    const current = this.row(r);
    const channels = current.channels.includes(channel)
      ? current.channels.filter((c) => c !== channel)
      : NOTIFICATION_CHANNELS.filter((c) => c === channel || current.channels.includes(c));
    this.setEdit(r, { ...current, channels });
  }

  protected recipientOptions(r: SettingRow): SelectOption[] {
    return r.first.recipientRules.map((rule) => ({
      value: rule,
      label: this.recipientLabel(rule),
    }));
  }

  protected setRecipientRule(r: SettingRow, recipientRule: string): void {
    this.setEdit(r, { ...this.row(r), recipientRule });
  }

  protected toggleSearch(): void {
    if (this.searchExpanded()) this.search.set('');
    this.searchExpanded.update((open) => !open);
  }

  /** The row's per-event messages (conflict or error), de-duplicated. */
  protected conflictFor(r: SettingRow): string | null {
    return r.members.map((m) => this.store.conflicts()[m.eventKey]).find((m) => !!m) ?? null;
  }

  protected errorFor(r: SettingRow): string | null {
    return r.members.map((m) => this.store.rowErrors()[m.eventKey]).find((m) => !!m) ?? null;
  }

  protected isRowSaving(r: SettingRow): boolean {
    const key = this.store.savingKey();
    return key !== null && r.members.some((m) => m.eventKey === key);
  }

  /** Top-bar Save: writes every changed row to each of its events, one after another. A row whose events do not
   *  all save keeps its edits and shows the error or conflict; the other rows still save. */
  protected async saveAll(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    try {
      const byKey = new Map(this.rows().map((r) => [r.key, r]));
      for (const [rowKey, edit] of Object.entries(this.edits())) {
        const r = byKey.get(rowKey);
        if (!r || !edit) continue;
        let allSaved = true;
        for (const member of r.members) {
          if (
            sameChannels(member.enabledChannels, edit.channels) &&
            member.recipientRule === edit.recipientRule
          )
            continue;
          const saved = await this.store.save(member.eventKey, {
            enabledChannels: edit.channels,
            templateId: member.templateId,
            recipientRule: edit.recipientRule,
            revision: member.revision,
          });
          allSaved &&= saved;
        }
        if (allSaved) this.clearEdit(rowKey);
      }
    } finally {
      this.saving.set(false);
    }
  }

  protected async reset(r: SettingRow): Promise<void> {
    let allReset = true;
    for (const member of r.members.filter((m) => m.isOverridden)) {
      allReset = (await this.store.reset(member.eventKey)) && allReset;
    }
    if (allReset) this.clearEdit(r.key);
  }

  protected discard(r: SettingRow): void {
    this.clearEdit(r.key);
  }

  protected recipientLabel(rule: string): string {
    return rule === 'default' ? 'Standard recipients' : rule.replace(/_/g, ' ');
  }

  private setEdit(r: SettingRow, edit: RowEdit): void {
    const unchanged =
      edit.recipientRule === r.first.recipientRule &&
      sameChannels(edit.channels, this.savedChannels(r));
    if (unchanged) {
      this.clearEdit(r.key);
    } else {
      this.edits.update((all) => ({ ...all, [r.key]: edit }));
    }
  }

  private clearEdit(rowKey: string): void {
    this.edits.update(({ [rowKey]: _removed, ...rest }) => rest);
  }
}

function sameChannels(
  a: readonly NotificationChannel[],
  b: readonly NotificationChannel[],
): boolean {
  return a.length === b.length && a.every((c) => b.includes(c));
}
