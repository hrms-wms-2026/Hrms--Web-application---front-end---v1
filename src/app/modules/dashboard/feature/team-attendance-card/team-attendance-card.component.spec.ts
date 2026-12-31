import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TeamAttendanceApiService } from '../../data-access/team-attendance-api.service';
import {
  TeamAttendanceEmployeeRow,
  TeamAttendancePreviewRow,
  TeamAttendanceSummaryResponse,
  TeamAttendanceTrendPoint,
} from '../../models/team-attendance.model';
import { TeamAttendanceStore } from '../../state/team-attendance.store';
import {
  DASHBOARD_DONUT_PX,
  DASHBOARD_MINI_DONUT_PX,
} from '../../../../shared/ui/charts/utils/dashboard-donut.util';
import { TeamAttendanceCardComponent } from './team-attendance-card.component';

class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  constructor(private readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }
  observe(): void {
    // The card observes its host; tests report sizes through trigger().
  }
  unobserve(): void {
    // Not used by the card.
  }
  disconnect(): void {
    // Nothing to release.
  }
  trigger(width: number, height: number): void {
    this.callback(
      [{ contentRect: { width, height } } as ResizeObserverEntry],
      this as unknown as ResizeObserver,
    );
  }
}

function trend(): TeamAttendanceTrendPoint[] {
  return ['26', '27', '28', '29', '30', '31']
    .map((d) => `2026-10-${d}`)
    .concat('2026-11-01')
    .map((date) => ({ date, present: 20, late: 2, absent: 1, onLeave: 2, pending: 0, rate: 95.7 }));
}

function previewRow(
  name: string,
  bucket: TeamAttendancePreviewRow['bucket'],
): TeamAttendancePreviewRow {
  return {
    employeeId: name,
    name,
    avatarFileId: null,
    department: 'Dev',
    bucket,
    clockInAt: bucket === 'late' ? '2026-10-28T09:28:00Z' : null,
  };
}

function ranked(name: string, rank: number, rate: number): TeamAttendanceEmployeeRow {
  return {
    employeeId: name,
    name,
    avatarFileId: null,
    department: 'Dev',
    days: [],
    attended: 5,
    eligibleDays: 5,
    rate,
    rank,
  };
}

const RANKING = ['Ann', 'Bob', 'Cat', 'Dan', 'Eve', 'Fay', 'Gus', 'Hal', 'Ivy', 'Jon'].map((n, i) =>
  ranked(n, i + 1, 100 - i * 5),
);

function summary(over: Partial<TeamAttendanceSummaryResponse> = {}): TeamAttendanceSummaryResponse {
  return {
    mode: 'week',
    rangeStart: '2026-10-26',
    rangeEnd: '2026-11-01',
    timezone: 'UTC',
    today: '2026-10-28',
    eligibleToday: 25,
    todayCounts: { present: 23, late: 1, absent: 1, onLeave: 0, pending: 0 },
    todayRate: 96,
    periodCounts: { present: 60, late: 6, absent: 3, onLeave: 6, pending: 0 },
    periodRate: 95.7,
    previousRate: 91.7,
    deltaPp: 4,
    trend: trend(),
    todayPreview: ['Ann', 'Bob', 'Cat', 'Dan', 'Eve', 'Fay'].map((n, i) =>
      previewRow(n, i === 0 ? 'late' : i === 1 ? 'absent' : 'present'),
    ),
    departments: [],
    teamSize: 25,
    calculatedAtUtc: '2026-10-28T10:00:00Z',
    isProvisional: true,
    departmentRates: [],
    ...over,
  };
}

