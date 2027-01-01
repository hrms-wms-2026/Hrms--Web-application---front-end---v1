import { effect, inject } from '@angular/core';
import { ClockService } from './clock.service';

/** Polls through the shared clock only while `active()` holds. Call in an injection context. */
export function pollWhile(active: () => boolean, periodMs: number, tick: () => void): void {
  const clock = inject(ClockService);
  effect((onCleanup) => {
    if (active()) onCleanup(clock.poll(tick, periodMs));
  });
}
