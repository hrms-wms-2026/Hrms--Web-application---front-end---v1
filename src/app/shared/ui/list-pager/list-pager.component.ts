import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

/** The line under a paged table: "Showing 1–8 of 12 columns" and numbered pages, as on the Employees list. */
@Component({
  selector: 'app-list-pager',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (total() > 0) {
      <nav class="lp" [attr.aria-label]="noun() + ' pages'">
        <span class="lp__range" data-testid="pager-range">{{ range() }}</span>
        @if (pageCount() > 1) {
          <div class="lp__controls">
            <button
              type="button"
              class="lp__btn"
              aria-label="Previous page"
              [disabled]="page() <= 1"
              (click)="pageChanged.emit(page() - 1)"
            >
              ‹
            </button>
            @for (n of pages(); track n) {
              <button
                type="button"
                class="lp__btn"
                [class.lp__btn--active]="n === page()"
                [attr.aria-current]="n === page() ? 'page' : null"
                (click)="pageChanged.emit(n)"
              >
                {{ n }}
              </button>
            }
            <button
              type="button"
              class="lp__btn"
              aria-label="Next page"
              [disabled]="page() >= pageCount()"
              (click)="pageChanged.emit(page() + 1)"
            >
              ›
            </button>
          </div>
        }
      </nav>
    }
  `,
  styles: `
    .lp {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      min-height: 32px;
      padding: 0.5rem 1rem 0;
    }
    .lp__range {
      color: var(--color-text-secondary);
      font-size: 13px;
    }
    .lp__controls {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .lp__btn {
      min-width: 32px;
      height: 32px;
      padding: 0 8px;
      border: 1px solid transparent;
      border-radius: 7px;
      background: transparent;
      color: var(--color-text-primary);
      font: inherit;
      font-size: 13px;
      cursor: pointer;
    }
    .lp__btn:hover:not(:disabled) {
      background: var(--color-surface-secondary);
    }
    .lp__btn:focus-visible {
      outline: 2px solid var(--color-focus-ring);
    }
    .lp__btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    .lp__btn--active {
      border-color: var(--color-accent);
      color: var(--color-accent);
      font-weight: 600;
    }
  `,
})
export class ListPagerComponent {
  readonly page = input.required<number>();
  readonly pageSize = input.required<number>();
  readonly total = input.required<number>();
  /** Plural name of the rows, such as "employees". */
  readonly noun = input('records');
  readonly pageChanged = output<number>();

  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));

  readonly range = computed(() => {
    const total = this.total();
    if (this.pageCount() === 1) return `Showing all ${total} ${this.noun()}`;
    const first = (this.page() - 1) * this.pageSize() + 1;
    return `Showing ${first}–${Math.min(total, first + this.pageSize() - 1)} of ${total} ${this.noun()}`;
  });

  /** At most five page numbers, around the current one. */
  readonly pages = computed(() => {
    const count = this.pageCount();
    const start = Math.max(1, Math.min(this.page() - 2, count - 4));
    return Array.from({ length: Math.min(5, count) }, (_, i) => start + i);
  });
}
