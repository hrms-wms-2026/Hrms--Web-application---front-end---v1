import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { vi } from 'vitest';
import { DatePickerComponent, formatTypedDate } from './date-picker.component';

@Component({
  standalone: true,
  imports: [DatePickerComponent],
  template: `
    <app-date-picker
      label="Start date"
      placeholder="YYYY-MM-DD"
      [value]="val"
      (valueChange)="val = $event"
    />
  `
})
class TestHostComponent {
  val = '2026-08-25';
}

describe('DatePickerComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
  });

  it('renders input with formatted value, a leading calendar icon and no calendar button', () => {
    const inputEl = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(inputEl).toBeTruthy();
    expect(inputEl.value).toBe('2026-08-25');

    expect(fixture.nativeElement.querySelector('.ui-field__addon svg')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.ui-field__trailing')).toBeNull();
  });

  it('opens calendar popover when the field is clicked', () => {
    const field = fixture.nativeElement.querySelector('.dp-input-wrapper') as HTMLElement;
    field.click();
    fixture.detectChanges();

    const popover = document.body.querySelector('.dp-popover');
    expect(popover).toBeTruthy();
    expect(popover!.textContent).toContain('August 2026');
  });

  it('opens from the keyboard with Enter on the field', () => {
    const inputEl = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(inputEl.getAttribute('aria-expanded')).toBe('true');
    expect(document.body.querySelector('.dp-popover')).toBeTruthy();
  });

  it('navigates months with previous and next buttons', () => {
    const trigger = fixture.nativeElement.querySelector('.dp-input-wrapper') as HTMLElement;
    trigger.click();
    fixture.detectChanges();

    const nextBtn = document.body.querySelector('.dp-nav-btn:last-of-type') as HTMLButtonElement;
    nextBtn.click();
    fixture.detectChanges();

    const popover = document.body.querySelector('.dp-popover');
    expect(popover!.textContent).toContain('September 2026');

    const prevBtn = document.body.querySelector('.dp-nav-btn:first-of-type') as HTMLButtonElement;
    prevBtn.click();
    fixture.detectChanges();

    expect(popover!.textContent).toContain('August 2026');
  });

  it('changes month when scrolling mouse wheel on popover', () => {
    const trigger = fixture.nativeElement.querySelector('.dp-input-wrapper') as HTMLElement;
    trigger.click();
    fixture.detectChanges();

    const popover = document.body.querySelector('.dp-popover') as HTMLElement;
    expect(popover).toBeTruthy();
    expect(popover.textContent).toContain('August 2026');

    // Scroll down (deltaY > 0) -> next month (September)
    const wheelDown = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
    popover.dispatchEvent(wheelDown);
    fixture.detectChanges();

    expect(popover.textContent).toContain('September 2026');

    // Reset throttle time to test previous month scroll
    const component = fixture.debugElement.children[0].componentInstance as DatePickerComponent;
    (component as any).lastWheelTime = 0;

    // Scroll up (deltaY < 0) -> prev month (August)
    const wheelUp = new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true });
    popover.dispatchEvent(wheelUp);
    fixture.detectChanges();

    expect(popover.textContent).toContain('August 2026');
  });

  it('detects available space and opens upward when near viewport bottom', () => {
    const dpDebugEl = fixture.debugElement.query(By.directive(DatePickerComponent));
    const component = dpDebugEl.componentInstance as DatePickerComponent;

    const origHeight = window.innerHeight;
    Object.defineProperty(window, 'innerHeight', { value: 600, configurable: true, writable: true });

    // Mock getBoundingClientRect near viewport bottom (spaceBelow = 60px < 350px, spaceAbove = 500px)
    const rectSpy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 500,
      bottom: 540,
      left: 100,
      right: 360,
      width: 260,
      height: 40,
      x: 100,
      y: 500,
      toJSON: () => {}
    } as DOMRect);

    const trigger = fixture.nativeElement.querySelector('.dp-input-wrapper') as HTMLElement;
    trigger.click();
    fixture.detectChanges();

    expect(component.openUpward()).toBe(true);
    const popover = document.body.querySelector('.dp-popover') as HTMLElement;
    expect(popover).toBeTruthy();
    expect(popover.classList.contains('dp-popover--up')).toBe(true);

    rectSpy.mockRestore();
    Object.defineProperty(window, 'innerHeight', { value: origHeight, configurable: true, writable: true });
  });

  it('selects a date when a day cell is clicked', () => {
    const trigger = fixture.nativeElement.querySelector('.dp-input-wrapper') as HTMLElement;
    trigger.click();
    fixture.detectChanges();

    const dayBtns: HTMLButtonElement[] = Array.from(document.body.querySelectorAll('.dp-day-btn'));
    const day15 = dayBtns.find((b) => !b.classList.contains('dp-day-btn--outside') && b.textContent?.trim() === '15');

    expect(day15).toBeTruthy();
    day15?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.val).toBe('2026-08-15');
    expect(document.body.querySelector('.dp-popover')).toBeFalsy();
  });

  it('opens calendar popover when clicking anywhere on the input element', () => {
    const inputEl = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(inputEl.readOnly).toBe(true);

    inputEl.click();
    fixture.detectChanges();

    const popover = document.body.querySelector('.dp-popover');
    expect(popover).toBeTruthy();
  });

  it('clears date when clear link is clicked', () => {
    const trigger = fixture.nativeElement.querySelector('.dp-input-wrapper') as HTMLElement;
    trigger.click();
    fixture.detectChanges();

    const clearBtn = document.body.querySelector('.dp-clear-link') as HTMLButtonElement;
    expect(clearBtn).toBeTruthy();
    clearBtn.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.val).toBe('');
    expect(document.body.querySelector('.dp-popover')).toBeFalsy();
  });
});

