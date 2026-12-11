import { DestroyRef, Injectable, inject, signal } from '@angular/core';

const IDLE_TIMEOUT_MS = 1_000;
/**
 * Safety net: deferred startup work (profile, notifications, inbox counts, drafts, announcements) runs by this
 * time even if no route ever marks itself ready, so a missed markReady() can only delay it, never block it.
 */
export const INITIAL_ROUTE_READY_DEADLINE_MS = 3_000;

@Injectable({ providedIn: 'root' })
export class InitialRouteReadyService {
  private readonly _ready = signal(false);
  private readonly queued: (() => void)[] = [];

  readonly ready = this._ready.asReadonly();

  constructor() {
    const deadline = setTimeout(() => this.markReady(), INITIAL_ROUTE_READY_DEADLINE_MS);
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(deadline);
      this.queued.length = 0;
    });
  }

  markReady(): void {
    if (this._ready()) return;
    this._ready.set(true);
    const tasks = this.queued.splice(0);
    tasks.forEach((task) => this.schedule(task));
  }

  runNonCritical(task: () => void): void {
    if (!this._ready()) {
      this.queued.push(task);
      return;
    }
    this.schedule(task);
  }

  private schedule(task: () => void): void {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => task(), { timeout: IDLE_TIMEOUT_MS });
      return;
    }
    setTimeout(task, 0);
  }
}
