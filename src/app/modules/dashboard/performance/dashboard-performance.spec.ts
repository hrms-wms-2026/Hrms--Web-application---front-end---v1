import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DashboardPerformanceMarks,
  markDashboard,
  measureDashboard,
} from './dashboard-performance';

describe('dashboard performance timing', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('uses one fixed identifier-free name for every critical-path boundary', () => {
    expect(DashboardPerformanceMarks).toEqual({
      loadRequested: 'dashboard:load-requested',
      manifestStart: 'dashboard:manifest-start',
      manifestEnd: 'dashboard:manifest-end',
      chunksStart: 'dashboard:chunks-start',
      chunksSettled: 'dashboard:chunks-settled',
      dataStart: 'dashboard:data-start',
      dataSettled: 'dashboard:data-settled',
      footprintReady: 'dashboard:footprint-ready',
      revealPrepared: 'dashboard:reveal-prepared',
      revealReleased: 'dashboard:reveal-released',
      revealTimedOut: 'dashboard:reveal-timed-out',
    });
  });

  it('records marks and measures through the browser User Timing API', () => {
    const mark = vi.fn();
    const measure = vi.fn();
    vi.stubGlobal('performance', { mark, measure });

    markDashboard(DashboardPerformanceMarks.manifestStart);
    measureDashboard(
      'dashboard:manifest',
      DashboardPerformanceMarks.manifestStart,
      DashboardPerformanceMarks.manifestEnd,
    );

    expect(mark).toHaveBeenCalledWith('dashboard:manifest-start');
    expect(measure).toHaveBeenCalledWith(
      'dashboard:manifest',
      'dashboard:manifest-start',
      'dashboard:manifest-end',
    );
  });

  it('never interrupts dashboard loading when User Timing is unavailable or throws', () => {
    vi.stubGlobal('performance', undefined);
    expect(() => markDashboard(DashboardPerformanceMarks.loadRequested)).not.toThrow();
    expect(() =>
      measureDashboard(
        'dashboard:total',
        DashboardPerformanceMarks.loadRequested,
        DashboardPerformanceMarks.revealReleased,
      ),
    ).not.toThrow();

    vi.stubGlobal('performance', {
      mark: vi.fn(() => {
        throw new Error('blocked');
      }),
      measure: vi.fn(() => {
        throw new Error('blocked');
      }),
    });
    expect(() => markDashboard(DashboardPerformanceMarks.loadRequested)).not.toThrow();
    expect(() =>
      measureDashboard(
        'dashboard:total',
        DashboardPerformanceMarks.loadRequested,
        DashboardPerformanceMarks.revealReleased,
      ),
    ).not.toThrow();
  });
});