@Component({
  standalone: true,
  imports: [DatePickerComponent],
  template: `
    <app-date-picker
      variant="chip"
      [value]="val"
      (valueChange)="val = $event"
    />
  `
})
class TestChipHostComponent {
  val = '2026-09-17';
}

describe('DatePickerComponent (chip variant)', () => {
  it('renders button chip and opens calendar popover when clicked', async () => {
    const fixture = TestBed.createComponent(TestChipHostComponent);
    fixture.detectChanges();

    const inputEl = fixture.nativeElement.querySelector('input');
    expect(inputEl).toBeFalsy();

    const chipBtn = fixture.nativeElement.querySelector('button.dp-chip') as HTMLButtonElement;
    expect(chipBtn).toBeTruthy();
    expect(chipBtn.textContent).toContain('Sep 17');

    // Click to open popover
    chipBtn.click();
    fixture.detectChanges();

    const popover = document.body.querySelector('.dp-popover');
    expect(popover).toBeTruthy();
    expect(popover!.textContent).toContain('September 2026');

    // Quick presets are present
    const quickBtns = Array.from(popover!.querySelectorAll('.dp-quick-btn')) as HTMLButtonElement[];
    expect(quickBtns.length).toBe(3);

    const dayBtns: HTMLButtonElement[] = Array.from(popover!.querySelectorAll('.dp-day-btn'));
    const day10 = dayBtns.find((b) => !b.classList.contains('dp-day-btn--outside') && b.textContent?.trim() === '10');
    expect(day10).toBeTruthy();
    day10?.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.val).toBe('2026-09-10');
  });

  it('highlights marked days with their label as the tooltip, without disabling them', () => {
    TestBed.resetTestingModule();
    @Component({
      standalone: true,
      imports: [DatePickerComponent],
      template: `<app-date-picker [value]="'2026-08-25'" [markedDates]="marks" />`
    })
    class MarkedHostComponent {
      marks: Record<string, string | undefined> = { '2026-08-26': 'Blackout: Audit week' };
    }
    TestBed.configureTestingModule({ imports: [MarkedHostComponent] });
    const marked = TestBed.createComponent(MarkedHostComponent);
    marked.detectChanges();
    (marked.nativeElement.querySelector('.dp-input-wrapper') as HTMLElement).click();
    marked.detectChanges();

    const cells: HTMLButtonElement[] = Array.from(document.body.querySelectorAll('.dp-day-btn--marked'));
    expect(cells.length).toBe(1);
    expect(cells[0].textContent?.trim()).toBe('26');
    expect(cells[0].getAttribute('title')).toBe('Blackout: Audit week');
    expect(cells[0].disabled).toBe(false);
    marked.destroy();
  });

  describe('birthdate mode', () => {
    @Component({
      standalone: true,
      imports: [DatePickerComponent],
      template: `<app-date-picker label="Date of birth" mode="birthdate" [value]="val" (valueChange)="val = $event" />`
    })
    class BirthHostComponent {
      val = '';
    }

    let birth: ComponentFixture<BirthHostComponent>;

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 11, 4, 9, 0, 0));
      TestBed.configureTestingModule({ imports: [BirthHostComponent] });
      birth = TestBed.createComponent(BirthHostComponent);
      birth.detectChanges();
    });

    afterEach(() => {
      birth.destroy();
      vi.useRealTimers();
    });

    const openCalendar = () => {
      (birth.nativeElement.querySelector('.dp-addon-btn') as HTMLButtonElement).click();
      birth.detectChanges();
    };

    it('formats typed digits as YYYY-MM-DD', () => {
      expect(formatTypedDate('19950615')).toBe('1995-06-15');
      expect(formatTypedDate('1995/06')).toBe('1995-06');
      expect(formatTypedDate('199')).toBe('199');
    });

    it('drops typed digits that cannot make a real date', () => {
      // Month above 12 and days past the month's end are refused (the screenshot case 1980-56-78).
      expect(formatTypedDate('19805678')).toBe('1980-05-06');
      expect(formatTypedDate('198013')).toBe('1980-1');
      expect(formatTypedDate('1980123')).toBe('1980-12-3');
      expect(formatTypedDate('19801232')).toBe('1980-12-3');
      expect(formatTypedDate('19800231')).toBe('1980-02-03');
      expect(formatTypedDate('19800229')).toBe('1980-02-29');
      expect(formatTypedDate('19810229')).toBe('1981-02-2');
      expect(formatTypedDate('19800431')).toBe('1980-04-3');
      expect(formatTypedDate('198000')).toBe('1980-0');
      // A month or day digit too big to be a tens digit is padded.
      expect(formatTypedDate('198057')).toBe('1980-05-07');
      expect(formatTypedDate('1980024')).toBe('1980-02-04');
      // The year must fit the allowed range.
      expect(formatTypedDate('3000', 1900, 2026)).toBe('');
      expect(formatTypedDate('18', 1900, 2026)).toBe('1');
      expect(formatTypedDate('2027', 1900, 2026)).toBe('202');
      expect(formatTypedDate('2026', 1900, 2026)).toBe('2026');
    });

    it('lets the user type a date and does not open the calendar on a click in the text', () => {
      const inputEl = birth.nativeElement.querySelector('input') as HTMLInputElement;
      expect(inputEl.readOnly).toBe(false);
      inputEl.click();
      birth.detectChanges();
      expect(document.body.querySelector('.dp-popover')).toBeNull();

      inputEl.value = '19950615';
      inputEl.dispatchEvent(new Event('input'));
      birth.detectChanges();
      expect(birth.componentInstance.val).toBe('1995-06-15');
      expect(inputEl.value).toBe('1995-06-15');

      inputEl.value = '2099';
      inputEl.dispatchEvent(new Event('input'));
      birth.detectChanges();
      expect(inputEl.value).toBe('20');
    });

    it('steps year -> month -> day from the calendar button and hides the Today presets', () => {
      openCalendar();
      const popover = document.body.querySelector('.dp-popover') as HTMLElement;
      expect(popover.textContent).toContain('Select a year');
      expect(popover.querySelector('.dp-quick-row')).toBeNull();
      expect(popover.querySelector('.dp-today-link')).toBeNull();

      const years: HTMLButtonElement[] = Array.from(popover.querySelectorAll('.dp-year-btn'));
      expect(years[0].textContent?.trim()).toBe('2026');
      expect(years[years.length - 1].textContent?.trim()).toBe('1900');
      years.find((b) => b.textContent?.trim() === '1995')!.click();
      birth.detectChanges();
      expect(popover.textContent).toContain('Select a month');
      expect(popover.querySelector('.dp-month-grid')).toBeTruthy();

      const months: HTMLButtonElement[] = Array.from(popover.querySelectorAll('.dp-month-btn'));
      months[5].click();
      birth.detectChanges();
      expect(popover.textContent).toContain('June 1995');

      const day = Array.from(popover.querySelectorAll<HTMLButtonElement>('.dp-day-btn:not(.dp-day-btn--outside)')).find(
        (b) => b.textContent?.trim() === '15'
      )!;
      day.click();
      birth.detectChanges();
      expect(birth.componentInstance.val).toBe('1995-06-15');
    });

    it('disables days and months after today', () => {
      openCalendar();
      (Array.from(document.body.querySelectorAll<HTMLButtonElement>('.dp-year-btn')).find((b) => b.textContent?.trim() === '2026'))!.click();
      birth.detectChanges();
      const months: HTMLButtonElement[] = Array.from(document.body.querySelectorAll('.dp-month-btn'));
      expect(months[10].disabled).toBe(false);
      months[11].click();
      birth.detectChanges();
      const dec5 = Array.from(document.body.querySelectorAll<HTMLButtonElement>('.dp-day-btn:not(.dp-day-btn--outside)')).find(
        (b) => b.textContent?.trim() === '5'
      )!;
      expect(dec5.disabled).toBe(true);
      expect((document.body.querySelector('[aria-label="Next month"]') as HTMLButtonElement).disabled).toBe(true);
    });
  });
});
