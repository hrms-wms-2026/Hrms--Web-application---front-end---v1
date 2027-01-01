import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, effect, inject, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { fromEvent } from 'rxjs';
import { InboxChatRowDto } from '../../modules/inbox/models/inbox-chat.dto';
import { InboxChatsStore } from '../../modules/inbox/state/inbox-chats.store';
import { AuthStore } from '../auth/state/auth.store';
import { MessageCreatedEvent, NotificationsChangedEvent } from '../realtime/inbox-realtime.models';
import { InboxRealtimeService } from '../realtime/inbox-realtime.service';
import { NotificationService } from '../services/notification.service';
import { AlertTabService } from './alert-tab.service';
import { NotificationOpenerService } from './notification-opener.service';
import { NotificationPreferenceStore } from './notification-preference.store';
import { NotificationSoundService } from './notification-sound.service';
import { OpenConversationService } from './open-conversation.service';
import { WebPushService } from './web-push.service';

/** A busy chat alerts at most once in this time; the messages in between only change the unread counts. */
export const CHAT_ALERT_WINDOW_MS = 60_000;
const MAX_BODY_LENGTH = 140;
/** Chat messages alert from messageCreated, never from this bell event. */
const CHAT_MESSAGE_EVENT = 'conversation_message_received';
/** Mentions and "added to a chat": they belong to a chat, so they follow the chat rules. */
const CHAT_EVENT_PREFIX = 'conversation_';
const INBOX_TYPE_PREFIX = 'inbox:';

interface Alert {
  /** A newer alert with the same tag replaces the older popup. */
  readonly tag: string;
  readonly title: string;
  readonly body: string;
  readonly open: () => void;
}

/** Shows a popup and plays the chosen sound when a notification or chat message arrives while the app is open. */
@Injectable({ providedIn: 'root' })
export class NotificationAlertService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(AuthStore);
  private readonly realtime = inject(InboxRealtimeService);
  private readonly chats = inject(InboxChatsStore);
  private readonly openConversation = inject(OpenConversationService);
  private readonly opener = inject(NotificationOpenerService);
  private readonly webPush = inject(WebPushService);
  private readonly router = inject(Router);
  private readonly toasts = inject(NotificationService);
  private readonly preferences = inject(NotificationPreferenceStore);
  private readonly sound = inject(NotificationSoundService);
  private readonly tab = inject(AlertTabService);
  private started = false;

  constructor() {
    effect(() => {
      // The choice may have changed in the tab that alerted until now.
      if (this.tab.leading()) untracked(() => void this.loadPreferences());
    });
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.tab.start();
    this.listenForOpenedPopups();
    this.realtime.notificationsChanged$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => void this.onNotification(event));
    this.realtime.messageCreated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => void this.onMessage(event));
  }

  /** Also keeps this browser's registration for popups while the app is closed in step with the choice. */
  private async loadPreferences(): Promise<void> {
    if (await this.preferences.load()) {
      await this.webPush.sync(this.preferences.preference().desktopEnabled);
    }
  }

  /** A popup of the closed app was clicked while this tab was open (push-sw.js). */
  private listenForOpenedPopups(): void {
    const worker = this.document.defaultView?.navigator.serviceWorker;
    if (!worker) return;
    fromEvent<MessageEvent<{ type?: string; url?: string } | null>>(worker, 'message')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(({ data }) => {
        if (data?.type === 'open-notification' && data.url)
          void this.router.navigateByUrl(data.url);
      });
    worker.startMessages();
  }

  private async onNotification(event: NotificationsChangedEvent): Promise<void> {
    if (!this.tab.leading() || event.eventKey === CHAT_MESSAGE_EVENT) return;
    const open = () => void this.opener.open(event);

    if (event.eventKey.startsWith(CHAT_EVENT_PREFIX)) {
      const chat = await this.findChat(
        (row) =>
          `${INBOX_TYPE_PREFIX}${row.source}:${row.kind}` === event.relatedEntityType &&
          row.subjectId === event.relatedEntityId,
      );
      const tag = chat?.conversationId ?? `${event.relatedEntityType}:${event.relatedEntityId}`;
      this.alertChat(chat, { tag, title: event.title, body: event.body, open });
      return;
    }

    this.alert({ tag: event.id, title: event.title, body: event.body, open });
  }

  private async onMessage({ conversationId, message }: MessageCreatedEvent): Promise<void> {
    // Cards and system lines in a chat come with their own bell notification.
    if (!this.tab.leading() || message.kind !== 'text') return;
    if (message.authorEmployeeId === this.auth.employeeId()) return;

    const chat = await this.findChat((row) => row.conversationId === conversationId);
    const author = message.authorName ?? 'New message';
    this.alertChat(chat, {
      tag: conversationId,
      title: chat && chat.type !== 'direct' ? `${author} in ${chat.title}` : author,
      body: plainText(message.bodyHtml) || 'Sent a file',
      open: () => void this.openChat(conversationId),
    });
  }

  private alertChat(chat: InboxChatRowDto | undefined, alert: Alert): void {
    if (chat?.isMuted) return;
    if (this.inFront() && this.openConversation.conversationId() === alert.tag) return;
    if (!this.tab.claim(alert.tag, CHAT_ALERT_WINDOW_MS)) return;
    this.alert(alert);
  }

  private alert(alert: Alert): void {
    const { soundEnabled, soundKey } = this.preferences.preference();
    if (!this.showDesktopPopup(alert)) {
      this.toasts.alert({
        key: alert.tag,
        title: alert.title,
        message: alert.body,
        open: alert.open,
      });
    }
    if (soundEnabled) void this.sound.play(soundKey);
  }

  /** False when the user is in the app, or popups are off or not allowed: the in-app toast is shown instead. */
  private showDesktopPopup(alert: Alert): boolean {
    if (this.inFront() || !this.preferences.preference().desktopEnabled) return false;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
    try {
      // Silent: the page plays the chosen sound. Renotify: a replaced popup still pops up again.
      const options: NotificationOptions & { renotify: boolean } = {
        body: alert.body,
        tag: alert.tag,
        silent: true,
        renotify: true,
      };
      const popup = new Notification(alert.title, options);
      popup.onclick = () => {
        this.document.defaultView?.focus();
        popup.close();
        alert.open();
      };
      return true;
    } catch {
      // Some mobile browsers only allow popups from a service worker.
      return false;
    }
  }

  private inFront(): boolean {
    return this.document.visibilityState === 'visible' && this.document.hasFocus();
  }

  private async findChat(
    match: (row: InboxChatRowDto) => boolean,
  ): Promise<InboxChatRowDto | undefined> {
    await this.chats.ensureLoaded();
    return this.chats.rows().find(match);
  }

  private async openChat(conversationId: string): Promise<void> {
    // Looked up on click: the list may not have had a brand-new chat when its first message arrived.
    const chat = await this.findChat((row) => row.conversationId === conversationId);
    await this.router.navigate(
      chat ? ['/inbox', chat.source, chat.kind, chat.subjectId] : ['/inbox'],
    );
  }
}

function plainText(html: string): string {
  const spaced = html.replace(/<br\s*\/?>|<\/(?:p|div|li|h\d)>/gi, ' ');
  const text = (new DOMParser().parseFromString(spaced, 'text/html').body.textContent ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > MAX_BODY_LENGTH ? `${text.slice(0, MAX_BODY_LENGTH - 1)}…` : text;
}
