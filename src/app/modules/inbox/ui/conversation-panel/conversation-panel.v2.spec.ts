import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthStore } from '../../../../core/auth/state/auth.store';
import { InboxRealtimeService } from '../../../../core/realtime/inbox-realtime.service';
import { ParticipantRemovedEvent } from '../../../../core/realtime/inbox-realtime.models';
import { FileApiService } from '../../../../shared/data-access/file-api.service';
import { TaskApiService } from '../../../work/data-access/task-api.service';
import { ConversationsApiService } from '../../data-access/conversations-api.service';
import { InboxApiService } from '../../data-access/inbox-api.service';
import { InboxChatsApiService } from '../../data-access/inbox-chats-api.service';
import {
  ConversationDto,
  ConversationMessageDto,
  ConversationParticipantDto,
} from '../../models/inbox.dto';
import { InboxStore } from '../../state/inbox.store';
import { ConversationStore } from '../../state/conversation.store';
import { ConversationPanelComponent } from './conversation-panel.component';

/** FS3: roles, remove/leave, edit/delete, realtime removal, attachments, tags, export. */

const REF = { source: 'attendance', kind: 'alert', id: 'a1' };

function message(id: string, extra: Partial<ConversationMessageDto> = {}): ConversationMessageDto {
  return {
    id,
    conversationId: 'c1',
    authorEmployeeId: 'mgr',
    authorName: 'Maya',
    authorAvatarFileId: null,
    kind: 'text',
    bodyHtml: `<p>${id}</p>`,
    systemEventJson: null,
    mentionEmployeeIds: [],
    createdAt: '2026-10-13T09:00:00Z',
    ...extra,
  };
}

function person(
  employeeId: string,
  name: string,
  joinReason: 'base' | 'added' | 'viewer',
  addedBy: string | null = null,
): ConversationParticipantDto {
  return {
    employeeId,
    name,
    avatarFileId: null,
    joinReason,
    addedByEmployeeId: addedBy,
    addedAt: null,
  };
}

