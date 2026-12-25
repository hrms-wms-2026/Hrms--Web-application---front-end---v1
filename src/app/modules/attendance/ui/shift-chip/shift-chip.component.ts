import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ShiftColour } from '../../models/shift.model';
import { SHIFT_TONE_STYLES } from '../../utils/shift.util';

/** A shift's name on its colour; company and own hours have no colour and show slate. */
@Component({
  selector: 'app-shift-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="shift-chip" [style]="style()">{{ name() }}</span>`,
  styles: [
    `
      :host {
        display: inline-flex;
        min-width: 0;
      }
      .shift-chip {
        max-width: 100%;
        overflow: hidden;
        padding: 0.15rem 0.5rem;
        border-radius: 5px;
        background: var(--tone-bg);
        color: var(--tone-text);
        font-size: 0.75rem;
        font-weight: 600;
        line-height: 1.15rem;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    `,
  ],
})
export class ShiftChipComponent {
  readonly name = input.required<string>();
  readonly colour = input<ShiftColour | null>(null);

  protected readonly style = computed(() => SHIFT_TONE_STYLES[this.colour() ?? 'slate']);
}
