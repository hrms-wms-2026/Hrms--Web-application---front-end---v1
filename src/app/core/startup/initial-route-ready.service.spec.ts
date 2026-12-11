import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  INITIAL_ROUTE_READY_DEADLINE_MS,
  InitialRouteReadyService,
} from './initial-route-ready.service';

describe('InitialRouteReadyService', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('holds non-critical work until ready, then runs it at idle', () => {
    let idle!: () => void;
    vi.stubGlobal('requestIdleCallback', (callback: () => void) => {
      idle = callback;
      return 1;
    });
    vi.stubGlobal('cancelIdleCallback', vi.fn());
    const service = TestBed.inject(InitialRouteReadyService);
    const task = vi.fn();

    service.runNonCritical(task);
    expect(task).not.toHaveBeenCalled();
    service.markReady();
    expect(task).not.toHaveBeenCalled();
    idle();
    expect(task).toHaveBeenCalledOnce();
  });

  it('releases queued work after the safety deadline when nothing marks the route ready', () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    const service = TestBed.inject(InitialRouteReadyService);
    const task = vi.fn();
    service.runNonCritical(task);

    vi.advanceTimersByTime(INITIAL_ROUTE_READY_DEADLINE_MS - 1);
    expect(service.ready()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(service.ready()).toBe(true);
    vi.runAllTimers();
    expect(task).toHaveBeenCalledOnce();
  });

  it('runs queued work through the bounded fallback when idle callback is unavailable', () => {
    vi.stubGlobal('requestIdleCallback', undefined);
    const service = TestBed.inject(InitialRouteReadyService);
    const task = vi.fn();
    service.runNonCritical(task);
    service.markReady();

    vi.runAllTimers();
    expect(task).toHaveBeenCalledOnce();
  });
});
