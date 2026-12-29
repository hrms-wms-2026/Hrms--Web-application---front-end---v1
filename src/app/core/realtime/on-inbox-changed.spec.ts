import {
  createEnvironmentInjector,
  EnvironmentInjector,
  runInInjectionContext,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { InboxChangedEvent } from './inbox-realtime.models';
import { InboxRealtimeService } from './inbox-realtime.service';
import { onInboxChanged } from './on-inbox-changed';

describe('onInboxChanged', () => {
  const event = (source: string): InboxChangedEvent => ({
    item: { source, kind: 'request', id: '1' },
  });

  function setup(source?: string) {
    const inboxChanged$ = new Subject<InboxChangedEvent>();
    const reconnected$ = new Subject<void>();
    TestBed.configureTestingModule({
      providers: [{ provide: InboxRealtimeService, useValue: { inboxChanged$, reconnected$ } }],
    });
    const scope = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
    const refresh = vi.fn();
    runInInjectionContext(scope, () => onInboxChanged(refresh, source));
    return { inboxChanged$, reconnected$, refresh, scope };
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('refreshes once for a burst of changes, and after a reconnect', () => {
    const { inboxChanged$, reconnected$, refresh } = setup();
    inboxChanged$.next(event('leave'));
    inboxChanged$.next(event('attendance'));
    vi.advanceTimersByTime(300);
    expect(refresh).toHaveBeenCalledTimes(1);
    reconnected$.next();
    vi.advanceTimersByTime(300);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('listens to one kind of request only, and stops with its owner', () => {
    const { inboxChanged$, refresh, scope } = setup('leave');
    inboxChanged$.next(event('attendance'));
    vi.advanceTimersByTime(300);
    expect(refresh).not.toHaveBeenCalled();
    scope.destroy();
    inboxChanged$.next(event('leave'));
    vi.advanceTimersByTime(300);
    expect(refresh).not.toHaveBeenCalled();
  });
});
