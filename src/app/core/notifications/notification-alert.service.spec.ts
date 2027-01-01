import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { InboxChatRowDto } from '../../modules/inbox/models/inbox-chat.dto';
import { InboxChatsStore } from '../../modules/inbox/state/inbox-chats.store';
import { AuthStore } from '../auth/state/auth.store';
import {
  MessageCreatedEvent,
  NotificationsChangedEvent,
  RealtimeConversationMessage,
} from '../realtime/inbox-realtime.models';
import { InboxRealtimeService } from '../realtime/inbox-realtime.service';
import { NotificationService } from '../services/notification.service';
import { AlertTabService } from './alert-tab.service';
import { CHAT_ALERT_WINDOW_MS, NotificationAlertService } from './notification-alert.service';
import {
  DEFAULT_NOTIFICATION_PREFERENCE,
  NotificationPreference,
} from './notification-preference.model';
import { NotificationPreferenceStore } from './notification-preference.store';
import { NotificationOpenerService } from './notification-opener.service';
import { NotificationSoundService } from './notification-sound.service';
import { OpenConversationService } from './open-conversation.service';
import { WebPushService } from './web-push.service';

const row = (id: string, change: Partial<InboxChatRowDto> = {}): InboxChatRowDto => ({
  conversationId: id,
  source: 'direct',
  kind: 'direct',
  subjectId: `subject-${id}`,
  type: 'direct',
  title: 'Bala',
  otherEmployeeId: 'bala',
  avatarFileId: null,
  memberCount: 2,
  preview: null,
  lastMessageAt: null,
  unread: 0,
  pending: [],
  caseItem: null,
  ...change,
});

const approval: NotificationsChangedEvent = {
  id: 'n-1',
  title: 'Approval needed',
  body: 'Bala asked about "Q4 plan"',
  eventKey: 'work_approval_requested',
  relatedEntityType: 'work_approval_request',
  relatedEntityId: 'r-1',
  createdAt: '2026-12-07T09:30:00Z',
};

const mention = (conversationId: string): NotificationsChangedEvent => ({
  ...approval,
  id: 'n-2',
  title: 'You were mentioned',
  eventKey: 'conversation_mentioned',
  relatedEntityType: 'inbox:direct:direct',
  relatedEntityId: `subject-${conversationId}`,
});

class FakePopup {
  static permission: NotificationPermission = 'default';
  static shown: FakePopup[] = [];
  onclick: (() => void) | null = null;
  close = vi.fn();
  constructor(
    readonly title: string,
    readonly options: NotificationOptions,
  ) {
    FakePopup.shown.push(this);
  }
}

