import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Subject, takeUntil } from 'rxjs';
import { ConversationsApiService } from '../../data-access/conversations-api.service';

export type ChatImageState =
  { status: 'loading' } | { status: 'ready'; url: string } | { status: 'failed' };

/**
 * The open chat's pictures (attachment id → object URL), fetched through the chat's access check, once each: the
 * bubble and the full-page viewer share them. Provided by the conversation panel, which clears it when the chat changes.
 */
@Injectable()
export class ChatImageCache {
  private readonly api = inject(ConversationsApiService);
  private readonly images = signal<ReadonlyMap<string, ChatImageState>>(new Map());
  private readonly cleared = new Subject<void>();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clear());
  }

  /** null until load() is called for it. */
  state(attachmentId: string): ChatImageState | null {
    return this.images().get(attachmentId) ?? null;
  }

  /** Fetches the picture unless it is already here or on its way; a failed one is tried again. */
  load(conversationId: string, attachmentId: string): void {
    const current = this.state(attachmentId);
    if (current && current.status !== 'failed') return;
    this.set(attachmentId, { status: 'loading' });
    this.api
      .attachment(conversationId, attachmentId)
      .pipe(takeUntil(this.cleared))
      .subscribe({
        next: (blob) => this.set(attachmentId, { status: 'ready', url: URL.createObjectURL(blob) }),
        error: () => this.set(attachmentId, { status: 'failed' }),
      });
  }

  /** The file arrived but the browser could not show it. */
  markFailed(attachmentId: string): void {
    const current = this.state(attachmentId);
    if (current?.status === 'ready') URL.revokeObjectURL(current.url);
    this.set(attachmentId, { status: 'failed' });
  }

  /** Stops what is loading and frees every picture. */
  clear(): void {
    this.cleared.next();
    for (const image of this.images().values()) {
      if (image.status === 'ready') URL.revokeObjectURL(image.url);
    }
    this.images.set(new Map());
  }

  private set(attachmentId: string, state: ChatImageState): void {
    this.images.update((current) => new Map(current).set(attachmentId, state));
  }
}
