import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DashboardInitialRevealCoordinator,
  DASHBOARD_REVEAL_FRAME_SCHEDULER,
  INITIAL_REVEAL_TIMEOUT_MS,
} from './dashboard-initial-reveal-coordinator';
import { DashboardPerformanceMarks } from '../performance/dashboard-performance';

describe('DashboardInitialRevealCoordinator', () => {
  let coordinator: DashboardInitialRevealCoordinator;
  let frames: (() => void)[];

  beforeEach(() => {
    vi.useFakeTimers();
    frames = [];
    TestBed.configureTestingModule({
      providers: [
        DashboardInitialRevealCoordinator,
        {
          provide: DASHBOARD_REVEAL_FRAME_SCHEDULER,
          useValue: (callback: () => void) => {
            frames.push(callback);
            return () => {
              frames = frames.filter((queued) => queued !== callback);
            };
          },
        },
      ],
    });
    coordinator = TestBed.inject(DashboardInitialRevealCoordinator);
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows each card as soon as it is ready when it is not a joint reveal', () => {
    const generation = coordinator.prepare(['remembered', 'slow'], false);
    coordinator.settle('remembered', generation);
    coordinator.begin(generation);

    expect(coordinator.isSkeletonVisible('remembered', generation)).toBe(false);
    expect(coordinator.isSkeletonVisible('slow', generation)).toBe(true);
    coordinator.settle('slow', generation);
    expect(coordinator.isSkeletonVisible('slow', generation)).toBe(false);
  });

  it('marks preparation and an immediate all-settled release', () => {
    const mark = vi.fn();
    const measure = vi.fn();
    vi.stubGlobal('performance', { mark, measure });

    const generation = coordinator.prepare(['card-a']);
    coordinator.begin(generation);
    coordinator.settle('card-a', generation);
    expect(coordinator.phase()).toBe('waiting');
    frames.shift()!();

    expect(mark.mock.calls.map(([name]) => name)).toEqual([
      DashboardPerformanceMarks.revealPrepared,
      DashboardPerformanceMarks.revealReleased,
    ]);
    expect(measure).toHaveBeenCalledWith(
      'dashboard:reveal-wait',
      DashboardPerformanceMarks.revealPrepared,
      DashboardPerformanceMarks.revealReleased,
    );
  });

  it('marks the fail-open boundary separately when the reveal deadline wins', () => {
    const mark = vi.fn();
    vi.stubGlobal('performance', { mark, measure: vi.fn() });

    const generation = coordinator.prepare(['card-a']);
    coordinator.begin(generation);
    vi.advanceTimersByTime(INITIAL_REVEAL_TIMEOUT_MS);

    expect(mark.mock.calls.map(([name]) => name)).toEqual([
      DashboardPerformanceMarks.revealPrepared,
      DashboardPerformanceMarks.revealTimedOut,
    ]);
  });

  it('starts the 1500ms deadline only after the skeleton paint signal', () => {
    const generation = coordinator.prepare(['card-a']);

    vi.advanceTimersByTime(INITIAL_REVEAL_TIMEOUT_MS);
    expect(coordinator.phase()).toBe('prepared');

    coordinator.begin(generation);
    vi.advanceTimersByTime(INITIAL_REVEAL_TIMEOUT_MS - 1);
    expect(coordinator.phase()).toBe('waiting');
    vi.advanceTimersByTime(1);
    expect(coordinator.phase()).toBe('timedOut');
  });

  it('prepare_creates_a_new_generation_with_the_exact_required_set', () => {
    const first = coordinator.prepare(['card-b', 'card-a', 'card-a']);
    const second = coordinator.prepare(['card-c']);

    expect(first).toBe(1);
    expect(second).toBe(2);
    expect(coordinator.phase()).toBe('prepared');
    expect([...coordinator.unresolvedIds()]).toEqual(['card-c']);
    expect(coordinator.isSkeletonVisible('card-c', second)).toBe(true);
    expect(coordinator.isSkeletonVisible('card-a', first)).toBe(false);
  });

  it('settlement_before_skeleton_paint_is_retained_and_releases on one frame', () => {
    const generation = coordinator.prepare(['card-a', 'card-b']);

    coordinator.settle('card-a', generation);
    coordinator.settle('card-b', generation);
    coordinator.begin(generation);
    expect(coordinator.phase()).toBe('waiting');
    frames.shift()!();

    expect(coordinator.phase()).toBe('complete');
    expect(coordinator.unresolvedIds().size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('all_ids_settling_cancels_the_deadline_and_completes_without_a_minimum_wait', () => {
    const generation = coordinator.prepare(['card-a', 'card-b']);
    coordinator.begin(generation);

    coordinator.settle('card-a', generation);
    coordinator.settle('card-b', generation);
    expect(coordinator.phase()).toBe('waiting');
    expect(frames).toHaveLength(1);
    frames.shift()!();

    expect(coordinator.phase()).toBe('complete');
    expect(coordinator.isSkeletonVisible('card-a', generation)).toBe(false);
    expect(coordinator.isSkeletonVisible('card-b', generation)).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('deadline_at_1500ms_releases_settled_ids_but_keeps_unresolved_ids_covered', () => {
    const generation = coordinator.prepare(['card-a', 'card-b']);
    coordinator.begin(generation);
    coordinator.settle('card-a', generation);

    vi.advanceTimersByTime(INITIAL_REVEAL_TIMEOUT_MS - 1);
    expect(coordinator.phase()).toBe('waiting');
    expect(coordinator.isSkeletonVisible('card-a', generation)).toBe(true);
    expect(coordinator.isSkeletonVisible('card-b', generation)).toBe(true);

    vi.advanceTimersByTime(1);
    expect(coordinator.phase()).toBe('timedOut');
    expect([...coordinator.unresolvedIds()]).toEqual(['card-b']);
    expect(coordinator.isSkeletonVisible('card-a', generation)).toBe(false);
    expect(coordinator.isSkeletonVisible('card-b', generation)).toBe(true);
  });

  it('late_settlement_after_timeout_reveals_only_that_unresolved_id', () => {
    const generation = coordinator.prepare(['card-a', 'card-b']);
    coordinator.begin(generation);
    vi.advanceTimersByTime(INITIAL_REVEAL_TIMEOUT_MS);

    coordinator.settle('card-a', generation);

    expect(coordinator.phase()).toBe('timedOut');
    expect(coordinator.isSkeletonVisible('card-a', generation)).toBe(false);
    expect(coordinator.isSkeletonVisible('card-b', generation)).toBe(true);
    expect([...coordinator.unresolvedIds()]).toEqual(['card-b']);
  });

  it('old_generation_settlement_cannot_release_a_replacement_generation', () => {
    const oldGeneration = coordinator.prepare(['same-card']);
    coordinator.begin(oldGeneration);
    const replacementGeneration = coordinator.prepare(['same-card']);
    coordinator.begin(replacementGeneration);

    coordinator.settle('same-card', oldGeneration);

    expect(coordinator.phase()).toBe('waiting');
    expect([...coordinator.unresolvedIds()]).toEqual(['same-card']);
    expect(coordinator.isSkeletonVisible('same-card', replacementGeneration)).toBe(true);
  });

  it('reset_and_destroy_cancel_the_deadline', () => {
    let generation = coordinator.prepare(['card-a']);
    coordinator.begin(generation);
    expect(vi.getTimerCount()).toBe(1);

    coordinator.reset();
    expect(coordinator.phase()).toBe('idle');
    expect(coordinator.unresolvedIds().size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);

    generation = coordinator.prepare(['card-b']);
    coordinator.begin(generation);
    expect(vi.getTimerCount()).toBe(1);
    TestBed.resetTestingModule();
    expect(vi.getTimerCount()).toBe(0);
  });
});
