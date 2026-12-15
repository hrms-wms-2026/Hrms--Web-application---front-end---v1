import { Injectable, signal } from '@angular/core';

/** Which chat is on screen in this tab, so a message the user is already looking at does not alert. */
@Injectable({ providedIn: 'root' })
export class OpenConversationService {
  private readonly current = signal<string | null>(null);
  readonly conversationId = this.current.asReadonly();

  set(conversationId: string | null): void {
    this.current.set(conversationId);
  }
}
