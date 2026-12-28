import { A11yModule } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { Shift } from '../../models/shift.model';
import { SHIFT_TONE_STYLES, hoursText, shiftHoursOn } from '../../utils/shift.util';

/** The choices for one day: every shift that can be assigned, and Off. Shown in an overlay by its host. */
@Component({
  selector: 'app-shift-day-options',
  standalone: true,
  imports: [A11yModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="day-options"
      role="dialog"
      tabindex="-1"
      cdkTrapFocus
      [cdkTrapFocusAutoCapture]="true"
      [attr.aria-label]="heading() + (subheading() ? ', ' + subheading() : '')"
    >
      <header class="day-options__header">
        <div>
          <h3>{{ heading() }}</h3>
          @if (subheading()) {
            <p>{{ subheading() }}</p>
          }
        </div>
        <button type="button" class="day-options__close" aria-label="Close" (click)="closed.emit()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </header>
      @if (label()) {
        <p class="day-options__label">{{ label() }}</p>
      }
      <div class="day-options__list">
        @for (option of options(); track option.id) {
          <button
            type="button"
            class="day-options__item"
            data-testid="day-option"
            [class.day-options__item--current]="option.current"
            [attr.aria-pressed]="option.current"
            [disabled]="busy()"
            (click)="chosen.emit(option.id)"
          >
            <span class="day-options__bar" [style]="option.style" aria-hidden="true"></span>
            <span class="day-options__text">
              <strong>{{ option.name }}</strong>
              <span
                >{{ option.detail
                }}{{ option.current && isChange() ? ' · current change' : '' }}</span
              >
            </span>
            @if (option.current) {
              <svg class="day-options__tick" viewBox="0 0 24 24" aria-hidden="true">
                <path d="m5 12 4 4L19 7" />
              </svg>
            }
          </button>
        }
      </div>
      @if (resettable()) {
        <button
          type="button"
          class="day-options__reset"
          data-testid="day-reset"
          [disabled]="busy()"
          (click)="resetChosen.emit()"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5v5h5M4.6 10a8 8 0 1 1-.6 4" />
          </svg>
          <span>
            <strong>{{ resetLabel() }}</strong>
            <span>Removes this day's change.</span>
          </span>
        </button>
      }
      @if (note()) {
        <p class="day-options__note">{{ note() }}</p>
      }
    </div>
  `,
  styleUrl: './shift-day-options.component.css',
})
export class ShiftDayOptionsComponent {
  readonly heading = input.required<string>();
  readonly subheading = input('');
  readonly label = input('');
  readonly note = input('');
  readonly date = input.required<string>();
  readonly shifts = input.required<readonly Shift[]>();
  /** The day's shift, null for a day off, undefined for company hours, a holiday and so on. */
  readonly current = input<string | null | undefined>(undefined);
  /** The day already differs from the person's regular schedule. */
  readonly isChange = input(false);
  readonly resettable = input(false);
  readonly resetLabel = input('Back to regular shift');
  readonly busy = input(false);

  /** A shift's id, or null for a day off. */
  readonly chosen = output<string | null>();
  readonly resetChosen = output<void>();
  readonly closed = output<void>();

  protected readonly options = computed(() => {
    const current = this.current();
    return [
      ...this.shifts()
        .filter((shift) => shift.isActive || shift.id === current)
        .map((shift) => {
          const hours = shiftHoursOn(shift, this.date());
          return {
            id: shift.id as string | null,
            name: shift.name,
            detail: hoursText(hours.start, hours.end),
            style: SHIFT_TONE_STYLES[shift.colour],
            current: shift.id === current,
          };
        }),
      {
        id: null,
        name: 'Off',
        detail: 'Non-working day',
        style: SHIFT_TONE_STYLES.off,
        current: current === null,
      },
    ];
  });
}
