import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { WidgetSkeleton } from '../../widgets/widget-registry';

/** Skeletons that draw their own header, because the card's header is part of its recognisable shape. */
const OWN_HEADER: ReadonlySet<WidgetSkeleton> = new Set<WidgetSkeleton>([
  'today-at-a-glance',
  'weekly-progress',
  'quick-actions',
  'today-schedule',
  'action-center',
  'active-projects',
]);

/**
 * Decorative card-body placeholder. Pure presentation: no data, no requests, no chart code. The dashboard grid
 * places it in the same rectangle the card will use, so it only has to suggest the card's inner structure.
 */
@Component({
  selector: 'app-widget-lazy-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  template: `
    <div
      class="wls h-full rounded-xl border border-[var(--color-border)] bg-[var(--widget-card-bg,var(--color-surface))]"
      [class.p-4]="kind() !== 'quick-actions'"
      [class.wls--compact]="kind() === 'quick-actions'"
      aria-hidden="true"
      data-testid="widget-lazy-skeleton"
      [attr.data-skeleton]="kind()"
    >
      @if (!ownHeader()) {
        <div class="wls__head">
          <span class="wls__block wls__title"></span>
          <span class="wls__block wls__action"></span>
        </div>
      }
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
        @case ('today-at-a-glance') {
          <!-- Greeting, subtitle, then the status and worked-time tiles. -->
          <span class="wls__block wls__greeting"></span>
          <span class="wls__block wls__subtitle"></span>
          <div class="wls__glance">
            @for (tile of [0, 1]; track tile) {
              <div class="wls__glance-tile">
                <span class="wls__circle wls__circle--lg"></span>
                <div class="wls__stack"><span class="wls__block wls__line"></span><span class="wls__block wls__line wls__line--short"></span></div>
              </div>
            }
          </div>
        }
        @case ('weekly-progress') {
          <!-- Title with week picker, donut with its figures, then the day bars. -->
          <div class="wls__head">
            <span class="wls__block wls__title"></span>
            <span class="wls__block wls__pill"></span>
          </div>
          <div class="wls__donut-row">
            <span class="wls__donut"></span>
            <div class="wls__stack"><span class="wls__block wls__hero"></span><span class="wls__block wls__line"></span><span class="wls__block wls__line wls__line--short"></span></div>
          </div>
          <div class="wls__bars">
            @for (day of [0, 1, 2, 3, 4, 5, 6]; track day) {
              <span class="wls__block"></span>
            }
          </div>
        }
        @case ('quick-actions') {
          <!-- Small heading over one row of action buttons. -->
          <span class="wls__block wls__qa-title"></span>
          <div class="wls__qa-list">
            @for (action of [0, 1, 2]; track action) {
              <div class="wls__qa-btn"><span class="wls__circle"></span><span class="wls__block wls__line"></span></div>
            }
          </div>
        }
        @case ('today-schedule') {
          <!-- Icon, title and "Open planner" link; the four-stat strip; then event rows. -->
          <div class="wls__head">
            <div class="wls__icon-title"><span class="wls__block wls__icon"></span><div class="wls__stack"><span class="wls__block wls__line"></span><span class="wls__block wls__line wls__line--short"></span></div></div>
            <span class="wls__block wls__pill"></span>
          </div>
          <div class="wls__stats">
            @for (stat of [0, 1, 2, 3]; track stat) {
              <div class="wls__stack"><span class="wls__block wls__line"></span><span class="wls__block wls__line wls__line--short"></span></div>
            }
          </div>
          <div class="wls__list">
            @for (row of [0, 1, 2]; track row) {
              <span class="wls__dot"></span><span class="wls__block"></span><span class="wls__block wls__value"></span>
            }
          </div>
        }
        @case ('action-center') {
          <!-- Icon and title, filter chips, then inbox rows. -->
          <div class="wls__icon-title"><span class="wls__block wls__icon"></span><div class="wls__stack"><span class="wls__block wls__line"></span><span class="wls__block wls__line wls__line--short"></span></div></div>
          <div class="wls__chips"><span class="wls__block"></span><span class="wls__block"></span><span class="wls__block"></span></div>
          <div class="wls__rows">
            @for (row of [0, 1, 2, 3]; track row) {
              <span class="wls__block"></span>
            }
          </div>
        }
        @case ('active-projects') {
          <!-- Icon, title and count; then project rows with an icon, a name and a progress track. -->
          <div class="wls__head">
            <div class="wls__icon-title"><span class="wls__block wls__icon"></span><span class="wls__block wls__line"></span><span class="wls__block wls__count"></span></div>
          </div>
          <div class="wls__projects">
            @for (row of [0, 1, 2]; track row) {
              <div class="wls__project">
                <span class="wls__block wls__icon"></span>
                <div class="wls__stack"><span class="wls__block wls__line"></span><span class="wls__block wls__track"></span></div>
              </div>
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
    .wls--compact { justify-content: center; gap: .375rem; padding: .625rem .75rem; }
    .wls__head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
    .wls__block, .wls__tiles > span, .wls__ticks > span, .wls__avatar, .wls__dot, .wls__circle, .wls__donut {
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

    .wls__stack { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: .4rem; }
    .wls__line { width: 70%; height: .625rem; }
    .wls__line--short { width: 45%; }
    .wls__circle { width: 1.75rem; height: 1.75rem; flex-shrink: 0; border-radius: 999px; }
    .wls__circle--lg { width: 3rem; height: 3rem; }
    .wls__pill { width: 5.5rem; height: 1.5rem; border-radius: 999px; }
    .wls__icon { width: 2.25rem; height: 2.25rem; flex-shrink: 0; border-radius: .75rem; }
    .wls__icon-title { display: flex; min-width: 0; flex: 1; align-items: center; gap: .625rem; }
    .wls__count { width: 1.75rem; height: 1.125rem; flex-shrink: 0; border-radius: 999px; }

    .wls__greeting { width: 55%; height: 1.25rem; }
    .wls__subtitle { width: 35%; height: .75rem; }
    .wls__glance { display: grid; flex: 1; grid-template-columns: 1.65fr 1fr; align-content: end; gap: .75rem; }
    .wls__glance-tile { display: flex; align-items: center; gap: .75rem; border-radius: 1rem; border: 1px solid var(--color-border); padding: .75rem; }

    .wls__donut-row { display: flex; flex: 1; align-items: center; gap: 1rem; min-height: 0; }
    .wls__donut { width: 6rem; height: 6rem; flex-shrink: 0; border-radius: 999px; background: none; border: .75rem solid var(--color-surface-secondary); }
    .wls__bars { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); align-items: end; gap: .375rem; height: 2rem; }
    .wls__bars > span { height: 100%; }
    .wls__bars > span:nth-child(odd) { height: 60%; }

    .wls__qa-title { width: 5rem; height: .625rem; }
    .wls__qa-list { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; }
    .wls__qa-btn { display: flex; min-width: 0; align-items: center; gap: .5rem; border-radius: .75rem; border: 1px solid var(--color-border); padding: .375rem .5rem; }

    .wls__stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .75rem; border-radius: 1rem; border: 1px solid var(--color-border); padding: .625rem; }

    .wls__chips { display: flex; gap: .375rem; }
    .wls__chips > span { width: 4rem; height: 1.5rem; border-radius: 999px; }
    .wls__rows { display: flex; flex: 1; flex-direction: column; gap: .5rem; }
    .wls__rows > span { height: 2.5rem; }

    .wls__projects { display: flex; flex: 1; flex-direction: column; gap: 1rem; }
    .wls__project { display: flex; align-items: center; gap: .75rem; }

    @keyframes wls-pulse { 50% { opacity: .55; } }
    @media (prefers-reduced-motion: reduce) {
      .wls__block, .wls__tiles > span, .wls__ticks > span, .wls__avatar, .wls__dot, .wls__circle, .wls__donut { animation: none; }
    }
  `
})
export class WidgetLazySkeletonComponent {
  readonly kind = input<WidgetSkeleton>('summary');
  protected readonly ownHeader = computed(() => OWN_HEADER.has(this.kind()));
}
