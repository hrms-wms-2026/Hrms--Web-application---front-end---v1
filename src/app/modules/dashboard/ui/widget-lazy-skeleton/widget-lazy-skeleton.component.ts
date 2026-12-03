import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { WidgetSkeleton } from '../../widgets/widget-registry';

/**
 * Outer frame (corner radius and padding) of each named card, copied from the card itself so the skeleton's
 * content starts where the card's content will. Generic shapes keep the original frame.
 */
const FRAME: Partial<Record<WidgetSkeleton, string>> = {
  'today-at-a-glance': 'rounded-2xl p-5',
  'weekly-progress': 'rounded-xl px-4 py-3',
  'quick-actions': 'rounded-2xl px-3 py-2.5 justify-center',
  'today-schedule': 'rounded-2xl p-4',
  'action-center': 'rounded-2xl p-5',
  'active-projects': 'rounded-2xl p-5',
};
const GENERIC_FRAME = 'rounded-xl p-4';

/**
 * Decorative card-body placeholder. Pure presentation: no data, no requests, no chart code. The dashboard grid
 * places it in the same rectangle the card will use; the named shapes follow their card's own section order
 * (today-at-a-glance-card, weekly-progress-card, quick-actions-card, todays-schedule-card, action-center-card,
 * active-projects-card), so the first reveal swaps content, not layout.
 */
