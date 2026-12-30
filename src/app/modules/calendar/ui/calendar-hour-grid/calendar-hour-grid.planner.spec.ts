import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { Mock, MockInstance, vi } from 'vitest';
import { PeopleApiService } from '../../../people/data-access/people-api.service';
import { CalendarEventResponse } from '../../models/calendar-event.model';
import {
  PlannerRangeBlockView,
  PlannerWorkWindow,
} from '../../../work/planner/models/planner.models';
import { PlannerDragService } from '../../state/planner-drag.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { CalendarHourGridComponent } from './calendar-hour-grid.component';

/** Planner = Calendar (2026-10-27 design, sections 4.3-4.5): blocks, bands, overlap and pointer drag in the hour grid. */

const TODAY = '2026-11-02';
const PAST = '2026-11-01';
const at = (date: string, hhmm: string) => `${date}T${hhmm}:00Z`;

function block(
  id: string,
  date: string,
  from: string,
  to: string,
  extra: Partial<PlannerRangeBlockView> = {},
): PlannerRangeBlockView {
  const minutes = (Date.parse(at(date, to)) - Date.parse(at(date, from))) / 60000;
  return {
    id,
    taskId: `task-${id}`,
    projectId: 'p1',
    taskTitle: `Block ${id}`,
    startAt: at(date, from),
    endAt: at(date, to),
    plannedMinutes: minutes,
    actualMinutes: 15,
    stillAssigned: true,
    ...extra,
  };
}

function meeting(id: string, date: string, from: string, to: string): CalendarEventResponse {
  return {
    id,
    title: id,
    description: null,
    startDate: at(date, from),
    endDate: at(date, to),
    sourceType: 'manual',
    color: null,
    recurrence: 'none',
    isAllDay: false,
    timezone: 'UTC',
    eventStatus: null,
    isPrivate: false,
    location: null,
    meetingLink: null,
    externalSource: null,
    createdById: 'u1',
    isRecurringOccurrence: false,
    recurrenceMasterId: null,
    originalStart: null,
    participants: null,
    itemKind: 'meeting',
  } as CalendarEventResponse;
}

const window9to17: PlannerWorkWindow = {
  workStart: '09:00:00',
  workEnd: '17:00:00',
  breakMinutes: 60,
  breakStart: '12:30:00',
  isWorkingDay: true,
  workingMinutes: 420,
};

const ptr = (type: string, clientX: number, clientY: number): Event => {
  const e = new Event(type, { bubbles: true }) as Event & {
    button: number;
    clientX: number;
    clientY: number;
    pointerId: number;
  };
  e.button = 0;
  e.clientX = clientX;
  e.clientY = clientY;
  e.pointerId = 1;
  return e;
};

