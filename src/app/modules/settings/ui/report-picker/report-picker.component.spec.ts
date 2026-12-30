import { ComponentFixture, TestBed } from '@angular/core/testing';
import { REPORTS, ReportDefinition } from '../../models/report.model';
import { ReportPickerComponent } from './report-picker.component';

describe('ReportPickerComponent', () => {
  let fixture: ComponentFixture<ReportPickerComponent>;
  let element: HTMLElement;
  let chosen: string[];

  async function setup(reports: readonly ReportDefinition[] = REPORTS): Promise<void> {
    await TestBed.configureTestingModule({ imports: [ReportPickerComponent] }).compileComponents();
    fixture = TestBed.createComponent(ReportPickerComponent);
    fixture.componentRef.setInput('reports', reports);
    fixture.componentRef.setInput('activeId', 'attendance-summary');
    chosen = [];
    fixture.componentInstance.selected.subscribe((id) => chosen.push(id));
    fixture.detectChanges();
    element = fixture.nativeElement as HTMLElement;
  }

  function open(): void {
    element.querySelector<HTMLButtonElement>('[data-testid="report-picker"]')!.click();
    fixture.detectChanges();
  }

  function groupLabels(): string[] {
    return Array.from(element.querySelectorAll('.rp-group-label'), (l) => l.textContent!.trim());
  }

  it('shows the open report as the title and opens a grouped list with it ticked', async () => {
    await setup();
    expect(element.querySelector('h1')!.textContent!.trim()).toBe('Attendance summary');
    expect(element.querySelector('[data-testid="report-picker-panel"]')).toBeNull();

    open();

    expect(groupLabels()).toEqual(['Attendance', 'Time off', 'People', 'Work & time']);
    expect(element.querySelectorAll('.rp-item')).toHaveLength(REPORTS.length);
    const active = element.querySelector('[data-testid="report-option-attendance-summary"]')!;
    expect(active.getAttribute('aria-selected')).toBe('true');
    expect(active.querySelector('.rp-check')).not.toBeNull();
  });

  it('lists only the reports it is given', async () => {
    await setup(REPORTS.filter((r) => r.id === 'attendance-summary' || r.id === 'leave-taken'));
    open();
    expect(groupLabels()).toEqual(['Attendance', 'Time off']);
    expect(element.querySelectorAll('.rp-item')).toHaveLength(2);
  });

  it('filters by name and Enter opens the first match', async () => {
    await setup();
    open();
    const search = element.querySelector<HTMLInputElement>('[data-testid="report-picker-search"]')!;
    search.value = 'time off bal';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(Array.from(element.querySelectorAll('.rp-item-label'), (l) => l.textContent)).toEqual([
      'Time off balance',
    ]);

    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(chosen).toEqual(['leave-balance']);
    expect(element.querySelector('[data-testid="report-picker-panel"]')).toBeNull();
  });

  it('says so when nothing matches', async () => {
    await setup();
    open();
    fixture.componentInstance.query.set('zzz');
    fixture.detectChanges();
    expect(element.querySelector('.rp-empty')!.textContent).toContain('zzz');
  });

  it('emits a picked report but not the open one', async () => {
    await setup();
    open();
    element
      .querySelector<HTMLButtonElement>('[data-testid="report-option-attendance-summary"]')!
      .click();
    fixture.detectChanges();
    expect(chosen).toEqual([]);

    open();
    element.querySelector<HTMLButtonElement>('[data-testid="report-option-timesheet"]')!.click();
    expect(chosen).toEqual(['timesheet']);
  });

  it('closes on the backdrop and on Escape', async () => {
    await setup();
    open();
    element.querySelector<HTMLElement>('[data-testid="report-picker-backdrop"]')!.click();
    fixture.detectChanges();
    expect(element.querySelector('[data-testid="report-picker-panel"]')).toBeNull();

    open();
    element
      .querySelector('[data-testid="report-picker-panel"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(element.querySelector('[data-testid="report-picker-panel"]')).toBeNull();
  });

  it('stops the page scrolling while open, except inside the report list', async () => {
    await setup();
    open();
    const wheel = (target: Element): WheelEvent => {
      const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 100 });
      target.dispatchEvent(event);
      return event;
    };
    expect(
      wheel(element.querySelector('[data-testid="report-picker-backdrop"]')!).defaultPrevented,
    ).toBe(true);
    expect(wheel(element.querySelector('.rp-search')!).defaultPrevented).toBe(true);
    expect(wheel(element.querySelector('.rp-item')!).defaultPrevented).toBe(false);
  });
});
