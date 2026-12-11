import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ColumnPickerComponent } from './column-picker.component';
import { PickerColumn } from './column-picker.model';

const COLUMNS: readonly PickerColumn[] = [
  { key: 'name', label: 'Name', locked: true },
  { key: 'dept', label: 'Department' },
  { key: 'hours', label: 'Hours' },
];

describe('ColumnPickerComponent', () => {
  let fixture: ComponentFixture<ColumnPickerComponent>;
  let emitted: ReturnType<typeof vi.fn<(keys: string[]) => void>>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ColumnPickerComponent] }).compileComponents();
    fixture = TestBed.createComponent(ColumnPickerComponent);
    fixture.componentRef.setInput('columns', COLUMNS);
    fixture.componentRef.setInput('selected', ['name', 'dept']);
    fixture.componentRef.setInput('defaults', ['name', 'dept', 'hours']);
    emitted = vi.fn<(keys: string[]) => void>();
    fixture.componentInstance.selectedChange.subscribe(emitted);
    fixture.detectChanges();
  });

  function el(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function open(): void {
    el().querySelector<HTMLButtonElement>('[data-testid="column-picker-toggle"]')!.click();
    fixture.detectChanges();
  }

  it('says how many columns are hidden and starts closed', () => {
    expect(el().textContent).toContain('(1 hidden)');
    expect(el().querySelector('[data-testid="column-picker-panel"]')).toBeNull();
    expect(
      el().querySelector('[data-testid="column-picker-toggle"]')!.getAttribute('aria-expanded'),
    ).toBe('false');
  });

  it('lists every column, ticked as selected, with locked ones disabled', () => {
    open();
    const box = (key: string) =>
      el().querySelector<HTMLInputElement>(`[data-testid="column-picker-${key}"]`)!;
    expect(box('name').disabled).toBe(true);
    expect(box('name').checked).toBe(true);
    expect(box('dept').checked).toBe(true);
    expect(box('hours').checked).toBe(false);
  });

  it('emits the new choice in column order when a box is clicked', () => {
    open();
    el().querySelector<HTMLInputElement>('[data-testid="column-picker-hours"]')!.click();
    expect(emitted).toHaveBeenLastCalledWith(['name', 'dept', 'hours']);
  });

  it('emits the defaults on reset, and hides reset when there are none', () => {
    open();
    el().querySelector<HTMLButtonElement>('[data-testid="column-picker-reset"]')!.click();
    expect(emitted).toHaveBeenLastCalledWith(['name', 'dept', 'hours']);

    fixture.componentRef.setInput('defaults', []);
    fixture.detectChanges();
    expect(el().querySelector('[data-testid="column-picker-reset"]')).toBeNull();
  });

  it('has no search box and no icons unless asked for', () => {
    open();
    expect(el().querySelector('[data-testid="column-picker-search"]')).toBeNull();
    expect(el().querySelector('app-field-icon')).toBeNull();
  });

  it('shows an icon for a column that has one', () => {
    fixture.componentRef.setInput('columns', [
      { ...COLUMNS[0], icon: 'user' },
      ...COLUMNS.slice(1),
    ]);
    open();
    expect(el().querySelectorAll('app-field-icon').length).toBe(1);
  });

  it('filters the list by label when searchable, and toggles still use every column', () => {
    fixture.componentRef.setInput('searchable', true);
    open();
    const search = el().querySelector<HTMLInputElement>('[data-testid="column-picker-search"]')!;
    search.value = 'HOU';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el().querySelector('[data-testid="column-picker-dept"]')).toBeNull();
    el().querySelector<HTMLInputElement>('[data-testid="column-picker-hours"]')!.click();
    expect(emitted).toHaveBeenLastCalledWith(['name', 'dept', 'hours']);

    search.value = 'zzz';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el().textContent).toContain('No matching fields');
  });

  it('closes on Escape and on the backdrop', () => {
    open();
    el()
      .querySelector('[data-testid="column-picker-panel"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(el().querySelector('[data-testid="column-picker-panel"]')).toBeNull();

    open();
    el().querySelector<HTMLElement>('[role="presentation"]')!.click();
    fixture.detectChanges();
    expect(el().querySelector('[data-testid="column-picker-panel"]')).toBeNull();
  });
});
