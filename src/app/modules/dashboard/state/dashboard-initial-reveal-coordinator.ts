import { DestroyRef, Injectable, InjectionToken, inject, signal } from '@angular/core';
import {
  DashboardPerformanceMarks,
  markDashboard,
  measureDashboard,
} from '../performance/dashboard-performance';

export const INITIAL_REVEAL_TIMEOUT_MS = 1_500;
export const PINNED_QUICK_ACTIONS_REVEAL_ID = 'pinned:quick-actions';
export type RevealFrameScheduler = (callback: () => void) => () => void;
export const DASHBOARD_REVEAL_FRAME_SCHEDULER = new InjectionToken<RevealFrameScheduler>(
  'DASHBOARD_REVEAL_FRAME_SCHEDULER',
  {
    factory: () => (callback) => {
      if (typeof requestAnimationFrame === 'function') {
        const id = requestAnimationFrame(callback);
        return () => cancelAnimationFrame(id);
      }
      const id = setTimeout(callback, 0);
      return () => clearTimeout(id);
    },
  },
);

export type InitialRevealPhase = 'idle' | 'prepared' | 'waiting' | 'complete' | 'timedOut';

@Injectable()
export class DashboardInitialRevealCoordinator {
  private readonly _phase = signal<InitialRevealPhase>('idle');
  private readonly _generation = signal(0);
  private readonly _unresolvedIds = signal<ReadonlySet<string>>(new Set());
  private requiredIds = new Set<string>();
  private revealTogether = true;
  private deadline: ReturnType<typeof setTimeout> | null = null;
  private cancelRelease: (() => void) | null = null;
  private readonly scheduleFrame = inject(DASHBOARD_REVEAL_FRAME_SCHEDULER);

  readonly phase = this._phase.asReadonly();
  readonly generation = this._generation.asReadonly();
  readonly unresolvedIds = this._unresolvedIds.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearTimers());
  }

  /**
   * `together` (the normal first load) holds every card back until all are ready or the time limit passes. When some
   * cards already have content to show (coming back to the dashboard), each card appears as soon as it is ready.
   */
  prepare(requiredIds: readonly string[], together = true): number {
    this.clearDeadline();
    this.clearRelease();
    const generation = this._generation() + 1;
    this._generation.set(generation);
    this.requiredIds = new Set(requiredIds);
    this.revealTogether = together;
    this._unresolvedIds.set(new Set(this.requiredIds));
    this._phase.set('prepared');
    markDashboard(DashboardPerformanceMarks.revealPrepared);
    return generation;
  }

  begin(generation: number): void {
    if (generation !== this._generation()) return;
    const phase = this._phase();
    if (phase === 'waiting' || phase === 'complete' || phase === 'timedOut') return;
    if (phase !== 'prepared') return;
    if (this._unresolvedIds().size === 0) {
      this._phase.set('waiting');
      this.scheduleRelease(generation);
      return;
    }
    if (!this.revealTogether) {
      this._phase.set('timedOut');
      this.markReleased();
      return;
    }
    this._phase.set('waiting');
    this.deadline = setTimeout(() => {
      this.deadline = null;
      if (generation === this._generation() && this._phase() === 'waiting') {
        this._phase.set('timedOut');
        markDashboard(DashboardPerformanceMarks.revealTimedOut);
        measureDashboard(
          'dashboard:reveal-wait',
          DashboardPerformanceMarks.revealPrepared,
          DashboardPerformanceMarks.revealTimedOut,
        );
      }
    }, INITIAL_REVEAL_TIMEOUT_MS);
  }

  settle(instanceId: string, generation: number): void {
    if (generation !== this._generation() || !this.requiredIds.has(instanceId)) return;
    const unresolved = this._unresolvedIds();
    if (!unresolved.has(instanceId)) return;
    const next = new Set(unresolved);
    next.delete(instanceId);
    this._unresolvedIds.set(next);
    if (this._phase() === 'waiting' && next.size === 0) {
      this.clearDeadline();
      this.scheduleRelease(generation);
    }
  }

  isSkeletonVisible(instanceId: string, generation: number): boolean {
    if (generation !== this._generation() || !this.requiredIds.has(instanceId)) return false;
    const phase = this._phase();
    if (phase === 'prepared' || phase === 'waiting') return true;
    return phase === 'timedOut' && this._unresolvedIds().has(instanceId);
  }

  reset(): void {
    this.clearTimers();
    this.requiredIds.clear();
    this._unresolvedIds.set(new Set());
    this._phase.set('idle');
  }

  private clearDeadline(): void {
    if (this.deadline === null) return;
    clearTimeout(this.deadline);
    this.deadline = null;
  }

  private clearRelease(): void {
    this.cancelRelease?.();
    this.cancelRelease = null;
  }

  private clearTimers(): void {
    this.clearDeadline();
    this.clearRelease();
  }

  private scheduleRelease(generation: number): void {
    if (this.cancelRelease !== null) return;
    let ranSynchronously = false;
    const cancel = this.scheduleFrame(() => {
      ranSynchronously = true;
      this.cancelRelease = null;
      if (
        generation !== this._generation() ||
        this._phase() !== 'waiting' ||
        this._unresolvedIds().size !== 0
      ) {
        return;
      }
      this._phase.set('complete');
      this.markReleased();
    });
    this.cancelRelease = ranSynchronously ? null : cancel;
  }

  private markReleased(): void {
    markDashboard(DashboardPerformanceMarks.revealReleased);
    measureDashboard(
      'dashboard:reveal-wait',
      DashboardPerformanceMarks.revealPrepared,
      DashboardPerformanceMarks.revealReleased,
    );
  }
}
