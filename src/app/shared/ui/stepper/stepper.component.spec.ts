import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { StepperComponent, StepperStep } from './stepper.component';

describe('StepperComponent', () => {
  let fixture: ComponentFixture<StepperComponent>;

  const steps: StepperStep[] = [
    { id: 'a', label: 'Upload' },
    { id: 'b', label: 'Map' },
    { id: 'c', label: 'Validate' },
    { id: 'd', label: 'Finish' }
  ];

  function render(activeIndex: number, extra: { steps?: StepperStep[]; reachableIndex?: number } = {}): HTMLButtonElement[] {
    fixture.componentRef.setInput('steps', extra.steps ?? steps);
    fixture.componentRef.setInput('activeIndex', activeIndex);
    if (extra.reachableIndex !== undefined) fixture.componentRef.setInput('reachableIndex', extra.reachableIndex);
    fixture.detectChanges();
    return Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [StepperComponent] }).compileComponents();
    fixture = TestBed.createComponent(StepperComponent);
  });

  it('marks earlier steps completed with a tick and the active step as current', () => {
    const buttons = render(2);
    const items = fixture.nativeElement.querySelectorAll('li');

    expect(items[0].classList).toContain('stepper__item--completed');
    expect(items[1].classList).toContain('stepper__item--completed');
    expect(items[2].classList).toContain('stepper__item--active');
    expect(items[3].className).not.toContain('--');
    expect(items[0].querySelector('svg')).not.toBeNull();
    expect(items[2].textContent).toContain('3');
    expect(buttons[2].getAttribute('aria-current')).toBe('step');
    expect(buttons[0].getAttribute('aria-label')).toBe('Step 1 of 4: Upload, completed');
  });

  it('fills the connector lines up to the active step', () => {
    render(2);
    const lines = fixture.nativeElement.querySelectorAll('.stepper__line');
    expect(lines.length).toBe(3);
    expect(lines[0].classList).toContain('stepper__line--completed');
    expect(lines[1].classList).toContain('stepper__line--completed');
    expect(lines[2].classList).not.toContain('stepper__line--completed');
  });

  it('lets earlier steps be selected but not the active or later ones', () => {
    const emitted = vi.fn();
    fixture.componentInstance.stepSelected.subscribe(emitted);
    const buttons = render(2);

    expect(buttons.map((b) => b.disabled)).toEqual([false, false, true, true]);
    buttons[1].click();
    expect(emitted).toHaveBeenCalledWith({ id: 'b', index: 1 });
  });

  it('keeps steps up to reachableIndex clickable after going back', () => {
    const buttons = render(1, { reachableIndex: 2 });
    expect(buttons.map((b) => b.disabled)).toEqual([false, true, false, true]);
    expect(fixture.nativeElement.querySelectorAll('li')[2].classList).toContain('stepper__item--reached');
  });

  it('never lets a locked step be selected', () => {
    const emitted = vi.fn();
    fixture.componentInstance.stepSelected.subscribe(emitted);
    const buttons = render(3, { steps: steps.map((s) => (s.id === 'a' ? { ...s, locked: true } : s)) });

    expect(buttons[0].disabled).toBe(true);
    buttons[0].click();
    expect(emitted).not.toHaveBeenCalled();
  });
});