describe('TeamAttendanceCardComponent', () => {
  let fixture: ComponentFixture<TeamAttendanceCardComponent>;
  let getSummary: ReturnType<typeof vi.fn>;
  let getEmployees: ReturnType<typeof vi.fn<(query: unknown) => unknown>>;
  let store: InstanceType<typeof TeamAttendanceStore>;

  function setup(data: TeamAttendanceSummaryResponse = summary()): void {
    getSummary = vi.fn(() => of(data));
    getEmployees = vi.fn((_query: unknown) =>
      of({
        items: RANKING,
        pageNumber: 1,
        pageSize: 10,
        totalCount: 25,
        totalPages: 3,
        hasNext: true,
        hasPrevious: false,
      }),
    );
    TestBed.configureTestingModule({
      imports: [TeamAttendanceCardComponent],
      providers: [
        TeamAttendanceStore,
        {
          provide: TeamAttendanceApiService,
          useValue: { getSummary, getEmployees: (query: unknown) => getEmployees(query) },
        },
      ],
    });
    store = TestBed.inject(TeamAttendanceStore);
    fixture = TestBed.createComponent(TeamAttendanceCardComponent);
    fixture.detectChanges();
  }

  /** The card's own observer is the first one created; the 2-row strip adds its own after it. */
  function resize(width: number, height: number): HTMLElement {
    FakeResizeObserver.instances[0].trigger(width, height);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** Reports the 2-row strip's size for a widget host width (the strip fills the body: host minus 32px). */
  function stripResize(hostWidth: number): void {
    FakeResizeObserver.instances.at(-1)!.trigger(hostWidth - 32, 150);
    fixture.detectChanges();
  }

  const q = (el: HTMLElement, id: string) => el.querySelector(`[data-testid=${id}]`);
  /** The text of each child element, joined by single spaces (Angular drops the whitespace between them). */
  const parts = (el: Element | null) =>
    [...(el?.children ?? [])]
      .map((c) => c.textContent?.trim())
      .filter((t) => t)
      .join(' ');

  beforeEach(() => {
    FakeResizeObserver.instances = [];
    vi.stubGlobal('ResizeObserver', FakeResizeObserver);
    vi.stubGlobal('requestAnimationFrame', undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.resetTestingModule();
  });

  it('picks the mini, xs or standard view from one component by size', () => {
    setup();
    expect(q(resize(206, 204), 'ta-mini')).toBeTruthy();
    expect(q(resize(315, 420), 'ta-layout')?.getAttribute('data-view')).toBe('xs');
    expect(q(resize(760, 420), 'ta-layout')?.getAttribute('data-view')).toBe('standard');
    expect(getSummary).toHaveBeenCalledTimes(1);
  });

  it('a 2-row card shows the donut with the rate in it, then the key, then summary cards as it widens', () => {
    setup();
    let el = resize(206, 204);
    expect(q(el, 'ta-mini')).toBeTruthy();
    expect((q(el, 'summary-strip-donut') as HTMLElement).style.width).toBe(
      `${DASHBOARD_MINI_DONUT_PX}px`,
    );
    expect(q(el, 'ta-today-rate')?.textContent?.trim()).toBe('96%');

    el = resize(1812, 204);
    stripResize(1812);
    expect(q(el, 'ta-status-bar')).toBeNull();
    expect(el.querySelector('app-donut-key')).toBeTruthy();
    expect(el.querySelectorAll('app-dashboard-summary-card').length).toBe(4);
    expect(el.textContent).toContain('Attendance rate');
    expect(el.textContent).toContain('On time off today');
  });

  it('loads the attention ranking only once its summary card is shown', () => {
    setup();
    resize(1812, 204);
    stripResize(900);
    expect(getEmployees).not.toHaveBeenCalled();
    stripResize(1812);
    expect(getEmployees).toHaveBeenCalledTimes(1);
    expect(getEmployees.mock.calls[0][0]).toMatchObject({
      sort: 'attention',
      pageSize: 3,
      page: 1,
    });
    stripResize(1700);
    expect(getEmployees).toHaveBeenCalledTimes(1);
  });

  it('a refresh keeps the attention ranking on screen until the new one arrives', () => {
    setup();
    resize(1812, 204);
    stripResize(1812);
    getEmployees.mockReturnValue(new Subject());
    store.seed(summary({ calculatedAtUtc: '2026-10-28T10:05:00Z' }));
    fixture.detectChanges();
    expect(getEmployees).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('[data-testid="summary-skeleton"]')).toBeNull();
  });

  it('a failed attention ranking fails only its own card', () => {
    setup();
    getEmployees.mockReturnValue(throwError(() => new Error('down')));
    const el = resize(1812, 204);
    stripResize(1812);
    expect(el.querySelectorAll('[data-testid="summary-retry"]').length).toBe(1);
    expect(el.querySelectorAll('app-dashboard-summary-card').length).toBe(4);
  });

  it('a summary card opens the popup at its section', () => {
    setup();
    const el = resize(1812, 204);
    stripResize(1812);
    (el.querySelector('[data-testid="summary-card"]') as HTMLElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.detailOpen()).toBe(true);
    expect(fixture.componentInstance.detailSection()).toBe('trend');
  });

  it("shows today's rate in the donut and beside it, with the change in points", () => {
    setup();
    const el = resize(350, 350);

    expect(q(el, 'ta-today-rate')?.textContent?.trim()).toBe('96%');
    expect(parts(q(el, 'ta-ring-center'))).toBe('96% today');
    expect(q(el, 'ta-delta')?.textContent?.trim()).toBe('↑ 4 pp vs last week');
  });

  it('a narrow card stacks the donut over the rate and hides the period switch and the refreshed label', () => {
    setup();
    const el = resize(315, 528);
    expect(q(el, 'ta-layout')?.getAttribute('data-view')).toBe('xs');
    expect(el.querySelector('select')).toBeNull();
    expect(q(el, 'refreshed-label')).toBeNull();
    expect(parts(q(el, 'ta-ring-center'))).toBe('96% today');
    expect(q(el, 'ta-delta')?.textContent?.trim()).toBe('↑ 4 pp vs last week');
  });

  it('growing taller adds the tiles, then the trend, then the ranking; the donut never changes', () => {
    setup();
    // 560 is too narrow for the range in the header or a card in the hero row: the plain ladder.
    const donutWidth = () => (q(fixture.nativeElement, 'ta-donut') as HTMLElement).style.width;

    let el = resize(560, 312);
    expect(q(el, 'ta-tiles')).toBeNull();
    expect(donutWidth()).toBe(`${DASHBOARD_DONUT_PX}px`);

    el = resize(560, 420);
    expect(q(el, 'ta-tiles')).toBeTruthy();
    expect(q(el, 'ta-trend')).toBeNull();

    // Taller, two summary cards take the tiles' place first; the trend then needs more height.
    el = resize(560, 528);
    expect(q(el, 'ta-tiles')).toBeNull();
    expect(q(el, 'ta-summary-row')).toBeTruthy();
    expect(q(el, 'ta-trend')).toBeNull();

    el = resize(560, 636);
    expect(q(el, 'ta-trend')).toBeTruthy();
    expect(q(el, 'ta-ranking')).toBeNull();

    el = resize(560, 744);
    expect(q(el, 'ta-ranking')).toBeTruthy();
    expect(donutWidth()).toBe(`${DASHBOARD_DONUT_PX}px`);
    expect(getEmployees).toHaveBeenLastCalledWith(
      expect.objectContaining({ sort: 'rate', page: 1, pageSize: 10, mode: 'week' }),
    );
  });

  it('keeps the donut one size in every view that shows it (the mini size on a 2x2 card)', () => {
    setup();
    for (const [w, h] of [
      [206, 204],
      [315, 312],
      [350, 350],
      [640, 350],
      [480, 640],
    ]) {
      const donut = q(resize(w, h), h === 204 ? 'summary-strip-donut' : 'ta-donut') as HTMLElement;
      const size = h === 204 ? DASHBOARD_MINI_DONUT_PX : DASHBOARD_DONUT_PX;
      expect(donut.style.width).toBe(`${size}px`);
      expect(donut.style.height).toBe(`${size}px`);
    }
  });

  it('renders a null rate as —', () => {
    setup(summary({ todayRate: null, deltaPp: null }));
    const el = resize(350, 350);

    expect(q(el, 'ta-today-rate')?.textContent?.trim()).toBe('—');
    expect(q(el, 'ta-delta')).toBeNull();
  });

  it('switching the select to Month asks the store for the month', () => {
    setup();
    const setMode = vi.spyOn(store, 'setMode');
    const select = q(resize(760, 350), 'ta-mode') as HTMLSelectElement;

    select.value = 'month';
    select.dispatchEvent(new Event('change'));

    expect(setMode).toHaveBeenCalledWith('month');
  });

  it('previous steps back, and next is disabled in the current period', () => {
    setup();
    const shift = vi.spyOn(store, 'shift');
    const el = resize(760, 350);

    (q(el, 'ta-prev') as HTMLButtonElement).click();

    expect(shift).toHaveBeenCalledWith(-1);
    expect((q(el, 'ta-next') as HTMLButtonElement).disabled).toBe(true);
  });

  it('labels a week and a month range', () => {
    setup();
    expect(q(resize(760, 350), 'ta-range')?.textContent?.trim()).toBe('26 Oct – 1 Nov');
    TestBed.resetTestingModule();
    FakeResizeObserver.instances = [];
    setup(summary({ mode: 'month', rangeStart: '2026-10-01', rangeEnd: '2026-10-31' }));
    expect(q(resize(760, 350), 'ta-range')?.textContent?.trim()).toBe('October 2026');
  });

  it('shows four status tiles on one row on a wide card, two by two on a narrow one', () => {
    setup();
    let tiles = q(resize(560, 420), 'ta-tiles') as HTMLElement;
    expect(tiles.querySelectorAll('li').length).toBe(4);
    expect(tiles.classList).toContain('ta-tiles--4');
    expect(q(tiles, 'ta-tile-late')?.textContent).toContain('Late');

    tiles = q(resize(315, 420), 'ta-tiles') as HTMLElement;
    expect(tiles.classList).not.toContain('ta-tiles--4');
  });

  it('the ranking shows as many top employees as fit, best rate first, with the top three marked', () => {
    setup();
    // The summary cards row sits above it (cards first), so 744px leaves room for two ranked people.
    let rows = [...resize(560, 744).querySelectorAll('[data-testid=ta-rank-row]')];
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Ann');
    expect(rows[0].textContent).toContain('100%');
    expect(rows[0].querySelector('.ta-rank--top')).toBeTruthy();

    rows = [...resize(560, 960).querySelectorAll('[data-testid=ta-rank-row]')];
    expect(rows.length).toBeGreaterThan(3);
    expect(getEmployees).toHaveBeenCalledTimes(1);
  });

  it('stretched sideways, the trend chart joins the donut, rate and legend in one row', () => {
    setup();
    const el = resize(1400, 312);
    const hero = q(el, 'ta-hero') as HTMLElement;

    expect(q(hero, 'ta-donut')).toBeTruthy();
    expect(q(hero, 'ta-trend')).toBeTruthy();
    expect(hero.querySelectorAll('[data-testid=ta-legend-row]').length).toBe(4);
    expect((q(el, 'ta-donut') as HTMLElement).style.width).toBe(`${DASHBOARD_DONUT_PX}px`);
  });

  it("a wide card lists today's four statuses beside the donut", () => {
    setup();
    const legend = [...resize(760, 350).querySelectorAll('[data-testid=ta-legend-row]')].map((r) =>
      parts(r),
    );

    expect(legend).toEqual(['Present 92% 23', 'Absent 4% 1', 'Late 4% 1', 'On time off 0% 0']);
  });

  it('an empty team shows the empty state', () => {
    setup(summary({ teamSize: 0 }));
    const el = resize(350, 350);

    expect(q(el, 'ta-layout')).toBeNull();
    expect(el.textContent).toContain('No one in your team yet');
  });

  it('a period with no working days says so instead of drawing the chart', () => {
    setup(
      summary({
        trend: trend().map((p) => ({
          ...p,
          present: 0,
          late: 0,
          absent: 0,
          onLeave: 0,
          rate: null,
        })),
      }),
    );
    const el = resize(760, 636);

    expect(q(el, 'ta-no-days')).toBeTruthy();
    expect(el.querySelector('app-attendance-day-chart')).toBeNull();
  });

  it('View all opens the detail dialog, which closes back to the card', () => {
    setup();
    const el = resize(760, 744);

    (q(el, 'ta-view-all') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(fixture.componentInstance.detailOpen()).toBe(true);
    expect(document.body.querySelector('[data-testid=tad-controls]')).toBeTruthy();

    fixture.componentInstance.closeDetail();
    fixture.detectChanges();
    expect(fixture.componentInstance.detailOpen()).toBe(false);
  });

  it('a tall card swaps the tiles for summary cards of what it is not already showing', () => {
    setup();
    // The trend and the ranking are on the card, so their cards are left out.
    let el = resize(560, 744);
    const titles = () =>
      [...el.querySelectorAll('[data-testid="ta-summary-row"] [data-testid="summary-title"]')].map(
        (t) => t.textContent?.trim(),
      );
    expect(q(el, 'ta-tiles')).toBeNull();
    expect(titles()).toEqual(['By department', 'On time off today']);

    // Without the ranking on the card, its attention card comes in and loads its own ranking.
    el = resize(560, 636);
    expect(titles()).toEqual(['By department', 'Needs attention']);
    expect(getEmployees).toHaveBeenCalledWith(
      expect.objectContaining({ sort: 'attention', pageSize: 3 }),
    );
  });

  it('keeps the tiles when the summary cards do not fit', () => {
    setup();
    const el = resize(560, 420);
    expect(q(el, 'ta-tiles')).toBeTruthy();
    expect(q(el, 'ta-summary-row')).toBeNull();
  });

  it('a mid-width card moves the range into the header when that makes room for the next section', () => {
    setup();
    const titles = (el: HTMLElement) =>
      [...el.querySelectorAll('[data-testid="ta-summary-row"] [data-testid="summary-title"]')].map(
        (t) => t.textContent?.trim(),
      );

    // 3 rows: the status tiles fit under the donut.
    let el = resize(642, 312);
    expect(q(el, 'ta-range-head')).toBeTruthy();
    expect(q(el, 'ta-layout')?.querySelector('[data-testid=ta-range]')).toBeNull();
    expect(q(el, 'ta-tiles')).toBeTruthy();

    // 4 rows: the summary cards, the attendance rate first.
    el = resize(642, 420);
    expect(q(el, 'ta-range-head')).toBeTruthy();
    expect(q(el, 'ta-tiles')).toBeNull();
    expect(titles(el)).toEqual(['Attendance rate', 'By department']);

    // 5 rows: up there it also makes room for the second row of the period details.
    el = resize(642, 528);
    expect(q(el, 'ta-range-head')).toBeTruthy();
    expect(q(el, 'ta-extra-row')).toBeTruthy();

    // 6 rows fit the same sections with the range above the donut, so it goes back there.
    el = resize(642, 636);
    expect(q(el, 'ta-range-head')).toBeNull();
    expect(q(el, 'ta-layout')?.querySelector('[data-testid=ta-range]')).toBeTruthy();
    expect(q(el, 'ta-trend')).toBeTruthy();
  });

  it('a card wide enough fills the hero gap with a summary card the row below does not repeat', () => {
    setup();
    const title = (root: Element | null) =>
      [...(root?.querySelectorAll('[data-testid="summary-title"]') ?? [])].map((t) =>
        t.textContent?.trim(),
      );

    let el = resize(760, 420);
    const hero = q(el, 'ta-hero');
    expect(title(q(hero as HTMLElement, 'ta-hero-card'))).toEqual(['Attendance rate']);
    expect(title(q(el, 'ta-summary-row'))).toEqual([
      'By department',
      'Needs attention',
      'On time off today',
    ]);

    // Taller, the trend shows the attendance rate itself, so the hero takes the next card.
    el = resize(760, 636);
    expect(title(q(el, 'ta-hero-card'))).toEqual(['By department']);
    expect(title(q(el, 'ta-summary-row'))).toEqual(['Needs attention', 'On time off today']);

    // Clicking it opens the popup at its section.
    (q(el, 'ta-hero-card')?.querySelector('[role=button], button') as HTMLElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.detailSection()).toBe('departments');

    // A narrower card has no room for it.
    expect(q(resize(642, 420), 'ta-hero-card')).toBeNull();
  });

  it('the donut centre reads a percentage, never a count, in every view', () => {
    setup();
    for (const [w, h] of [
      [315, 312],
      [315, 528],
      [642, 420],
      [760, 636],
      [1296, 528],
    ]) {
      expect(parts(q(resize(w, h), 'ta-ring-center'))).toBe('96% today');
    }
    expect(q(resize(206, 204), 'ta-today-rate')?.textContent?.trim()).toBe('96%');
  });

  it('a narrow 3-row card shows the legend under the donut, its statuses side by side', () => {
    setup();
    const el = resize(315, 312);
    const legend = q(el, 'ta-xs-legend');
    expect(legend).toBeTruthy();
    expect(legend?.querySelector('.dk--wrap')).toBeTruthy();
    expect([...el.querySelectorAll('[data-testid=ta-legend-row]')].map((r) => parts(r))).toEqual([
      'Present 92% 23',
      'Absent 4% 1',
      'Late 4% 1',
      'On time off 0% 0',
    ]);

    // Taller, the legend gets a row per status.
    expect(q(resize(315, 420), 'ta-xs-legend')?.querySelector('.dk--wrap')).toBeNull();
  });

  it('a wide 5-row card fills the band under the summary cards with the top of the ranking', () => {
    setup();
    const title = (root: Element | null) =>
      [...(root?.querySelectorAll('[data-testid="summary-title"]') ?? [])].map((t) =>
        t.textContent?.trim(),
      );

    // 1296 x 528 (full width, 5 rows): two ranked people fit under the cards row. The ranking stands in for the
    // popup's ranking section, so the row leaves out its Needs attention card.
    const el = resize(1296, 528);
    expect(title(q(el, 'ta-summary-row'))).toEqual(['By department', 'On time off today']);
    expect(q(el, 'ta-extra-row')).toBeNull();
    expect([...el.querySelectorAll('[data-testid=ta-rank-row]')].length).toBe(2);
    expect(getEmployees).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'rate' }));

    // A taller card lists more of them.
    expect(resize(1296, 636).querySelectorAll('[data-testid=ta-rank-row]').length).toBeGreaterThan(
      2,
    );
  });

  it('a mid-width 5-row card, too short for the trend, fills the band with a second row of the period details', () => {
    setup();
    const title = (root: Element | null) =>
      [...(root?.querySelectorAll('[data-testid="summary-title"]') ?? [])].map((t) =>
        t.textContent?.trim(),
      );

    const el = resize(642, 528);
    expect(q(el, 'ta-ranking')).toBeNull();
    expect(title(q(el, 'ta-extra-row'))).toEqual(['Late arrivals', 'Absent days']);
  });
});