describe('ConversationPanelComponent (FS3)', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let inboxApi: { exportItem: ReturnType<typeof vi.fn> };
  let removed: Subject<ParticipantRemovedEvent>;
  let me: string;
  let conv: ConversationDto;

  beforeEach(() => {
    me = 'mgr';
    conv = {
      id: 'c1',
      source: 'attendance',
      kind: 'alert',
      subjectId: 'a1',
      title: 'Late clock-in',
      projectId: null,
      subjectEmployeeId: 'pat',
      participants: [
        person('pat', 'Pat', 'base'),
        person('mgr', 'Maya', 'base'),
        person('hr', 'Hana', 'viewer'),
        person('sam', 'Sam', 'added', 'mgr'),
        person('lee', 'Lee', 'added', 'sam'),
      ],
      messages: [
        message('own', { authorEmployeeId: 'mgr' }),
        message('edited', {
          authorEmployeeId: 'pat',
          authorName: 'Pat',
          editedAt: '2026-10-13T09:30:00Z',
        }),
        message('gone', {
          authorEmployeeId: 'pat',
          authorName: 'Pat',
          isDeleted: true,
          bodyHtml: '',
        }),
        message('why', { authorEmployeeId: 'pat', authorName: 'Pat', tag: 'justification' }),
        message('file', {
          attachments: [
            { id: 'att1', fileName: 'note.pdf', contentType: 'application/pdf', sizeBytes: 2048 },
          ],
        }),
      ],
      hasMoreMessages: false,
      lastReadAt: '2026-10-14T00:00:00Z',
    };
    api = {
      open: vi.fn(() => of(conv)),
      markRead: vi.fn(() => of(undefined)),
      messages: vi.fn(),
      addParticipants: vi.fn(),
      searchPeople: vi.fn(() => of([])),
      post: vi.fn((_: string, html: string) =>
        of(message('new', { authorEmployeeId: me, bodyHtml: html })),
      ),
      edit: vi.fn((_: string, id: string, html: string) =>
        of(message(id, { authorEmployeeId: me, bodyHtml: html, editedAt: '2026-10-13T10:00:00Z' })),
      ),
      deleteMessage: vi.fn(() => of(undefined)),
      react: vi.fn((_: string, id: string, emoji: string) =>
        of(message(id, { reactions: [{ emoji, employeeIds: [me] }] })),
      ),
      unreact: vi.fn((_: string, id: string) => of(message(id, { reactions: [] }))),
      removeParticipant: vi.fn(() => of(undefined)),
      leave: vi.fn(() => of(undefined)),
      attachment: vi.fn(() => of(new Blob(['x']))),
    };
    inboxApi = { exportItem: vi.fn(() => of(new Blob(['<html></html>'], { type: 'text/html' }))) };
    removed = new Subject();
    TestBed.configureTestingModule({
      imports: [ConversationPanelComponent],
      providers: [
        ConversationStore,
        { provide: ConversationsApiService, useValue: api },
        { provide: InboxApiService, useValue: inboxApi },
        { provide: InboxChatsApiService, useValue: { renameGroup: vi.fn(() => of(undefined)) } },
        { provide: FileApiService, useValue: { upload: vi.fn() } },
        {
          provide: InboxRealtimeService,
          useValue: {
            messageCreated$: new Subject(),
            participantAdded$: new Subject(),
            reconnected$: new Subject(),
            messageUpdated$: new Subject(),
            messageDeleted$: new Subject(),
            participantRemoved$: removed.asObservable(),
          },
        },
        { provide: AuthStore, useValue: { employeeId: () => me } },
        { provide: InboxStore, useValue: { loadCounts: vi.fn(() => Promise.resolve()) } },
        {
          provide: TaskApiService,
          useValue: { uploadPendingFile: vi.fn(), deletePendingFile: vi.fn(), getFileUrl: vi.fn() },
        },
      ],
    });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    // A fixed clock, 10 minutes after the fixture messages were sent (inside the 15-minute edit window).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-13T09:10:00Z'));
  });

  afterEach(() => vi.useRealTimers());

  async function render() {
    const fixture = TestBed.createComponent(ConversationPanelComponent);
    fixture.componentRef.setInput('itemRef', REF);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const q = (id: string) => el.querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
    const msg = (id: string) => el.querySelector(`[data-message-id="${id}"]`) as HTMLElement;
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, el, q, msg, settle };
  }

  it('shows (edited), the deleted placeholder, tag labels and the justification card', async () => {
    const { msg } = await render();

    expect(msg('edited').textContent).toContain('(edited)');
    expect(msg('gone').textContent).toContain('Message deleted');
    expect(msg('why').classList.contains('msg--justification')).toBe(true);
  });

  it('keeps reply/reaction quick actions and puts forward, edit and delete in the three-dot menu', async () => {
    const { msg, q, settle, fixture } = await render();

    expect(msg('edited').querySelector('[data-testid="message-react-edited"]')).not.toBeNull();
    expect(msg('edited').querySelector('[data-testid="message-more-edited"]')).not.toBeNull();
    expect(msg('gone').querySelector('[data-testid="message-menu"]')).toBeNull();
    q('message-more-own')!.click();
    await settle();
    q('menu-item-edit')!.click();
    await settle();
    const editor = fixture.nativeElement.querySelector('[data-testid="message-editor-own"]');
    expect(editor).not.toBeNull();
    await (
      fixture.componentInstance as unknown as {
        saveEdit(id: string, e: { content: string; mentions: string[] }): Promise<void>;
      }
    ).saveEdit('own', { content: '<p>fixed</p>', mentions: [] });
    await settle();
    expect(api['edit']).toHaveBeenCalledWith('c1', 'own', '<p>fixed</p>', []);
    expect(msg('own').textContent).toContain('fixed');
    expect(msg('own').textContent).toContain('(edited)');

    q('message-more-own')!.click();
    await settle();
    q('menu-item-delete-everyone')!.click();
    await settle();
    expect(api['deleteMessage']).toHaveBeenCalledWith('c1', 'own', true);
    expect(msg('own').textContent).toContain('Message deleted');
  });

  it('after 30 minutes edit and delete for everyone both disappear', async () => {
    vi.setSystemTime(new Date('2026-10-13T09:31:00Z'));
    const { q, settle } = await render();

    q('message-more-own')!.click();
    await settle();
    expect(q('menu-item-edit')).toBeNull();
    expect(q('menu-item-delete-everyone')).toBeNull();
    expect(q('message-react-own')).not.toBeNull();
  });

  it('after another participant reads the message, edit remains during 30 minutes but deletion becomes delete for me', async () => {
    conv.participants = conv.participants.map((p) =>
      p.employeeId === 'pat' ? { ...p, lastReadAt: '2026-10-13T09:05:00Z' } : p,
    );
    const { q, settle, msg } = await render();

    q('message-more-own')!.click();
    await settle();
    expect(q('menu-item-edit')).not.toBeNull();
    expect(q('menu-item-delete-everyone')).toBeNull();
    q('menu-item-delete-self')!.click();
    await settle();

    expect(api['deleteMessage']).toHaveBeenCalledWith('c1', 'own', false);
    expect(msg('own')).toBeNull();
  });

  /** jsdom's selector engine does not match emoji in attribute selectors, so chips are found by comparing the attribute. */
  function chip(root: HTMLElement, messageId: string, emoji: string): HTMLElement | undefined {
    return Array.from(root.querySelectorAll<HTMLElement>('.msg__reaction')).find(
      (b) => b.dataset['testid'] === `reaction-${messageId}-${emoji}`,
    );
  }

  it('shows each emoji with its count, marks your own, and names who reacted', async () => {
    conv.messages = [
      message('m1', {
        authorEmployeeId: 'pat',
        authorName: 'Pat',
        reactions: [
          { emoji: '👍', employeeIds: ['mgr', 'pat'] },
          { emoji: '😂', employeeIds: ['sam'] },
        ],
      }),
    ];
    const { el } = await render();

    const thumbs = chip(el, 'm1', '👍')!;
    expect(thumbs.textContent).toContain('2');
    expect(thumbs.classList).toContain('msg__reaction--mine');
    expect(thumbs.getAttribute('title')).toBe('You, Pat');
    expect(chip(el, 'm1', '😂')!.classList).not.toContain('msg__reaction--mine');
  });

  it('one reaction per person: tapping your emoji removes it, another emoji replaces it', async () => {
    conv.messages = [
      message('m1', {
        authorEmployeeId: 'pat',
        authorName: 'Pat',
        reactions: [
          { emoji: '👍', employeeIds: ['mgr'] },
          { emoji: '😂', employeeIds: ['sam'] },
        ],
      }),
    ];
    const { el, settle } = await render();

    chip(el, 'm1', '😂')!.click();
    await settle();
    expect(api['react']).toHaveBeenCalledWith('c1', 'm1', '😂');

    conv.messages = [
      message('m2', {
        authorEmployeeId: 'pat',
        reactions: [{ emoji: '👍', employeeIds: ['mgr'] }],
      }),
    ];
    const second = await render();
    chip(second.el, 'm2', '👍')!.click();
    await second.settle();
    expect(api['unreact']).toHaveBeenCalledWith('c1', 'm2');
  });

  it('the react button opens the emoji picker and the picked emoji is your reaction', async () => {
    const { q, settle, el } = await render();

    q('message-react-edited')!.click();
    await settle();
    const picker = q('message-react-picker-edited')!;
    (picker.querySelector('.ep-emoji') as HTMLButtonElement).click();
    await settle();

    expect(api['react']).toHaveBeenCalledWith('c1', 'edited', '😀');
    expect(el.querySelector('[data-testid="message-react-picker-edited"]')).toBeNull();
    expect(chip(el, 'edited', '😀')?.textContent).toContain('1');
  });

  it('a live removal of the caller switches the panel off', async () => {
    const { q, settle } = await render();

    removed.next({ conversationId: 'c1', employeeId: 'mgr' });
    await settle();

    expect(q('conversation-removed')).not.toBeNull();
  });

  it('downloads an attachment through the authenticated endpoint as a blob', async () => {
    const { q, settle } = await render();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    q('attachment-att1')!.click();
    await settle();

    expect(api['attachment']).toHaveBeenCalledWith('c1', 'att1');
    expect(URL.createObjectURL).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
    click.mockRestore();
  });

  describe('images', () => {
    const image = (id: string, extra = {}) => ({
      id,
      fileName: `${id}.png`,
      contentType: 'image/png',
      sizeBytes: 2048,
      ...extra,
    });
    const withImages = (...attachments: ReturnType<typeof image>[]) => {
      conv.messages = [message('pics', { attachments })];
    };

    it('shows an image in the bubble, and other files as a download button', async () => {
      withImages(image('p1'), {
        ...image('doc'),
        fileName: 'doc.pdf',
        contentType: 'application/pdf',
      });
      const { q, settle } = await render();
      await settle();

      expect(api['attachment']).toHaveBeenCalledTimes(1);
      expect(api['attachment']).toHaveBeenCalledWith('c1', 'p1');
      expect(q('chat-image-p1')!.querySelector('img')!.getAttribute('src')).toBe('blob:x');
      expect(q('attachment-p1')).toBeNull();
      expect(q('attachment-doc')).not.toBeNull();
    });

    it("opens an image full page, steps through the chat's images, downloads and closes", async () => {
      withImages(image('p1'), image('p2'));
      const { q, settle } = await render();
      await settle();
      const viewer = q('chat-image-viewer') as HTMLDialogElement;
      expect(viewer.open).toBe(false);

      q('chat-image-p1')!.click();
      await settle();
      expect(viewer.open).toBe(true);
      expect(viewer.textContent).toContain('p1.png');
      q('chat-image-next')!.click();
      await settle();
      expect(viewer.textContent).toContain('p2.png');
      viewer.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
      await settle();
      expect(viewer.textContent).toContain('p1.png');
      // The viewer shows what the bubbles already fetched.
      expect(api['attachment']).toHaveBeenCalledTimes(2);

      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);
      q('chat-image-download')!.click();
      expect(click).toHaveBeenCalledTimes(1);
      click.mockRestore();

      q('chat-image-close')!.click();
      await settle();
      expect(viewer.open).toBe(false);
    });

    it('waits for a click before fetching an image over 5 MB', async () => {
      withImages(image('big', { sizeBytes: 6 * 1024 * 1024 }));
      const { q, settle } = await render();
      expect(api['attachment']).not.toHaveBeenCalled();
      expect(q('chat-image-big')!.textContent).toContain('Show image (6.0 MB)');

      q('chat-image-big')!.click();
      await settle();
      expect(q('chat-image-big')!.querySelector('img')).not.toBeNull();
    });

    it('offers another try when an image does not load', async () => {
      api['attachment'].mockReturnValueOnce(throwError(() => new Error('offline')));
      withImages(image('p1'));
      const { q, settle } = await render();
      await settle();
      expect(q('chat-image-p1')!.textContent).toContain('Try again');

      q('chat-image-p1')!.click();
      await settle();
      expect(q('chat-image-p1')!.querySelector('img')).not.toBeNull();
    });

    it('keeps the images when the same chat is opened again', async () => {
      withImages(image('p1'));
      const { q, fixture, settle } = await render();
      await settle();

      fixture.componentRef.setInput('itemRef', { ...REF });
      await settle();
      await settle();

      expect(q('chat-image-p1')!.querySelector('img')).not.toBeNull();
      expect(api['attachment']).toHaveBeenCalledTimes(1);
    });

    it('frees the images when the chat closes', async () => {
      withImages(image('p1'));
      const { fixture, settle } = await render();
      await settle();
      fixture.destroy();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
    });

    it('shows no image on a deleted message', async () => {
      conv.messages = [
        message('pics', { isDeleted: true, bodyHtml: '', attachments: [image('p1')] }),
      ];
      expect((await render()).q('chat-image-p1')).toBeNull();
    });
  });

  describe('following the latest message', () => {
    /** The message list with a size of its own: jsdom has no layout. */
    async function atBottom() {
      const view = await render();
      const list = view.fixture.nativeElement.querySelector('.conv__messages') as HTMLElement;
      const box = { top: 600, height: 400 };
      Object.defineProperty(list, 'scrollHeight', { value: 1000 });
      Object.defineProperty(list, 'clientHeight', { get: () => box.height });
      Object.defineProperty(list, 'scrollTop', {
        get: () => box.top,
        set: (top: number) => (box.top = Math.min(top, 1000 - box.height)),
      });
      list.dispatchEvent(new Event('scroll'));
      /** Something in the list grows, as a loaded card or a reaction does. */
      const grow = async () => {
        list.appendChild(document.createElement('i'));
        await view.settle();
      };
      return { list, box, grow };
    }

    it('stays at the bottom while the composer takes height in steps', async () => {
      const { list, box, grow } = await atBottom();
      // The list followed the first step; the composer grew again before that scroll was reported.
      box.top = 627;
      box.height = 314;
      list.dispatchEvent(new Event('scroll'));
      await grow();
      expect(box.top).toBe(686);
    });

    it('leaves a reader who scrolled up where they are', async () => {
      const { list, box, grow } = await atBottom();
      box.top = 300;
      list.dispatchEvent(new Event('scroll'));
      await grow();
      expect(box.top).toBe(300);
    });
  });

  it('has no "Mark as justification" checkbox, even for the employee the case is about', async () => {
    me = 'pat';
    expect((await render()).q('conversation-justification')).toBeNull();
  });

  it('uploads chat attachments as conversation_attachment, at most 5 and 25 MB each', async () => {
    const files = TestBed.inject(FileApiService) as unknown as { upload: ReturnType<typeof vi.fn> };
    files.upload.mockReturnValue(
      of({
        fileId: 'f1',
        originalFileName: 'a.pdf',
        fileSizeBytes: 10,
        contentType: 'application/pdf',
      }),
    );
    const { fixture } = await render();
    const uploader = (
      fixture.componentInstance as unknown as {
        uploader: { upload(f: File): ReturnType<typeof of>; maxFiles: number; maxBytes: number };
      }
    ).uploader;
    const file = new File(['x'], 'a.pdf');

    let uploaded: unknown;
    uploader.upload(file).subscribe((v) => (uploaded = v));

    expect(files.upload).toHaveBeenCalledWith(file, 'conversation_attachment');
    expect(uploaded).toEqual({ fileId: 'f1', originalFileName: 'a.pdf', fileSizeBytes: 10 });
    expect([uploader.maxFiles, uploader.maxBytes]).toEqual([5, 25 * 1024 * 1024]);
    expect((uploader as unknown as { accept: string }).accept).toBe(
      '.pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.xls,.xlsx,.zip,.mp4,.webm,.mov,.mp3,.wav,.m4a,.ogg',
    );
  });

  it('replies to a message like a messenger: Reply shows a bar over the composer, the send carries the quoted id', async () => {
    const { fixture, q, settle } = await render();
    q('message-reply-edited')!.click();
    await settle();

    expect(q('conversation-replying')!.textContent).toContain('Replying to Pat');
    expect(q('conversation-replying')!.textContent).toContain('edited');

    await (
      fixture.componentInstance as unknown as {
        send(html: string, mentions: string[], files: string[]): Promise<void>;
      }
    ).send('<p>thanks</p>', [], []);
    await settle();
    expect(api['post']).toHaveBeenCalledWith('c1', '<p>thanks</p>', [], [], null, 'edited');
    expect(q('conversation-replying')).toBeNull();
  });

  it('cancels a reply, and offers no Reply on deleted messages', async () => {
    const { q, settle } = await render();
    expect(q('message-reply-gone')).toBeNull();

    q('message-reply-own')!.click();
    await settle();
    q('conversation-reply-cancel')!.click();
    await settle();
    expect(q('conversation-replying')).toBeNull();
  });

  it('shows the quote on a reply and jumps to the quoted message', async () => {
    conv.messages = [
      ...conv.messages,
      message('re', {
        authorEmployeeId: 'pat',
        authorName: 'Pat',
        replyTo: {
          id: 'own',
          authorEmployeeId: 'mgr',
          authorName: 'Maya',
          kind: 'text',
          excerpt: 'own',
          isDeleted: false,
        },
      }),
      message('re-gone', {
        replyTo: {
          id: 'gone',
          authorEmployeeId: 'pat',
          authorName: 'Pat',
          kind: 'text',
          excerpt: '',
          isDeleted: true,
        },
      }),
    ];
    const { msg, settle } = await render();
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;

    const quote = msg('re').querySelector('[data-testid="message-quote"]') as HTMLButtonElement;
    expect(quote.textContent).toContain('You');
    expect(quote.textContent).toContain('own');
    expect(msg('re-gone').querySelector('[data-testid="message-quote"]')!.textContent).toContain(
      'Message deleted',
    );

    quote.click();
    await settle();
    expect(scroll).toHaveBeenCalled();
    expect(msg('own').classList).toContain('msg--highlight');
  });

  it('hides the evidence markers of the old per-ticket chats', async () => {
    conv.messages = [
      message('ev', { kind: 'evidence', authorEmployeeId: null, authorName: null, bodyHtml: '' }),
    ];
    const { msg, el } = await render();
    expect(msg('ev')).toBeNull();
    expect(el.textContent).toContain('No messages yet');
  });
});
