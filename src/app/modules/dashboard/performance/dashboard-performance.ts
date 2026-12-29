export const DashboardPerformanceMarks = {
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
} as const;

export type DashboardPerformanceMark =
  (typeof DashboardPerformanceMarks)[keyof typeof DashboardPerformanceMarks];

export function markDashboard(name: DashboardPerformanceMark): void {
  try {
    globalThis.performance?.mark?.(name);
  } catch {
    // Performance diagnostics must never interrupt dashboard loading.
  }
}

export function measureDashboard(
  name: string,
  start: DashboardPerformanceMark,
  end: DashboardPerformanceMark,
): void {
  try {
    globalThis.performance?.measure?.(name, start, end);
  } catch {
    // Missing marks and restricted User Timing implementations are harmless.
  }
}
