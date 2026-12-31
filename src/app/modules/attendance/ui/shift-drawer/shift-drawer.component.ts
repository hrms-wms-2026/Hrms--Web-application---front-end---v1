import { A11yModule } from '@angular/cdk/a11y';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { nextUniqueId } from '../../../../shared/utils/unique-id';

/** The right-hand panel of the Shifts screens, in the style of the attendance detail drawer. */
@Component({
  selector: 'app-shift-drawer',
  standalone: true,
  imports: [A11yModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="presentation" class="drawer-backdrop" (click)="closeFromBackdrop()"></div>
    <aside
      class="drawer-panel"
      role="dialog"
      aria-modal="true"
      tabindex="-1"
      cdkTrapFocus
      [cdkTrapFocusAutoCapture]="true"
      [attr.aria-labelledby]="headingId"
      [style.width]="'min(' + width() + ', 100vw)'"
      (keydown.escape)="closed.emit()"
    >
      <header class="drawer-header">
        <h2 [id]="headingId">{{ title() }}</h2>
        <button type="button" class="drawer-close" aria-label="Close" (click)="closed.emit()">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </header>
      <div class="drawer-body"><ng-content /></div>
      <footer class="drawer-footer"><ng-content select="[drawerFooter]" /></footer>
    </aside>
  `,
  styleUrl: './shift-drawer.component.css',
})
export class ShiftDrawerComponent {
  readonly title = input.required<string>();
  readonly width = input('37rem');
  /** Off for panels with choices that a stray click must not throw away. */
  readonly closeOnBackdrop = input(true);
  readonly closed = output<void>();

  protected readonly headingId = nextUniqueId('shift-drawer-title');

  protected closeFromBackdrop(): void {
    if (this.closeOnBackdrop()) this.closed.emit();
  }
}
