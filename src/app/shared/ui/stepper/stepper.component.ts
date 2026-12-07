import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

export interface StepperStep {
  /** Stable key, used for tracking and returned by `stepSelected`. */
  readonly id: string;
  readonly label: string;
  /** Not clickable even when it is behind the active step (for example work the server has moved past). */
  readonly locked?: boolean;
}

/**
 * Horizontal numbered stepper: finished steps show a tick, the active step is filled with a
 * ring, later steps are outlined, and the connector fills as the flow advances.
 *
 * Steps before the active one (and up to `reachableIndex`, for steps visited and then left
 * by going back) are buttons unless `locked`; the parent decides what selecting one means.
 */
@Component({
  selector: 'app-stepper',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ol class="stepper" [attr.aria-label]="ariaLabel()">
      @for (step of steps(); track step.id; let i = $index; let last = $last) {
        <li
          class="stepper__item"
          [class.stepper__item--active]="i === activeIndex()"
          [class.stepper__item--completed]="i < activeIndex()"
          [class.stepper__item--reached]="i > activeIndex() && i <= effectiveReachableIndex()"
        >
          <button
            type="button"
            class="stepper__btn"
            [disabled]="!canSelect(i)"
            [attr.aria-current]="i === activeIndex() ? 'step' : null"
            [attr.aria-label]="stepAriaLabel(step, i)"
            (click)="select(step, i)"
          >
            <span class="stepper__dot" aria-hidden="true">
              @if (i < activeIndex()) {
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              } @else {
                {{ i + 1 }}
              }
            </span>
            <span class="stepper__label">{{ step.label }}</span>
          </button>
          @if (!last) {
            <span class="stepper__line" [class.stepper__line--completed]="i < activeIndex()" aria-hidden="true"></span>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    :host {
      display: block;
    }
    .stepper {
      display: flex;
      align-items: flex-start;
      width: 100%;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .stepper__item {
      position: relative;
      flex: 1 1 0;
      display: flex;
      justify-content: center;
      min-width: 0;
    }
    .stepper__btn {
      position: relative;
      z-index: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.375rem;
      border: none;
      background: transparent;
      padding: 0 0.25rem;
      color: var(--color-text-secondary);
      font-size: 0.75rem;
      font-weight: 500;
      cursor: pointer;
      user-select: none;
    }
    .stepper__btn:disabled {
      cursor: default;
    }
    .stepper__btn:focus-visible {
      outline: none;
    }
    .stepper__btn:focus-visible .stepper__dot {
      box-shadow: 0 0 0 3px var(--color-focus-ring);
    }
    .stepper__btn:not(:disabled):hover .stepper__label {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
    .stepper__dot {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 1.875rem;
      height: 1.875rem;
      border-radius: 9999px;
      font-size: 0.75rem;
      font-weight: 600;
      background: var(--color-surface);
      color: var(--color-text-secondary);
      border: 1.5px solid var(--color-border);
      transition:
        background-color 150ms ease,
        border-color 150ms ease,
        color 150ms ease;
    }
    .stepper__label {
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    /* Connector runs from this dot's centre to the next one's, behind both dots. */
    .stepper__line {
      position: absolute;
      top: calc(0.9375rem - 1px);
      left: calc(50% + 1.25rem);
      right: calc(-50% + 1.25rem);
      height: 2px;
      border-radius: 2px;
      background: var(--color-border);
      transition: background-color 150ms ease;
    }
    .stepper__line--completed {
      background: var(--color-accent);
    }
    .stepper__item--active .stepper__btn {
      color: var(--color-accent);
      font-weight: 600;
    }
    .stepper__item--active .stepper__dot {
      background: var(--color-accent);
      border-color: var(--color-accent);
      color: var(--color-text-on-solid);
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--color-accent) 16%, transparent);
    }
    .stepper__item--reached .stepper__btn,
    .stepper__item--completed .stepper__btn {
      color: var(--color-text-primary);
    }
    .stepper__item--reached .stepper__dot {
      border-color: var(--color-accent);
      color: var(--color-accent);
    }
    .stepper__item--completed .stepper__dot {
      background: var(--color-accent);
      border-color: var(--color-accent);
      color: var(--color-text-on-solid);
    }
    @media (prefers-reduced-motion: reduce) {
      .stepper__dot,
      .stepper__line {
        transition: none;
      }
    }
    @media (max-width: 640px) {
      .stepper__label {
        display: none;
      }
      .stepper__item--active .stepper__label {
        display: inline;
      }
    }
  `
})
export class StepperComponent {
  readonly steps = input.required<readonly StepperStep[]>();
  readonly activeIndex = input.required<number>();
  /** Furthest step the user has reached; later steps up to it stay clickable after going back. Defaults to the active step. */
  readonly reachableIndex = input<number | null>(null);
  readonly ariaLabel = input('Progress');

  readonly stepSelected = output<{ readonly id: string; readonly index: number }>();

  protected readonly effectiveReachableIndex = computed(() => Math.max(this.reachableIndex() ?? -1, this.activeIndex()));

  protected canSelect(index: number): boolean {
    if (index === this.activeIndex()) return false;
    if (this.steps()[index]?.locked) return false;
    return index <= this.effectiveReachableIndex();
  }

  protected select(step: StepperStep, index: number): void {
    if (this.canSelect(index)) this.stepSelected.emit({ id: step.id, index });
  }

  protected stepAriaLabel(step: StepperStep, index: number): string {
    const position = `Step ${index + 1} of ${this.steps().length}: ${step.label}`;
    if (index < this.activeIndex()) return `${position}, completed`;
    if (index === this.activeIndex()) return `${position}, current`;
    return position;
  }
}
