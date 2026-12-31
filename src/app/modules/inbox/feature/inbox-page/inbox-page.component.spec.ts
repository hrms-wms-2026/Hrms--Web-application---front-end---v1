import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, ParamMap } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { signal } from '@angular/core';
import { AuthStore } from '../../../../core/auth/state/auth.store';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { TrayPresenceStore } from '../../../../core/tray-presence/state/tray-presence.store';
import { InboxRealtimeService } from '../../../../core/realtime/inbox-realtime.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { InboxApiService } from '../../data-access/inbox-api.service';
import { InboxChatsApiService } from '../../data-access/inbox-chats-api.service';
import { ApprovalDelegatesApiService } from '../../data-access/approval-delegates-api.service';
import { ConversationsApiService } from '../../data-access/conversations-api.service';
import { InboxChatRowDto } from '../../models/inbox-chat.dto';
import { InboxPageComponent } from './inbox-page.component';
import { PeopleApiService } from '../../../people/data-access/people-api.service';
import { TaskApiService } from '../../../work/data-access/task-api.service';

function row(id: string, extra: Partial<InboxChatRowDto> = {}): InboxChatRowDto {
  return {
    conversationId: id,
    source: 'direct',
    kind: 'direct',
    subjectId: `pair-${id}`,
    type: 'direct',
    title: `Person ${id}`,
    otherEmployeeId: `emp-${id}`,
    avatarFileId: null,
    memberCount: 2,
    preview: 'You: hi',
    lastMessageAt: '2026-10-20T08:00:00Z',
    unread: 0,
    pending: [],
    caseItem: null,
    ...extra,
  };
}