@Component({
  selector: 'app-widget-lazy-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block h-full' },
  template: `
    <div
      [class]="'wls h-full border border-[var(--color-border)] bg-[var(--widget-card-bg,var(--color-surface))] ' + frame()"
      aria-hidden="true"
      data-testid="widget-lazy-skeleton"
      [attr.data-skeleton]="kind()"
    >
      @switch (kind()) {
        @case ('progress') {
          <ng-container [ngTemplateOutlet]="genericHead" />
          <span class="wls__block wls__hero"></span>
          <span class="wls__block wls__track"></span>
          <div class="wls__tiles"><span></span><span></span><span></span></div>
        }
        @case ('timeline') {
          <ng-container [ngTemplateOutlet]="genericHead" />
          <div class="wls__tiles"><span></span><span></span></div>
          <span class="wls__block wls__track"></span>
          <div class="wls__ticks"><span></span><span></span><span></span><span></span></div>
        }
        @case ('people') {
          <ng-container [ngTemplateOutlet]="genericHead" />
          <div class="wls__people">
            @for (row of [0, 1, 2]; track row) {
              <span class="wls__avatar"></span><span class="wls__block"></span><span class="wls__block wls__value"></span>
            }
          </div>
        }
        @case ('list') {
          <ng-container [ngTemplateOutlet]="genericHead" />
          <div class="wls__list">
            @for (row of [0, 1, 2, 3]; track row) {
              <span class="wls__dot"></span><span class="wls__block"></span><span class="wls__block wls__value"></span>
            }
          </div>
        }

        @case ('today-at-a-glance') {
          <!-- Greeting (two big lines, subtitle, date) beside the illustration; then the status tiles and the
               Today's Activity bar at the bottom. -->
          <span class="wls__block wls__glance-art"></span>
          <div class="wls__glance-head">
            <span class="wls__block wls__greet"></span>
            <span class="wls__block wls__greet wls__greet--name"></span>
            <span class="wls__block wls__line wls__w-60"></span>
            <span class="wls__block wls__line wls__w-40"></span>
          </div>
          <div class="wls__glance-foot">
            <div class="wls__glance-tiles" data-part="glance-tiles">
              <div class="wls__glance-tile">
                <span class="wls__circle wls__circle--lg"></span>
                <div class="wls__stack"><span class="wls__block wls__line wls__w-60"></span><span class="wls__block wls__line wls__w-80"></span></div>
                <div class="wls__glance-figure"><span class="wls__block wls__line"></span><span class="wls__block wls__figure"></span></div>
              </div>
              <div class="wls__glance-tile">
                <span class="wls__circle wls__circle--lg"></span>
                <div class="wls__stack"><span class="wls__block wls__line wls__w-80"></span><span class="wls__block wls__figure"></span><span class="wls__block wls__line wls__w-60"></span></div>
              </div>
            </div>
            <div class="wls__activity" data-part="activity">
              <div class="wls__head">
                <span class="wls__block wls__line wls__w-30"></span>
                <div class="wls__legend"><span class="wls__block"></span><span class="wls__block"></span><span class="wls__block"></span><span class="wls__block"></span></div>
              </div>
              <span class="wls__block wls__activity-bar"></span>
              <div class="wls__ticks wls__ticks--labels">
                @for (tick of [0, 1, 2, 3, 4, 5, 6, 7, 8]; track tick) {
                  <span class="wls__block"></span>
                }
              </div>
            </div>
          </div>
        }

        @case ('weekly-progress') {
          <!-- Card header (icon, title, week picker); Worked / Expected and % Completed; the progress bar; the
               weekly worked hours chart; the change on last week. -->
          <div class="wls__head wls__head--card">
            <div class="wls__icon-title"><span class="wls__block wls__icon--sm"></span><span class="wls__block wls__line wls__w-50"></span></div>
            <span class="wls__block wls__pill"></span>
          </div>
          <div class="wls__wp-summary">
            <div class="wls__stack"><span class="wls__block wls__big wls__w-60"></span><span class="wls__block wls__line wls__w-40"></span></div>
            <div class="wls__stack wls__stack--end"><span class="wls__block wls__big wls__w-50"></span><span class="wls__block wls__line wls__w-40"></span></div>
          </div>
          <span class="wls__block wls__track"></span>
          <div class="wls__wp-chart" data-part="hours-chart">
            <div class="wls__head">
              <span class="wls__block wls__line wls__w-40"></span>
              <span class="wls__block wls__line wls__legend-key"></span>
            </div>
            <div class="wls__bars">
              @for (day of [0, 1, 2, 3, 4]; track day) {
                <div class="wls__bar"><span class="wls__bar-fill" [style.height.%]="barFill[day]"></span></div>
              }
            </div>
            <div class="wls__bar-labels">
              @for (day of [0, 1, 2, 3, 4]; track day) {
                <span class="wls__block"></span>
              }
            </div>
          </div>
          <span class="wls__block wls__line wls__w-50 wls__wp-delta"></span>
        }

        @case ('quick-actions') {
          <!-- Small heading over one row of filled action buttons. -->
          <span class="wls__block wls__qa-title"></span>
          <div class="wls__qa-list">
            @for (action of [0, 1, 2]; track action) {
              <div class="wls__qa-btn"><span class="wls__qa-icon"></span><span class="wls__qa-label"></span></div>
            }
          </div>
        }

        @case ('today-schedule') {
          <!-- Icon, title and "Open planner"; the four-stat strip; then numbered event cards, top aligned. -->
          <div class="wls__head">
            <div class="wls__icon-title"><span class="wls__block wls__icon"></span><div class="wls__stack"><span class="wls__block wls__line wls__w-60"></span><span class="wls__block wls__line wls__w-80"></span></div></div>
            <span class="wls__block wls__pill"></span>
          </div>
          <div class="wls__stats">
            @for (stat of [0, 1, 2, 3]; track stat) {
              <div class="wls__stat"><span class="wls__circle wls__circle--md"></span><div class="wls__stack"><span class="wls__block wls__line wls__w-50"></span><span class="wls__block wls__line wls__w-80"></span></div></div>
            }
          </div>
          <ol class="wls__events">
            @for (row of [0, 1, 2]; track row) {
              <li class="wls__event">
                <span class="wls__circle"></span>
                <div class="wls__event-card">
                  <div class="wls__head"><span class="wls__block wls__line wls__w-30"></span><span class="wls__block wls__line wls__w-40"></span></div>
                  <div class="wls__head"><span class="wls__block wls__line wls__w-30"></span><span class="wls__block wls__line wls__w-20"></span></div>
                </div>
              </li>
            }
          </ol>
        }

        @case ('action-center') {
          <!-- Icon and title, filter chips, then inbox rows (person, two lines, age, approve / reject). -->
          <div class="wls__icon-title"><span class="wls__block wls__icon--md"></span><div class="wls__stack"><span class="wls__block wls__line wls__w-30"></span><span class="wls__block wls__line wls__w-50"></span></div></div>
          <div class="wls__chips"><span class="wls__block"></span><span class="wls__block"></span><span class="wls__block"></span></div>
          <ul class="wls__inbox">
            @for (row of [0, 1, 2, 3]; track row) {
              <li class="wls__inbox-row">
                <span class="wls__circle"></span>
                <div class="wls__stack"><span class="wls__block wls__line wls__w-80"></span><span class="wls__block wls__line wls__w-40"></span></div>
                <span class="wls__block wls__line wls__age"></span>
                <span class="wls__block wls__square"></span>
                <span class="wls__block wls__square"></span>
              </li>
            }
          </ul>
        }

        @case ('active-projects') {
          <!-- Icon, title and count with "View All"; then one row per project: icon, name, progress bar, %. -->
          <div class="wls__head">
            <div class="wls__icon-title"><span class="wls__block wls__icon"></span><span class="wls__block wls__line wls__w-50"></span><span class="wls__block wls__count"></span></div>
            <span class="wls__block wls__pill"></span>
          </div>
          <div class="wls__projects">
            @for (row of [0, 1, 2, 3]; track row) {
              <div class="wls__project">
                <span class="wls__block wls__icon--lg"></span>
                <span class="wls__block wls__line wls__project-name"></span>
                <span class="wls__block wls__project-track"></span>
                <span class="wls__block wls__line wls__project-pct"></span>
              </div>
            }
          </div>
        }

        @default {
          <ng-container [ngTemplateOutlet]="genericHead" />
          <div class="wls__tiles"><span></span><span></span><span></span></div>
        }
      }
    </div>

    <ng-template #genericHead>
      <div class="wls__head">
        <span class="wls__block wls__title"></span>
        <span class="wls__block wls__action"></span>
      </div>
    </ng-template>
  `,
  imports: [NgTemplateOutlet],
  styles: `
    :host { container-type: size; }
    .wls { position: relative; display: flex; min-height: 0; flex-direction: column; gap: .75rem; overflow: hidden; }
    .wls__head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
    .wls__block, .wls__tiles > span, .wls__ticks > span, .wls__avatar, .wls__dot, .wls__circle, .wls__bar,
    .wls__qa-icon, .wls__qa-label {
      display: block; border-radius: .5rem; background: var(--color-surface-secondary); animation: wls-pulse 1.5s ease-in-out infinite;
    }

    /* Generic shapes */
    .wls__title { width: 42%; height: .75rem; }
    .wls__action { width: 1.5rem; height: 1.5rem; }
    .wls__hero { width: 38%; height: 1.75rem; margin-top: .25rem; }
    .wls__track { width: 100%; height: .5rem; flex-shrink: 0; border-radius: 999px; }
    .wls__tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; flex: 1; min-height: 3rem; }
    .wls__ticks { display: flex; justify-content: space-between; }
    .wls__ticks > span { width: .375rem; height: 1rem; }
    .wls__list, .wls__people { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: .65rem; flex: 1; }
    .wls__list .wls__block, .wls__people .wls__block { height: .625rem; }
    .wls__dot { width: .65rem; height: .65rem; border-radius: 999px; }
    .wls__avatar { width: 1.75rem; height: 1.75rem; border-radius: 999px; }
    .wls__value { width: 2.5rem; }

    /* Shared parts of the named shapes */
    .wls__stack { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: .4rem; }
    .wls__stack--end { align-items: flex-end; }
    .wls__line { height: .625rem; flex-shrink: 0; }
    .wls__w-20 { width: 20%; } .wls__w-30 { width: 30%; } .wls__w-40 { width: 40%; } .wls__w-50 { width: 50%; }
    .wls__w-60 { width: 60%; } .wls__w-80 { width: 80%; }
    .wls__big { height: 2rem; }
    .wls__circle { width: 1.75rem; height: 1.75rem; flex-shrink: 0; border-radius: 999px; }
    .wls__circle--md { width: 2rem; height: 2rem; }
    .wls__circle--lg { width: 3rem; height: 3rem; }
    .wls__pill { width: 6rem; height: 1.75rem; flex-shrink: 0; border-radius: 999px; }
    .wls__icon { width: 2.5rem; height: 2.5rem; flex-shrink: 0; border-radius: .75rem; }
    .wls__icon--sm { width: 1rem; height: 1rem; flex-shrink: 0; border-radius: .25rem; }
    .wls__icon--md { width: 2rem; height: 2rem; flex-shrink: 0; border-radius: .5rem; }
    .wls__icon--lg { width: 2.5rem; height: 2.5rem; flex-shrink: 0; border-radius: .75rem; }
    .wls__icon-title { display: flex; min-width: 0; flex: 1; align-items: center; gap: .625rem; }
    .wls__count { width: 1.75rem; height: 1.125rem; flex-shrink: 0; border-radius: 999px; }
    .wls__square { width: 1.5rem; height: 1.5rem; flex-shrink: 0; border-radius: .5rem; }

    /* Today at a Glance */
    .wls__glance-art { position: absolute; top: 0; right: 0; width: 54%; height: 54%; border-radius: 0 1rem 0 2rem; opacity: .35; animation: none; }
    .wls__glance-head { position: relative; display: flex; flex: 1; max-width: 56%; flex-direction: column; gap: .6rem; }
    .wls__greet { width: 70%; height: 1.6rem; }
    .wls__greet--name { width: 90%; }
    .wls__glance-foot { position: relative; display: flex; flex-direction: column; gap: 1rem; }
    .wls__glance-tiles { display: grid; grid-template-columns: 1.65fr 1fr; gap: .75rem; }
    .wls__glance-tile { display: flex; min-width: 0; align-items: center; gap: .75rem; border-radius: 1rem; border: 1px solid var(--color-border); padding: .875rem; }
    .wls__glance-figure { display: flex; width: 28%; flex-direction: column; gap: .4rem; border-left: 1px solid var(--color-border); padding-left: .75rem; }
    .wls__figure { width: 70%; height: 1.25rem; }
    .wls__activity { display: flex; flex-direction: column; gap: .5rem; border-radius: 1rem; border: 1px solid var(--color-border); padding: .75rem .875rem; }
    .wls__legend { display: flex; gap: .5rem; }
    .wls__legend > span { width: 2.5rem; height: .5rem; }
    .wls__activity-bar { width: 100%; height: 1.25rem; border-radius: 999px; }
    .wls__ticks--labels > span { width: 1.75rem; height: .4rem; }

    /* Weekly progress */
    .wls__head--card { margin-bottom: -.25rem; }
    .wls__wp-summary { display: flex; align-items: flex-end; justify-content: space-between; gap: 1rem; }
    .wls__wp-chart { display: flex; min-height: 0; flex: 1; flex-direction: column; gap: .5rem; }
    .wls__legend-key { width: 3.5rem; }
    .wls__bars { display: grid; min-height: 0; flex: 1; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 15%; padding: 0 1.5rem; }
    .wls__bar { position: relative; height: 100%; border-radius: .25rem; opacity: .55; animation: none; }
    .wls__bar-fill { position: absolute; inset: auto 0 0 0; border-radius: .25rem; background: var(--color-surface-secondary); filter: brightness(.94); }
    .wls__bar-labels { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 15%; padding: 0 1.5rem; }
    .wls__bar-labels > span { width: 60%; height: .5rem; justify-self: center; }
    .wls__wp-delta { margin-top: auto; }
    /* A short card has no room for the chart (planWeeklyProgressSections drops it too). */
    @container (max-height: 260px) { .wls__wp-chart { display: none; } }

    /* Quick Actions */
    .wls__qa-title { width: 5rem; height: .625rem; }
    .wls__qa-list { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .5rem; }
    .wls__qa-btn { display: flex; min-width: 0; height: 2.75rem; align-items: center; justify-content: center; gap: .625rem; border-radius: .75rem; background: var(--color-surface-secondary); opacity: .7; }
    .wls__qa-icon { width: 1.1rem; height: 1.1rem; border-radius: .3rem; filter: brightness(.92); }
    .wls__qa-label { width: 45%; height: .625rem; filter: brightness(.92); }

    /* Today's Schedule */
    .wls__stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .75rem; border-radius: 1rem; border: 1px solid var(--color-border); padding: .75rem; }
    .wls__stat { display: flex; min-width: 0; align-items: center; gap: .5rem; }
    .wls__events { display: flex; flex-direction: column; gap: .5rem; margin: 0; padding: 0; list-style: none; }
    .wls__event { display: flex; align-items: flex-start; gap: .625rem; }
    .wls__event-card { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: .6rem; border-radius: 1rem; border: 1px solid var(--color-border); padding: .75rem; }

    /* Action Center */
    .wls__chips { display: flex; gap: .375rem; }
    .wls__chips > span { width: 4.5rem; height: 1.75rem; border-radius: 999px; }
    .wls__inbox { display: flex; flex-direction: column; margin: 0; padding: 0; list-style: none; }
    .wls__inbox-row { display: flex; align-items: center; gap: .75rem; padding: .7rem 0; border-bottom: 1px solid var(--color-border); }
    .wls__inbox-row:last-child { border-bottom: 0; }
    .wls__age { width: 2.5rem; }

    /* Active Projects */
    .wls__projects { display: flex; flex-direction: column; gap: 1.1rem; margin-top: .25rem; }
    .wls__project { display: flex; align-items: center; gap: .75rem; }
    .wls__project-name { min-width: 0; flex: 1; max-width: 40%; }
    .wls__project-track { width: 7rem; height: .375rem; flex-shrink: 0; margin-left: auto; border-radius: 999px; }
    .wls__project-pct { width: 2.25rem; }

    @keyframes wls-pulse { 50% { opacity: .55; } }
    @media (prefers-reduced-motion: reduce) {
      .wls__block, .wls__tiles > span, .wls__ticks > span, .wls__avatar, .wls__dot, .wls__circle, .wls__qa-icon, .wls__qa-label { animation: none; }
    }
  `
})
export class WidgetLazySkeletonComponent {
  readonly kind = input<WidgetSkeleton>('summary');
  protected readonly frame = computed(() => FRAME[this.kind()] ?? GENERIC_FRAME);
  /** Fixed, data-free bar heights so the chart area reads as a chart rather than a blank box. */
  protected readonly barFill = [55, 50, 45, 30, 20];
}
