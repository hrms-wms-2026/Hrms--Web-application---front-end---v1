import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { WidgetSkeleton } from '../../widgets/widget-registry';

/** Decorative card-body placeholder shown only while the widget's lazy chunk downloads. */
@Component({
  selector: 'app-widget-lazy-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  template: `
    <div
      class="wls h-full rounded-xl border border-[var(--color-border)] bg-[var(--widget-card-bg,var(--color-surface))] p-4"
      aria-hidden="true"
      data-testid="widget-lazy-skeleton"
      [attr.data-skeleton]="kind()"
    >
      <div class="wls__head">
        <span class="wls__block wls__title"></span>
        <span class="wls__block wls__action"></span>
      </div>
      @switch (kind()) {
        @case ('progress') {
          <span class="wls__block wls__hero"></span>
          <span class="wls__block wls__track"></span>
          <div class="wls__tiles"><span></span><span></span><span></span></div>
        }
        @case ('timeline') {
          <div class="wls__tiles"><span></span><span></span></div>
          <span class="wls__block wls__track"></span>
          <div class="wls__ticks"><span></span><span></span><span></span><span></span></div>
        }
        @case ('people') {
          <div class="wls__people">
            @for (row of [0, 1, 2]; track row) {
              <span class="wls__avatar"></span><span class="wls__block"></span><span class="wls__block wls__value"></span>
            }
          </div>
        }
        @case ('list') {
          <div class="wls__list">
            @for (row of [0, 1, 2, 3]; track row) {
              <span class="wls__dot"></span><span class="wls__block"></span><span class="wls__block wls__value"></span>
            }
          </div>
        }
        @default {
          <div class="wls__tiles"><span></span><span></span><span></span></div>
        }
      }
    </div>
  `,
  styles: `
    .wls { display: flex; min-height: 0; flex-direction: column; gap: .75rem; overflow: hidden; }
    .wls__head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
    .wls__block, .wls__tiles > span, .wls__ticks > span, .wls__avatar, .wls__dot {
      display: block; border-radius: .5rem; background: var(--color-surface-secondary); animation: wls-pulse 1.5s ease-in-out infinite;
    }
    .wls__title { width: 42%; height: .75rem; }
    .wls__action { width: 1.5rem; height: 1.5rem; }
    .wls__hero { width: 38%; height: 1.75rem; margin-top: .25rem; }
    .wls__track { width: 100%; height: .5rem; }
    .wls__tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; flex: 1; min-height: 3rem; }
    .wls__ticks { display: flex; justify-content: space-between; }
    .wls__ticks > span { width: .375rem; height: 1rem; }
    .wls__list, .wls__people { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: .65rem; flex: 1; }
    .wls__list .wls__block, .wls__people .wls__block { height: .625rem; }
    .wls__dot { width: .65rem; height: .65rem; border-radius: 999px; }
    .wls__avatar { width: 1.75rem; height: 1.75rem; border-radius: 999px; }
    .wls__value { width: 2.5rem; }
    @keyframes wls-pulse { 50% { opacity: .55; } }
    @media (prefers-reduced-motion: reduce) { .wls__block, .wls__tiles > span, .wls__ticks > span, .wls__avatar, .wls__dot { animation: none; } }
  `
})
export class WidgetLazySkeletonComponent {
  readonly kind = input<WidgetSkeleton>('summary');
}