describe('InboxPageComponent', () => {
  let chatsApi: Record<string, ReturnType<typeof vi.fn>>;
  let params: BehaviorSubject<ParamMap>;
  let query: BehaviorSubject<ParamMap>;
  let router: { navigate: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.useFakeTimers();
    chatsApi = {
      list: vi.fn(() =>
        of([
          row('c1', { unread: 2 }),
          row('c2', {
            pending: [
              { source: 'leave', kind: 'request', id: 'l1', title: 'Annual leave - Priya' },
            ],
          }),
          row('c3', {
            source: 'group',
            kind: 'group',
            subjectId: 'g3',
            type: 'group',
            title: 'Payroll review',
            otherEmployeeId: null,
            memberCount: 4,
          }),
        ]),
      ),
      forItem: vi.fn(() => of(row('c2'))),
      openDirect: vi.fn(() =>
        of({ conversationId: 'c9', source: 'direct', kind: 'direct', subjectId: 'pair-c9' }),
      ),
      createGroup: vi.fn(),
      startCaseGroup: vi.fn(),
      renameGroup: vi.fn(),
      media: vi.fn(() => of({ items: [], total: 0, page: 1, pageSize: 5, counts: {} })),
      search: vi.fn(() => of([])),
    };
    params = new BehaviorSubject(convertToParamMap({}));
    query = new BehaviorSubject(convertToParamMap({}));
    router = { navigate: vi.fn(() => Promise.resolve(true)) };
    TestBed.configureTestingModule({
      imports: [InboxPageComponent],
      providers: [
        { provide: InboxChatsApiService, useValue: chatsApi },
        {
          provide: InboxApiService,
          useValue: {
            list: vi.fn(() => of({ items: [], total: 0, page: 1, pageSize: 100 })),
            counts: vi.fn(() => of({ pendingReceived: 0, unreadMessages: 0, openAlerts: 0 })),
            kinds: vi.fn(() => of([])),
            detail: vi.fn(() => throwError(() => new Error('no detail'))),
            filters: vi.fn(() => of([])),
            personCases: vi.fn(() => of([])),
            personCaseMonths: vi.fn(() => of({ hireDate: null, months: [] })),
          },
        },
        {
          provide: InboxRealtimeService,
          useValue: {
            inboxChanged$: new Subject(),
            reconnected$: new Subject(),
            messageCreated$: new Subject(),
            participantAdded$: new Subject(),
            messageUpdated$: new Subject(),
            messageDeleted$: new Subject(),
            participantRemoved$: new Subject(),
          },
        },
        {
          provide: ConversationsApiService,
          useValue: {
            open: vi.fn(() =>
              of({
                id: 'c1',
                source: 'direct',
                kind: 'direct',
                subjectId: 'pair-c1',
                title: 'Direct message',
                projectId: null,
                participants: [],
                messages: [],
                hasMoreMessages: false,
                lastReadAt: null,
              }),
            ),
            markRead: vi.fn(() => of(undefined)),
            searchPeople: vi.fn(() => of([])),
            messages: vi.fn(),
            post: vi.fn(),
            addParticipants: vi.fn(),
          },
        },
        { provide: PeopleApiService, useValue: { listEmployees: vi.fn(() => of({ items: [] })) } },
        {
          provide: TaskApiService,
          useValue: { uploadPendingFile: vi.fn(), deletePendingFile: vi.fn(), getFileUrl: vi.fn() },
        },
        {
          provide: AuthStore,
          useValue: { authenticated: signal(false), employeeId: signal('me') },
        },
        {
          provide: PermissionService,
          useValue: { hasModule: () => false, hasPermission: () => false },
        },
        {
          provide: ApprovalDelegatesApiService,
          useValue: { list: vi.fn(() => of([])), create: vi.fn(), remove: vi.fn() },
        },
        { provide: TrayPresenceStore, useValue: { canRenderProtectedContent: () => true } },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: params.asObservable(),
            queryParamMap: query.asObservable(),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
        { provide: Router, useValue: router },
        { provide: NotificationService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
  });

  afterEach(() => vi.useRealTimers());

  async function render() {
    const fixture = TestBed.createComponent(InboxPageComponent);
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el };
  }

  it('shows the empty state and leaves the chat list to the sub-sidebar on wide screens', async () => {
    const { el } = await render();

    expect(el.querySelector('[data-testid="inbox-chat-empty"]')!.textContent).toContain(
      'Select a chat',
    );
    expect(el.querySelector('app-inbox-chat-sidebar')).toBeNull();
    expect(chatsApi['list']).toHaveBeenCalled();
  });

  it('a link to a request opens the 1-on-1 chat that carries it, with the case selected', async () => {
    await render();

    params.next(convertToParamMap({ source: 'leave', kind: 'request', id: 'l1' }));
    await vi.advanceTimersByTimeAsync(0);

    expect(chatsApi['forItem']).toHaveBeenCalledWith({
      source: 'leave',
      kind: 'request',
      id: 'l1',
    });
    expect(router.navigate).toHaveBeenCalledWith(['/inbox', 'direct', 'direct', 'pair-c2'], {
      queryParams: { case: 'leave:request:l1' },
      replaceUrl: true,
    });
  });

  it.each([
    [true, 'approve', { requestId: 'l1', afterApproval: true }],
    [false, 'approve', null],
    [true, 'escalate', null],
  ])(
    'asks to let others know only after the final approval (offered: %s, action: %s)',
    async (offered, key, expected) => {
      const { fixture } = await render();
      const ref = { source: 'leave', kind: 'request', id: 'l1' };
      const page = fixture.componentInstance as unknown as {
        store: Record<'runAction' | 'detail', () => unknown>;
        runAction(target: typeof ref, action: string, body: object): Promise<void>;
        informTarget(): unknown;
      };
      vi.spyOn(page.store, 'runAction').mockResolvedValue(true);
      vi.spyOn(page.store, 'detail').mockReturnValue({
        item: { ...ref, availableActions: offered ? [{ key: 'inform_others' }] : [] },
      });

      await page.runAction(ref, key, {});

      expect(page.informTarget()).toEqual(expected);
    },
  );

  it('opens the cover picker for your own request instead of running an action', async () => {
    const { fixture } = await render();
    const page = fixture.componentInstance as unknown as {
      store: Record<'runAction', () => unknown>;
      selectedCase: () => unknown;
      onCardAction(event: { key: string; body: object }): void;
      coverTarget(): string | null;
    };
    const run = vi.spyOn(page.store, 'runAction');
    page.selectedCase = () => ({ source: 'leave', kind: 'request', id: 'l1' });
    page.onCardAction({ key: 'choose_cover', body: {} });
    expect(page.coverTarget()).toBe('l1');
    expect(run).not.toHaveBeenCalled();
  });

  it('names the open chat in the breadcrumb; History (from the info panel) replaces the chat until "Back to chats"', async () => {
    const { fixture, el } = await render();
    expect(el.querySelector('app-breadcrumb-header')!.textContent).not.toContain('Person c1');

    params.next(convertToParamMap({ source: 'direct', kind: 'direct', id: 'pair-c1' }));
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    const crumb = el.querySelector('app-breadcrumb-header')!.textContent!;
    expect(crumb).toContain('Chats');
    expect(crumb).toContain('Person c1');
    expect(el.querySelector('[data-testid="inbox-toggle-details"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="inbox-menu"]')).toBeNull();

    (el.querySelector('[data-testid="conversation-settings"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (el.querySelector('[data-testid="chat-info-history"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('app-breadcrumb-header')!.textContent).toContain('History');

    (el.querySelector('[data-testid="inbox-history-back"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('app-breadcrumb-header')!.textContent).toContain('Person c1');
  });

  it('on wide screens the chat name in the breadcrumb opens Contact info for a 1-on-1 chat, and closes it again', async () => {
    const { fixture, el } = await render();
    params.next(convertToParamMap({ source: 'direct', kind: 'direct', id: 'pair-c1' }));
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    const name = el.querySelector('[data-testid="breadcrumb-current"]') as HTMLButtonElement;
    expect(name.textContent).toContain('Person c1');
    expect(name.getAttribute('title')).toBe('Contact info');
    name.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="chat-info-panel"]')!.textContent).toContain(
      'Contact info',
    );

    name.click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="chat-info-panel"]')).toBeNull();
  });

  it('the settings icon in the chat header (phones) opens Contact info for a 1-on-1 chat, where it can be favorited, and closes it again; the page header has none', async () => {
    chatsApi['setFavorite'] = vi.fn(() => of(undefined));
    const { fixture, el } = await render();
    params.next(convertToParamMap({ source: 'direct', kind: 'direct', id: 'pair-c1' }));
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="chat-info-panel"]')).toBeNull();

    expect(el.querySelector('[data-testid="inbox-chat-settings"]')).toBeNull();
    (el.querySelector('[data-testid="conversation-settings"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="chat-info-panel"]')!.textContent).toContain(
      'Contact info',
    );
    const favorite = el.querySelector('[data-testid="chat-info-favorite"]') as HTMLButtonElement;
    expect(favorite.textContent).toContain('Add to favorites');
    favorite.click();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(chatsApi['setFavorite']).toHaveBeenCalledWith('c1', true);
    expect(favorite.textContent).toContain('Remove from favorites');

    (el.querySelector('[data-testid="chat-info-close"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="chat-info-panel"]')).toBeNull();
    expect(el.querySelector('app-person-cases-view')).not.toBeNull();
  });

  it('a group shows its Group info in the details panel by default, with its members', async () => {
    const { fixture, el } = await render();
    params.next(convertToParamMap({ source: 'group', kind: 'group', id: 'g3' }));
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    const info = el.querySelector('[data-testid="chat-info-panel"]')!;
    expect(info.textContent).toContain('Group info');
    expect(info.textContent).toContain('Payroll review');
    expect(chatsApi['media']).toHaveBeenCalledWith('c3', null, 1, 5);
  });

  it('a 1-on-1 chat shows the month by default and switches to Ticket details when a case opens', async () => {
    const { fixture, el } = await render();
    params.next(convertToParamMap({ source: 'direct', kind: 'direct', id: 'pair-c1' }));
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    const tabs = () =>
      Array.from(
        el.querySelectorAll('[data-testid="inbox-detail-tabs"] [role="tab"]'),
      ) as HTMLButtonElement[];
    expect(tabs().map((t) => t.textContent?.trim())).toEqual([
      'Ticket details',
      expect.stringMatching(/\d{4}|This month/),
    ]);
    expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
    expect(el.querySelector('app-person-cases-view')).not.toBeNull();

    query.next(convertToParamMap({ case: 'leave:request:l1' }));
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
    expect(tabs()[0].getAttribute('aria-selected')).toBe('true');
    expect(el.querySelector('app-inbox-item-card')).not.toBeNull();
    expect(
      el.querySelector('.inbox__detail-tabs [data-testid="inbox-start-case-group"]')?.textContent,
    ).toContain('Start a group');
    expect(el.querySelector('app-inbox-item-card .card__top')).toBeNull();
    expect(el.querySelector('app-person-cases-view')).toBeNull();

    tabs()[1].click();
    fixture.detectChanges();
    expect(el.querySelector('app-person-cases-view')).not.toBeNull();
    expect(el.querySelector('app-inbox-item-card')).toBeNull();
  });

  it('a link to a case the user has no chat for says so', async () => {
    chatsApi['forItem'].mockReturnValue(throwError(() => new Error('404')));
    const { fixture, el } = await render();

    params.next(convertToParamMap({ source: 'leave', kind: 'request', id: 'zz' }));
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="inbox-chat-empty"]')!.textContent).toContain(
      'not in any of your chats',
    );
  });
});