describe('NotificationAlertService', () => {
  const start = new Date('2026-12-07T09:30:00Z').getTime();
  let now = start;

  beforeEach(() => {
    now = start;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    FakePopup.permission = 'default';
    FakePopup.shown = [];
    vi.stubGlobal('Notification', FakePopup);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function setup(
    options: {
      rows?: InboxChatRowDto[];
      preference?: Partial<NotificationPreference>;
      leading?: boolean;
      preferenceLoads?: boolean;
      inFront?: boolean;
    } = {},
  ) {
    const realtime = {
      notificationsChanged$: new Subject<NotificationsChangedEvent>(),
      messageCreated$: new Subject<MessageCreatedEvent>(),
    };
    const play = vi.fn().mockResolvedValue(true);
    const openNotification = vi.fn().mockResolvedValue(undefined);
    const syncWebPush = vi.fn().mockResolvedValue(undefined);
    const routerNavigate = vi.fn().mockResolvedValue(true);
    const loadPreference = vi.fn().mockResolvedValue(options.preferenceLoads ?? true);
    const leading = signal(options.leading ?? true);
    vi.spyOn(document, 'hasFocus').mockReturnValue(options.inFront ?? true);
    const claimed = new Map<string, number>();
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthStore, useValue: { employeeId: () => 'me' } },
        { provide: InboxRealtimeService, useValue: realtime },
        {
          provide: InboxChatsStore,
          useValue: {
            ensureLoaded: () => Promise.resolve(),
            rows: () => options.rows ?? [row('c-1'), row('c-2')],
          },
        },
        { provide: NotificationOpenerService, useValue: { open: openNotification } },
        { provide: WebPushService, useValue: { sync: syncWebPush } },
        { provide: Router, useValue: { navigate: routerNavigate } },
        {
          provide: NotificationPreferenceStore,
          useValue: {
            preference: () => ({ ...DEFAULT_NOTIFICATION_PREFERENCE, ...options.preference }),
            load: loadPreference,
          },
        },
        { provide: NotificationSoundService, useValue: { play } },
        {
          provide: AlertTabService,
          useValue: {
            leading,
            start: vi.fn(),
            claim: (key: string, windowMs: number) => {
              const last = claimed.get(key);
              if (last !== undefined && Date.now() - last < windowMs) return false;
              claimed.set(key, Date.now());
              return true;
            },
          },
        },
      ],
    });
    TestBed.inject(NotificationAlertService).start();
    const toasts = TestBed.inject(NotificationService);
    const settle = () => new Promise<void>((resolve) => setTimeout(resolve));
    const message = async (
      conversationId: string,
      change: Partial<RealtimeConversationMessage> = {},
    ) => {
      realtime.messageCreated$.next({
        conversationId,
        message: {
          id: 'm',
          conversationId,
          authorEmployeeId: 'bala',
          authorName: 'Bala',
          authorAvatarFileId: null,
          kind: 'text',
          bodyHtml: '<p>Hello</p><p>there &amp; all</p>',
          systemEventJson: null,
          mentionEmployeeIds: [],
          createdAt: '2026-12-07T09:30:00Z',
          ...change,
        },
      });
      await settle();
    };
    const notify = async (event: NotificationsChangedEvent) => {
      realtime.notificationsChanged$.next(event);
      await settle();
    };
    return {
      toasts,
      play,
      openNotification,
      syncWebPush,
      routerNavigate,
      message,
      notify,
      leading,
      loadPreference,
    };
  }

  it('shows a clickable toast and plays the chosen sound for a bell notification', async () => {
    const { toasts, play, openNotification, notify } = setup({
      preference: { soundKey: 'bell' },
    });
    await notify(approval);

    expect(toasts.notifications()).toEqual([
      expect.objectContaining({ title: 'Approval needed', message: approval.body }),
    ]);
    expect(play).toHaveBeenCalledExactlyOnceWith('bell');

    toasts.notifications()[0].open?.();
    expect(openNotification).toHaveBeenCalledWith(approval);
  });

  it.each([true, false])(
    'registers this browser for popups after closing as the user chose (%s)',
    async (desktopEnabled) => {
      const { syncWebPush } = setup({ preference: { desktopEnabled } });
      TestBed.tick();
      await vi.waitFor(() => expect(syncWebPush).toHaveBeenCalledExactlyOnceWith(desktopEnabled));
    },
  );

  it('leaves the registration alone while the choice is not known', async () => {
    const { syncWebPush, loadPreference } = setup({ preferenceLoads: false });
    TestBed.tick();
    await vi.waitFor(() => expect(loadPreference).toHaveBeenCalled());
    await Promise.resolve();
    expect(syncWebPush).not.toHaveBeenCalled();
  });

  it('keeps the popup but plays nothing when the sound is off', async () => {
    const { toasts, play, notify } = setup({ preference: { soundEnabled: false } });
    await notify(approval);
    expect(toasts.notifications()).toHaveLength(1);
    expect(play).not.toHaveBeenCalled();
  });

  it('alerts once for 5 messages in 10 seconds, and again after a minute', async () => {
    const { toasts, play, message } = setup();
    for (let i = 0; i < 5; i++) {
      await message('c-1');
      now += 2_000;
    }
    expect(toasts.notifications()).toHaveLength(1);
    expect(play).toHaveBeenCalledTimes(1);

    now = start + CHAT_ALERT_WINDOW_MS;
    await message('c-1', { bodyHtml: '<p>Later</p>' });
    // The new popup replaces the old one.
    expect(toasts.notifications().map((t) => t.message)).toEqual(['Later']);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('alerts separately for two conversations', async () => {
    const { toasts, message } = setup();
    await message('c-1');
    await message('c-2');
    expect(toasts.notifications()).toHaveLength(2);
  });

  it('shows readable text and opens the chat on click', async () => {
    const { toasts, routerNavigate, message } = setup({
      rows: [row('c-1', { type: 'group', source: 'group', kind: 'group', title: 'Design' })],
    });
    await message('c-1');
    const [toast] = toasts.notifications();
    expect(toast).toMatchObject({ title: 'Bala in Design', message: 'Hello there & all' });
    toast.open?.();
    await vi.waitFor(() =>
      expect(routerNavigate).toHaveBeenCalledWith(['/inbox', 'group', 'group', 'subject-c-1']),
    );
  });

  it('stays quiet for a muted chat, also when mentioned in it', async () => {
    const { toasts, play, message, notify } = setup({ rows: [row('c-1', { isMuted: true })] });
    await message('c-1');
    await notify(mention('c-1'));
    expect(toasts.notifications()).toHaveLength(0);
    expect(play).not.toHaveBeenCalled();
  });

  it('stays quiet for my own messages and for cards and system lines', async () => {
    const { toasts, message } = setup();
    await message('c-1', { authorEmployeeId: 'me' });
    await message('c-1', { kind: 'system' });
    await message('c-1', { kind: 'case' });
    expect(toasts.notifications()).toHaveLength(0);
  });

  it('stays quiet for the chat on screen, but not when the window is behind another one', async () => {
    const { toasts, message } = setup();
    TestBed.inject(OpenConversationService).set('c-1');
    await message('c-1');
    expect(toasts.notifications()).toHaveLength(0);

    vi.spyOn(document, 'hasFocus').mockReturnValue(false);
    await message('c-1');
    expect(toasts.notifications()).toHaveLength(1);
  });

  it('alerts once for a message that also mentions me', async () => {
    const { toasts, play, message, notify } = setup();
    await message('c-1');
    await notify(mention('c-1'));
    expect(toasts.notifications()).toHaveLength(1);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('ignores the bell event for chat messages', async () => {
    const { toasts, notify } = setup();
    await notify({ ...approval, eventKey: 'conversation_message_received' });
    expect(toasts.notifications()).toHaveLength(0);
  });

  it('does nothing in a tab that is not the alert tab', async () => {
    const { toasts, play, message, notify } = setup({ leading: false });
    await message('c-1');
    await notify(approval);
    expect(toasts.notifications()).toHaveLength(0);
    expect(play).not.toHaveBeenCalled();
  });

  it('reloads the preferences when it becomes the alert tab', () => {
    const { leading, loadPreference } = setup({ leading: false });
    TestBed.tick();
    expect(loadPreference).not.toHaveBeenCalled();
    leading.set(true);
    TestBed.tick();
    expect(loadPreference).toHaveBeenCalledTimes(1);
  });

  describe('when the app is in the background', () => {
    it('shows a silent desktop popup instead of the toast, plus the sound', async () => {
      FakePopup.permission = 'granted';
      const { toasts, play, routerNavigate, message } = setup({ inFront: false });
      await message('c-1');
      expect(toasts.notifications()).toHaveLength(0);
      expect(FakePopup.shown).toHaveLength(1);
      expect(FakePopup.shown[0].options).toMatchObject({ tag: 'c-1', silent: true });
      expect(play).toHaveBeenCalledTimes(1);

      FakePopup.shown[0].onclick?.();
      expect(FakePopup.shown[0].close).toHaveBeenCalled();
      await vi.waitFor(() => expect(routerNavigate).toHaveBeenCalled());
    });

    it('falls back to the toast when popups are turned off or not allowed', async () => {
      FakePopup.permission = 'granted';
      const off = setup({ inFront: false, preference: { desktopEnabled: false } });
      await off.notify(approval);
      FakePopup.permission = 'denied';
      await off.notify({ ...approval, id: 'n-9' });
      expect(FakePopup.shown).toHaveLength(0);
      expect(off.toasts.notifications()).toHaveLength(2);
    });
  });
});