describe('CalendarHourGridComponent planner layer', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<CalendarHourGridComponent>>;
  let drag: PlannerDragService;
  const q = (sel: string): HTMLElement | null => fixture.nativeElement.querySelector(sel);
  const qa = (sel: string): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(sel));

  function render(
    blocks: Record<string, PlannerRangeBlockView[]>,
    events: CalendarEventResponse[] = [],
  ): void {
    fixture.componentRef.setInput('events', events);
    fixture.componentRef.setInput('blocks', new Map(Object.entries(blocks)));
    fixture.detectChanges();
    // jsdom has no layout: column i spans x [i*100, i*100+100) and 1px == 1 minute over a 1440px day.
    qa('[data-testid="calendar-hour-day-column"]').forEach((col, i) => {
      vi.spyOn(col, 'getBoundingClientRect').mockReturnValue({
        top: 0,
        bottom: 1440,
        left: i * 100,
        right: i * 100 + 100,
        width: 100,
        height: 1440,
        x: i * 100,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect);
      Object.defineProperty(col, 'scrollHeight', { value: 1440, configurable: true });
    });
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CalendarHourGridComponent],
      providers: [
        {
          provide: PeopleApiService,
          useValue: {
            getEmployeeIdentity: vi.fn((id: string) => of({ id, name: id, avatarFileId: null })),
          },
        },
      ],
    }).compileComponents();
    drag = TestBed.inject(PlannerDragService);
    drag.end();
    fixture = TestBed.createComponent(CalendarHourGridComponent);
    fixture.componentRef.setInput('days', [PAST, TODAY]);
    fixture.componentRef.setInput('timezone', 'UTC');
    fixture.componentRef.setInput('editableDates', new Set([TODAY]));
    fixture.componentRef.setInput(
      'workWindows',
      new Map([
        [TODAY, window9to17],
        [PAST, window9to17],
      ]),
    );
  });

  it('draws "Pending time off" outlined and "Time off" solid, with different labels', () => {
    fixture.componentRef.setInput('leaves', [
      {
        id: 'l1',
        startAt: `${TODAY}T09:00:00Z`,
        endAt: `${TODAY}T11:00:00Z`,
        status: 'pending',
        typeName: 'Annual',
      },
      {
        id: 'l2',
        startAt: `${TODAY}T13:00:00Z`,
        endAt: `${TODAY}T14:00:00Z`,
        status: 'approved',
        typeName: 'Annual',
      },
    ]);
    render({});

    const [pending, approved] = qa('[data-testid="planner-leave"]');
    expect(pending.textContent!.trim()).toBe('Pending time off');
    expect(pending.classList.contains('planner-leave--pending')).toBe(true);
    expect(pending.style.top).toBe(`${(540 / 1440) * 100}%`);
    expect(pending.style.height).toBe(`${(120 / 1440) * 100}%`);
    expect(approved.textContent!.trim()).toBe('Time off');
    expect(approved.classList.contains('planner-leave--pending')).toBe(false);
  });

  it('draws a block with a height proportional to its length and its times', () => {
    render({ [TODAY]: [block('a', TODAY, '09:00', '10:30')] });

    const el = q('[data-testid="planner-block"]')!;
    expect(el.style.height).toBe(`${(90 / 1440) * 100}%`);
    expect(el.textContent).toContain('Block a');
    expect(el.textContent).toContain('09:00–10:30');
    expect(el.textContent).toContain('1h 30m');
    expect(el.getAttribute('title')).toBe('Block a · 09:00–10:30 · 1h 30m planned · 15m actual');
  });

  it('a task block carries a left accent bar, its time on top, then title and project', () => {
    render({ [TODAY]: [block('a', TODAY, '09:00', '10:30', { projectName: 'Portal' })] });

    const el = q('[data-testid="planner-block"]')!;
    expect(el.querySelector('[data-testid="planner-block-accent"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="block-time"]')!.textContent).toContain('09:00–10:30');
    expect(el.querySelector('[data-testid="planner-block-project"]')!.textContent!.trim()).toBe(
      'Portal',
    );
  });

  it('a block takes its kind: data-kind, the kind colour on its bar, the icon, and "category · project" below', () => {
    render({
      [TODAY]: [
        block('a', TODAY, '09:00', '10:30', {
          projectName: 'Portal',
          categoryName: 'bug',
          categoryKind: 'bug',
        }),
      ],
    });

    const el = q('[data-testid="planner-block"]')!;
    expect(el.getAttribute('data-kind')).toBe('bug');
    expect(el.querySelector('[data-testid="planner-block-accent"]')!.className).toContain(
      'bg-red-600',
    );
    expect(el.className).toContain('bg-red-50');
    expect(el.querySelector('[data-testid="task-kind-icon"]')!.getAttribute('data-kind')).toBe(
      'bug',
    );
    expect(el.querySelector('[data-testid="planner-block-project"]')!.textContent!.trim()).toBe(
      'bug · Portal',
    );
  });

  it('a block with no category is a plain task, and shows just its project', () => {
    render({ [TODAY]: [block('a', TODAY, '09:00', '10:30', { projectName: 'Portal' })] });

    const el = q('[data-testid="planner-block"]')!;
    expect(el.getAttribute('data-kind')).toBe('task');
    expect(el.querySelector('[data-testid="planner-block-project"]')!.textContent!.trim()).toBe(
      'Portal',
    );
  });

  it('a block from an older API without a project name draws no project line', () => {
    render({ [TODAY]: [block('a', TODAY, '09:00', '10:30')] });

    expect(q('[data-testid="planner-block-project"]')).toBeNull();
  });

  it('a meeting block shows its time, title, location and its people as avatars', () => {
    const m = {
      ...meeting('Product review', TODAY, '14:00', '15:00'),
      location: 'Room 4',
      participants: [
        { employeeId: 'e1', employeeName: 'A', responseStatus: 'accepted' },
        { employeeId: 'e2', employeeName: 'B', responseStatus: 'pending' },
      ],
    };
    const opened = vi.fn();
    fixture.componentInstance.eventClick.subscribe(opened);
    render({}, [m as CalendarEventResponse]);

    const el = q('[data-testid="calendar-meeting-block"]')!;
    expect(el.querySelector('[data-testid="block-time"]')!.textContent).toContain('14:00–15:00');
    expect(el.textContent).toContain('Product review');
    expect(el.textContent).toContain('Room 4');
    expect(el.querySelectorAll('app-employee-avatar').length).toBe(2);
    expect(el.querySelector('[data-testid="avatar-stack-more"]')).toBeNull();
    el.click();
    expect(opened).toHaveBeenCalledWith('Product review');
  });

  it('a meeting with no participants draws no avatar row', () => {
    render({}, [meeting('Solo', TODAY, '14:00', '15:00')]);

    expect(q('[data-testid="calendar-meeting-block"] [data-testid="avatar-stack"]')).toBeNull();
  });

  it('shades outside working hours, and draws no break band (its time is only a guess from the schedule)', () => {
    render({});

    const column = q(`[data-date="${TODAY}"]`)!;
    expect(column.querySelectorAll('[data-testid="planner-off-hours"]').length).toBe(2);
    expect(column.querySelector('[data-testid="planner-break"]')).toBeNull();
  });

  it('tints the overlapping part amber and offers Move after, only when a meeting overlaps', () => {
    const spy = vi.fn();
    fixture.componentInstance.blockMoveAfter.subscribe(spy);
    render(
      { [TODAY]: [block('a', TODAY, '09:00', '10:30'), block('b', TODAY, '14:00', '15:00')] },
      [meeting('Sprint sync', TODAY, '10:00', '11:00')],
    );

    expect(qa('[data-testid="planner-overlap"]').length).toBe(1);
    const pill = q('[data-testid="planner-overlap-pill"]')!;
    expect(pill.textContent).toContain('Overlaps Sprint sync · Move after');
    pill.click();

    expect(spy).toHaveBeenCalledWith({
      block: expect.objectContaining({ id: 'a' }),
      date: TODAY,
      afterMinute: 660,
    });
  });

  it('moves a block two slots down by dragging it', () => {
    const spy = vi.fn();
    fixture.componentInstance.blockMove.subscribe(spy);
    render({ [TODAY]: [block('a', TODAY, '09:00', '10:00')] });

    q('[data-testid="planner-block"]')!.dispatchEvent(ptr('pointerdown', 150, 560));
    document.dispatchEvent(ptr('pointermove', 150, 620));
    document.dispatchEvent(ptr('pointerup', 150, 620));

    expect(spy).toHaveBeenCalledWith({
      blockId: 'a',
      date: TODAY,
      startMinutes: 600,
      endMinutes: 660,
    });
  });

  describe('while a block is dragged', () => {
    const TOMORROW = '2026-11-03';
    let move: Mock<
      (e: { blockId: string; date: string; startMinutes: number; endMinutes: number }) => void
    >;
    let warning: MockInstance<(message: string) => void>;

    beforeEach(() => {
      move = vi.fn();
      fixture.componentInstance.blockMove.subscribe(move);
      warning = vi.spyOn(TestBed.inject(NotificationService), 'warning');
      fixture.componentRef.setInput('days', [PAST, TODAY, TOMORROW]);
      fixture.componentRef.setInput('editableDates', new Set([TODAY, TOMORROW]));
    });

    function press(x: number, y: number): void {
      q('[data-testid="planner-block"]')!.dispatchEvent(ptr('pointerdown', x, y));
    }
    function dragTo(x: number, y: number): void {
      document.dispatchEvent(ptr('pointermove', x, y));
      fixture.detectChanges();
    }

    it('the block follows the pointer and the landing box shows its new time', () => {
      render({ [TODAY]: [block('a', TODAY, '09:00', '10:00')] });

      press(150, 560);
      dragTo(255, 622);

      const el = q('[data-testid="planner-block"]')!;
      expect(el.getAttribute('data-lifted')).toBe('true');
      expect(el.style.transform).toBe('translate(105px, 62px)');
      expect(
        q(`[data-date="${TOMORROW}"] [data-testid="planner-drop-times"]`)!.textContent!.trim(),
      ).toBe('10:00–11:00');

      document.dispatchEvent(ptr('pointerup', 255, 622));
      fixture.detectChanges();
      expect(q('[data-testid="planner-block"]')!.style.transform).toBe('');
      expect(q('[data-testid="planner-drop-times"]')).toBeNull();
      expect(move).toHaveBeenCalledWith({
        blockId: 'a',
        date: TOMORROW,
        startMinutes: 600,
        endMinutes: 660,
      });
    });

    it('a tiny wobble does not lift the block', () => {
      render({ [TODAY]: [block('a', TODAY, '09:00', '10:00')] });

      press(150, 560);
      dragTo(152, 561);

      expect(q('[data-lifted]')).toBeNull();
      document.dispatchEvent(ptr('pointerup', 152, 561));
    });

    it('Escape cancels a move, and the release after it does nothing', () => {
      const behind = vi.fn();
      document.addEventListener('keydown', behind);
      render({ [TODAY]: [block('a', TODAY, '09:00', '10:00')] });

      press(150, 560);
      dragTo(150, 620);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      expect(q('[data-lifted]')).toBeNull();
      expect(q('[data-testid="planner-drop-preview"]')).toBeNull();
      dragTo(150, 700);
      document.dispatchEvent(ptr('pointerup', 150, 700));
      document.removeEventListener('keydown', behind);

      expect(move).not.toHaveBeenCalled();
      expect(warning).not.toHaveBeenCalled();
      expect(behind).not.toHaveBeenCalled();
    });

    it('Escape cancels a resize', () => {
      render({ [TODAY]: [block('a', TODAY, '09:00', '10:00')] });

      q('[data-testid="planner-block-resize"]')!.dispatchEvent(ptr('pointerdown', 150, 600));
      dragTo(150, 660);
      expect(q('[data-testid="planner-drop-times"]')!.textContent!.trim()).toBe('09:00–11:00');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      document.dispatchEvent(ptr('pointerup', 150, 660));

      expect(move).not.toHaveBeenCalled();
    });

    it('a drop on another block is refused and says which one', () => {
      render({
        [TODAY]: [block('a', TODAY, '09:00', '10:00'), block('b', TODAY, '13:00', '14:00')],
      });

      press(150, 560);
      dragTo(150, 800);
      expect(q('[data-testid="planner-drop-times"]')!.textContent).toContain('Taken');
      document.dispatchEvent(ptr('pointerup', 150, 800));

      expect(move).not.toHaveBeenCalled();
      expect(warning).toHaveBeenCalledWith('“Block b” is already planned at 13:00–14:00.');
    });

    it('brought back to where it was, it saves nothing', () => {
      render({ [TODAY]: [block('a', TODAY, '09:00', '10:00')] });

      press(150, 560);
      dragTo(150, 700);
      dragTo(150, 560);
      document.dispatchEvent(ptr('pointerup', 150, 560));

      expect(move).not.toHaveBeenCalled();
      expect(warning).not.toHaveBeenCalled();
    });

    describe('onto a day that cannot be planned', () => {
      beforeEach(() => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(`${TODAY}T10:00:00Z`));
        fixture.destroy();
        fixture = TestBed.createComponent(CalendarHourGridComponent);
        fixture.componentInstance.blockMove.subscribe(move);
        fixture.componentRef.setInput('days', [PAST, TODAY, TOMORROW]);
        fixture.componentRef.setInput('timezone', 'UTC');
        fixture.componentRef.setInput('editableDates', new Set([TODAY]));
      });
      afterEach(() => vi.useRealTimers());

      it.each([
        [50, "Past days can't be changed."],
        [250, 'You can plan up to 28 days ahead.'],
      ])('at x %i it says: %s', (x, message) => {
        render({ [TODAY]: [block('a', TODAY, '09:00', '10:00')] });

        press(150, 560);
        dragTo(x, 620);
        document.dispatchEvent(ptr('pointerup', x, 620));

        expect(move).not.toHaveBeenCalled();
        expect(warning).toHaveBeenCalledWith(message);
      });
    });
  });

  it('a press without movement opens the block instead', () => {
    const open = vi.fn();
    const move = vi.fn();
    fixture.componentInstance.blockOpen.subscribe(open);
    fixture.componentInstance.blockMove.subscribe(move);
    render({ [TODAY]: [block('a', TODAY, '09:00', '10:00')] });

    q('[data-testid="planner-block"]')!.dispatchEvent(ptr('pointerdown', 150, 560));
    document.dispatchEvent(ptr('pointerup', 150, 562));

    expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
    expect(move).not.toHaveBeenCalled();
  });

  it('makes a block longer by dragging its bottom edge', () => {
    const spy = vi.fn();
    fixture.componentInstance.blockMove.subscribe(spy);
    render({ [TODAY]: [block('a', TODAY, '09:00', '10:00')] });

    q('[data-testid="planner-block-resize"]')!.dispatchEvent(ptr('pointerdown', 150, 600));
    document.dispatchEvent(ptr('pointermove', 150, 630));
    document.dispatchEvent(ptr('pointerup', 150, 630));

    expect(spy).toHaveBeenCalledWith({
      blockId: 'a',
      date: TODAY,
      startMinutes: 540,
      endMinutes: 630,
    });
  });

  it('drops a dragged Focus task sized to its estimate, but not onto another block', () => {
    const spy = vi.fn();
    fixture.componentInstance.blockCreate.subscribe(spy);
    render({ [TODAY]: [block('a', TODAY, '13:00', '14:00')] });

    drag.dragging.set({ taskId: 't9', projectId: 'p1', title: 'Payroll export fix', minutes: 180 });
    fixture.detectChanges();
    document.dispatchEvent(ptr('pointermove', 150, 600));
    fixture.detectChanges();
    expect(q('[data-testid="planner-drop-preview"]')!.getAttribute('data-invalid')).toBe('false');
    document.dispatchEvent(ptr('pointerup', 150, 600));

    // 10:00 + 3h would run into the 13:00 block, so the drop stops there.
    expect(spy).toHaveBeenCalledWith({
      taskId: 't9',
      date: TODAY,
      startMinutes: 600,
      endMinutes: 780,
    });

    spy.mockClear();
    drag.dragging.set({ taskId: 't9', projectId: 'p1', title: 'Payroll export fix', minutes: 60 });
    fixture.detectChanges();
    document.dispatchEvent(ptr('pointermove', 150, 790));
    fixture.detectChanges();
    expect(q('[data-testid="planner-drop-preview"]')!.getAttribute('data-invalid')).toBe('true');
    document.dispatchEvent(ptr('pointerup', 150, 790));
    expect(spy).not.toHaveBeenCalled();
  });

  it('keeps a past day read-only: no handle, no menu, no drop', () => {
    const spy = vi.fn();
    fixture.componentInstance.blockCreate.subscribe(spy);
    render({ [PAST]: [block('old', PAST, '09:00', '10:00')] });

    expect(q('[data-testid="planner-block-resize"]')).toBeNull();
    expect(q('[data-testid="planner-block-menu"]')).toBeNull();

    drag.dragging.set({ taskId: 't9', projectId: 'p1', title: 'Fix', minutes: 60 });
    fixture.detectChanges();
    document.dispatchEvent(ptr('pointermove', 50, 600));
    fixture.detectChanges();
    expect(q('[data-testid="planner-drop-preview"]')).toBeNull();
    document.dispatchEvent(ptr('pointerup', 50, 600));
    expect(spy).not.toHaveBeenCalled();
  });

  it('shows each day\'s load under its date, red with "· Over" when over', () => {
    fixture.componentRef.setInput(
      'loads',
      new Map([
        [TODAY, { plannedMinutes: 450, workingMinutes: 420, over: true }],
        [PAST, { plannedMinutes: 330, workingMinutes: 420, over: false }],
      ]),
    );
    render({});

    const loads = qa('[data-testid="planner-load"]');
    expect(loads[0].textContent).toContain('5h 30m / 7h');
    expect(loads[0].querySelector('[data-testid="planner-load-label"]')!.className).not.toContain(
      'color-danger',
    );
    expect(loads[1].textContent).toContain('7h 30m / 7h · Over');
    expect(loads[1].getAttribute('data-over')).toBe('true');
    expect(loads[1].querySelector('[data-testid="planner-load-label"]')!.className).toContain(
      'text-[var(--color-danger-text)]',
    );
  });

  it('splits the load bar by kind and lists up to three kinds with their time, then "+N"', () => {
    fixture.componentRef.setInput(
      'loads',
      new Map([[TODAY, { plannedMinutes: 255, workingMinutes: 420, over: false }]]),
    );
    render({
      [TODAY]: [
        block('a', TODAY, '09:00', '10:30', { categoryKind: 'task' }),
        block('b', TODAY, '10:30', '11:30', { categoryKind: 'bug' }),
        block('c', TODAY, '11:30', '12:15', { categoryKind: 'story' }),
        block('d', TODAY, '13:00', '13:15', { categoryKind: 'testing' }),
      ],
    });

    const header = qa('[data-testid="calendar-hour-header-cell"]')[1];
    const segments = Array.from(
      header.querySelectorAll('[data-testid="planner-load-segment"]'),
    ) as HTMLElement[];
    expect(segments.map((s) => s.getAttribute('data-kind'))).toEqual([
      'task',
      'bug',
      'story',
      'testing',
    ]);
    expect(segments[0].style.width).toBe(`${(90 / 420) * 100}%`);
    const chips = Array.from(
      header.querySelectorAll('[data-testid="planner-kind-chip"]'),
    ) as HTMLElement[];
    expect(chips.map((c) => [c.getAttribute('data-kind'), c.textContent!.trim()])).toEqual([
      ['task', '1h 30m'],
      ['bug', '1h'],
      ['story', '45m'],
    ]);
    expect(header.querySelector('[data-testid="planner-kind-more"]')!.textContent!.trim()).toBe(
      '+1',
    );
  });

  it('an over-full day keeps the segments within the bar and still reads "· Over"', () => {
    fixture.componentRef.setInput(
      'loads',
      new Map([[TODAY, { plannedMinutes: 540, workingMinutes: 420, over: true }]]),
    );
    render({
      [TODAY]: [
        block('a', TODAY, '08:00', '14:00', { categoryKind: 'task' }),
        block('b', TODAY, '14:00', '17:00', { categoryKind: 'bug' }),
      ],
    });

    const header = qa('[data-testid="calendar-hour-header-cell"]')[1];
    const total = (
      Array.from(header.querySelectorAll('[data-testid="planner-load-segment"]')) as HTMLElement[]
    ).reduce((sum, s) => sum + parseFloat(s.style.width), 0);
    expect(total).toBeCloseTo(100);
    expect(header.querySelector('[data-testid="planner-load-label"]')!.textContent).toContain(
      '· Over',
    );
  });

  describe('day headers and today', () => {
    afterEach(() => vi.useRealTimers());

    function renderAt(nowIso: string): void {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(nowIso));
      fixture.destroy();
      fixture = TestBed.createComponent(CalendarHourGridComponent);
      fixture.componentRef.setInput('days', [PAST, TODAY]);
      fixture.componentRef.setInput('timezone', 'UTC');
      fixture.componentRef.setInput(
        'workWindows',
        new Map([
          [TODAY, window9to17],
          [PAST, window9to17],
        ]),
      );
      fixture.detectChanges();
    }

    it('each header reads the weekday, then the day and month', () => {
      renderAt('2026-11-02T10:00:00Z');

      const past = qa('[data-testid="calendar-hour-header-cell"]')[0];
      expect(past.querySelector('[data-testid="calendar-hour-weekday"]')!.textContent!.trim()).toBe(
        'Sun',
      );
      expect(
        past.querySelector('[data-testid="calendar-hour-daylabel"]')!.textContent!.trim(),
      ).toBe('1');
    });

    it("today's column and header are tinted, and its date sits in an accent circle", () => {
      renderAt('2026-11-02T10:00:00Z');

      const tinted = qa('[data-testid="calendar-hour-day-column"][data-today="true"]');
      expect(tinted.map((c) => c.getAttribute('data-date'))).toEqual([TODAY]);
      expect(qa('[data-testid="calendar-hour-header-cell"][data-today="true"]').length).toBe(1);
      expect(q('[data-testid="calendar-hour-header-today"]')!.textContent!.trim()).toBe('2');
    });

    it('no column is tinted on a week without today', () => {
      renderAt('2026-12-15T10:00:00Z');

      expect(qa('[data-today="true"]').length).toBe(0);
    });
  });

  it('the block menu moves, resizes and removes on editable days', () => {
    const move = vi.fn();
    const remove = vi.fn();
    fixture.componentInstance.blockMove.subscribe(move);
    fixture.componentInstance.blockRemove.subscribe(remove);
    render({ [TODAY]: [block('a', TODAY, '09:00', '10:00')] });

    q('[data-testid="planner-block-menu"]')!.click();
    fixture.detectChanges();
    (q('[data-testid="planner-menu-later"]') as HTMLButtonElement).click();
    expect(move).toHaveBeenLastCalledWith({
      blockId: 'a',
      date: TODAY,
      startMinutes: 555,
      endMinutes: 615,
    });
    (q('[data-testid="planner-menu-shorter"]') as HTMLButtonElement).click();
    expect(move).toHaveBeenLastCalledWith({
      blockId: 'a',
      date: TODAY,
      startMinutes: 540,
      endMinutes: 585,
    });
    (q('[data-testid="planner-menu-remove"]') as HTMLButtonElement).click();
    expect(remove).toHaveBeenCalledWith('a');
  });

  it('tints a block just after midnight that a meeting from the evening before still covers', () => {
    const late = { ...meeting('Late sync', PAST, '23:00', '23:59'), endDate: at(TODAY, '01:00') };
    render({ [TODAY]: [block('early', TODAY, '00:00', '00:30')] }, [late]);

    const column = q(`[data-date="${TODAY}"]`)!;
    expect(column.querySelectorAll('[data-testid="planner-overlap"]').length).toBe(1);
    expect(column.querySelector('[data-testid="planner-overlap-pill"]')!.textContent).toContain(
      'Overlaps Late sync',
    );
  });
});
