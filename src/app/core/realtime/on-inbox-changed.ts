import { inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, filter, map, merge } from 'rxjs';
import { InboxRealtimeService } from './inbox-realtime.service';

const DEBOUNCE_MS = 300;

/**
 * Runs `refresh` when a request of the signed-in user changed somewhere (someone else decided it, it was
 * cancelled), and after the live connection comes back. Call it in a constructor: it stops with the caller.
 * `source` limits it to one kind of request, such as 'leave'.
 */
export function onInboxChanged(refresh: () => void, source?: string): void {
  const realtime = inject(InboxRealtimeService);
  merge(
    realtime.inboxChanged$.pipe(
      filter((event) => !source || event.item.source === source),
      map(() => undefined),
    ),
    realtime.reconnected$,
  )
    .pipe(debounceTime(DEBOUNCE_MS), takeUntilDestroyed())
    .subscribe(refresh);
}
