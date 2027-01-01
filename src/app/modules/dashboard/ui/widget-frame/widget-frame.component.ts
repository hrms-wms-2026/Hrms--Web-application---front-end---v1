import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Type,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { BootstrapWidget } from '../../models/dashboard-layout.model';
import { DashboardInitialRevealCoordinator } from '../../state/dashboard-initial-reveal-coordinator';
import { DASHBOARD_MANIFEST_LOADING } from '../../state/dashboard.store';
import { WIDGET_DATA, WidgetDataStore } from '../../widgets/widget-data';
import {
  DASHBOARD_WIDGET_INITIAL_READY,
  WidgetInitialReadyStore,
} from '../../widgets/widget-initial-ready';
import { WIDGET_REGISTRY, WidgetRegistryEntry } from '../../widgets/widget-registry';
import { WidgetComponentLoader } from '../../widgets/widget-component-loader';
import { UnsupportedWidgetComponent } from '../unsupported-widget/unsupported-widget.component';
import { WidgetLazySkeletonComponent } from '../widget-lazy-skeleton/widget-lazy-skeleton.component';

/**
 * Hosts one dashboard widget. Provides the per-widget WidgetDataContext to the card it renders.
 * View mode: no chrome, the card fills the frame. Edit mode: an overlay that is the drag handle and blocks
 * clicks/focus into the card, plus floating remove and resize buttons; none of it changes the card's size. The grid (F5) targets
 * `[data-drag-handle]` and `[data-resize-handle]`.
 */
@Component({
  selector: 'app-widget-frame',
  standalone: true,
  imports: [NgComponentOutlet, UnsupportedWidgetComponent, WidgetLazySkeletonComponent],
  providers: [
    WidgetDataStore,
    { provide: WIDGET_DATA, useExisting: WidgetDataStore },
    WidgetInitialReadyStore,
    { provide: DASHBOARD_WIDGET_INITIAL_READY, useExisting: WidgetInitialReadyStore },
  ],
  // The dashboard's load / refresh motion (.dash-motion is this frame's content box). Loaded here, unencapsulated,
  // instead of from the global styles.css, so it ships in the lazy dashboard chunk and not in the initial bundle.
  // Every rule is scoped under .dash-motion / .dash-replay-*, so being global changes nothing outside the dashboard.
  styleUrl: '../../dashboard-motion.css',
  encapsulation: ViewEncapsulation.None,
  template: `
    <!-- Edit chrome floats over the card and never takes space from it: the card keeps exactly its saved size,
         so the customize preview shows the same view (same size tier) as the saved dashboard. The chrome eases
         in and out (dash-frame rules in dashboard-motion.css). -->
    <div
      class="dash-frame relative flex h-full w-full flex-col"
      [class.dash-frame--editing]="editing()"
      [class.select-none]="editing()"
      data-testid="widget-frame"
    >
      <div class="relative min-h-0 w-full flex-1">
        <div
          class="dash-motion relative h-full w-full [&>*]:block [&>*]:h-full"
          data-testid="widget-content"
          [class.overflow-auto]="!overflowVisible() && !editing()"
          [class.overflow-hidden]="editing()"
          [class.overflow-visible]="overflowVisible() && !editing()"
        >
          @if (entry(); as e) {
            @if (loadFailed()) {
              <div
                class="dash-initial-live h-full w-full"
                data-testid="widget-live-content"
                [class.dash-initial-live--hidden]="hideLiveContent()"
                [attr.inert]="editing() || hideLiveContent() ? '' : null"
                [attr.aria-hidden]="hideLiveContent() ? 'true' : null"
              >
                <app-unsupported-widget [title]="widget().title" />
              </div>
            } @else if (component(); as c) {
              @if (mountComponent()) {
                <div
                  class="dash-initial-live h-full w-full [&>*]:block [&>*]:h-full"
                  data-testid="widget-live-content"
                  [class.dash-initial-live--hidden]="hideLiveContent()"
                  [attr.inert]="editing() || hideLiveContent() ? '' : null"
                  [attr.aria-hidden]="hideLiveContent() ? 'true' : null"
                >
                  <ng-container *ngComponentOutlet="c; inputs: e.inputs" />
                </div>
              }
            }
          } @else {
            <div
              class="dash-initial-live h-full w-full"
              data-testid="widget-live-content"
              [class.dash-initial-live--hidden]="hideLiveContent()"
              [attr.inert]="editing() || hideLiveContent() ? '' : null"
              [attr.aria-hidden]="hideLiveContent() ? 'true' : null"
            >
              <app-unsupported-widget [title]="widget().title" />
            </div>
          }
          @if (cachedNotice(); as notice) {
            <div
              class="dash-cached-notice"
              [class.dash-cached-notice--updating]="notice === 'updating'"
              role="status"
              data-testid="widget-cached-notice"
            >
              @if (notice === 'updating') {
                Updating…
              } @else {
                Couldn't update.
                <button type="button" data-testid="widget-cached-retry" (click)="retryCached()">
                  Retry
                </button>
              }
            </div>
          }
          @if (showInitialSkeleton()) {
            <div
              class="dash-initial-skeleton h-full w-full"
              data-testid="widget-initial-skeleton"
              [class.absolute]="coordinatedRevealActive()"
              [class.inset-0]="coordinatedRevealActive()"
              aria-hidden="true"
              animate.leave="dash-initial-skeleton--leave"
            >
              <app-widget-lazy-skeleton [kind]="skeletonKind()" />
            </div>
          }
        </div>
        @if (editing()) {
          <!-- The whole card is the drag handle while editing; it also blocks clicks into the card. -->
          <div
            class="dash-frame__overlay absolute inset-0 z-10 cursor-grab touch-none rounded-xl active:cursor-grabbing"
            data-testid="widget-edit-overlay"
            data-drag-handle
            aria-hidden="true"
            animate.enter="dash-frame__fade-enter"
            animate.leave="dash-frame__fade-leave"
          >
            <span class="dash-frame__grip">
              <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                <circle cx="3.5" cy="5.5" r="1.25" />
                <circle cx="8" cy="5.5" r="1.25" />
                <circle cx="12.5" cy="5.5" r="1.25" />
                <circle cx="3.5" cy="10.5" r="1.25" />
                <circle cx="8" cy="10.5" r="1.25" />
                <circle cx="12.5" cy="10.5" r="1.25" />
              </svg>
            </span>
          </div>
          <button
            type="button"
            class="dash-frame__remove absolute right-2 top-2 z-20 flex h-7 w-7 items-center justify-center rounded-full"
            [attr.aria-label]="'Remove ' + widget().title"
            [attr.title]="'Remove ' + widget().title"
            animate.enter="dash-frame__pop-enter"
            animate.leave="dash-frame__fade-leave"
            (click)="remove.emit()"
          >
            <svg
              class="h-3.5 w-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        }
      </div>

      @if (editing()) {
        <div
          class="absolute bottom-0 right-0 z-20 flex h-7 w-7 cursor-nwse-resize touch-none items-center justify-center rounded-br-xl rounded-tl-lg bg-[var(--color-surface)] text-[var(--color-text-secondary)] shadow-sm ring-1 ring-[var(--color-border)] hover:text-[var(--color-accent)]"
          data-resize-handle
          aria-hidden="true"
          animate.enter="dash-frame__pop-enter"
          animate.leave="dash-frame__fade-leave"
        >
          <svg
            class="h-3.5 w-3.5"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M14 6v8H6M14 14 7 7" />
          </svg>
        </div>
      }
    </div>
  `,
  host: { class: 'block h-full w-full' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WidgetFrameComponent {
  readonly widget = input.required<BootstrapWidget>();
  readonly editing = input(false);
  readonly initialRevealGeneration = input<number | null>(null);
  readonly remove = output<void>();

  private readonly dataStore = inject(WidgetDataStore);
  private readonly initialReady = inject(WidgetInitialReadyStore);
  private readonly revealCoordinator = inject(DashboardInitialRevealCoordinator, {
    optional: true,
  });
  private readonly manifestLoadingEnabled = inject(DASHBOARD_MANIFEST_LOADING);
  private readonly componentLoader = inject(WidgetComponentLoader);

  /** Registry entry to render, or null for the unsupported placeholder. */
  protected readonly entry = computed(() => {
    const w = this.widget();
    if (w.dataState.status === 'error' && w.dataState.error === 'UNSUPPORTED_WIDGET') {
      return null;
    }
    return WIDGET_REGISTRY[w.widgetKey] ?? null;
  });

  protected readonly overflowVisible = computed(() => this.entry()?.overflowVisible === true);

  protected readonly skeletonKind = computed(() => this.entry()?.skeleton ?? 'summary');

  protected readonly coordinatedRevealActive = computed(
    () =>
      this.manifestLoadingEnabled &&
      this.revealCoordinator !== null &&
      this.initialRevealGeneration() !== null,
  );

  private readonly coordinatedSkeletonVisible = computed(() => {
    const generation = this.initialRevealGeneration();
    return (
      this.coordinatedRevealActive() &&
      generation !== null &&
      this.revealCoordinator!.isSkeletonVisible(this.widget().instanceId, generation)
    );
  });

  protected readonly hideLiveContent = computed(() => this.coordinatedSkeletonVisible());

  protected readonly mountComponent = computed(
    () => this.coordinatedRevealActive() || this.widget().dataState.status !== 'loading',
  );

  /** What to say over a card that is showing a remembered copy; null once the server has answered. */
  protected readonly cachedNotice = computed<'updating' | 'failed' | null>(() => {
    const state = this.dataStore.state();
    if (!state.cached || this.editing() || this.hideLiveContent()) return null;
    return state.status === 'error' ? 'failed' : 'updating';
  });

  /** Coordinated first reveal, or the legacy per-frame lazy/data skeleton when the switch is off. */
  protected readonly showInitialSkeleton = computed(() => {
    if (this.coordinatedRevealActive()) return this.coordinatedSkeletonVisible();
    return (
      this.entry() !== null &&
      !this.loadFailed() &&
      (this.component() === null || this.widget().dataState.status === 'loading')
    );
  });

  /** The card component once its lazy chunk has loaded, tagged with the entry it belongs to. */
  private readonly loaded = signal<{ entry: WidgetRegistryEntry; component: Type<unknown> } | null>(
    null,
  );
  private readonly failedEntry = signal<WidgetRegistryEntry | null>(null);

  /** Loaded component for the current entry; null while its chunk is still downloading. */
  protected readonly component = computed(() => {
    const l = this.loaded();
    return l && l.entry === this.entry() ? l.component : null;
  });

  protected readonly loadFailed = computed(() => {
    const e = this.entry();
    return e !== null && this.failedEntry() === e;
  });

  protected retryCached(): void {
    this.dataStore.refresh();
  }

  private boundId: string | null = null;
  private boundState: unknown = null;
  private boundData: unknown = null;

  constructor() {
    effect(() => {
      const generation = this.initialRevealGeneration();
      const widget = this.widget();
      if (!this.coordinatedRevealActive() || generation === null) return;
      const entry = this.entry();
      this.initialReady.bind(
        widget.instanceId,
        generation,
        entry?.initialReadiness === 'component',
      );
      if (!entry || this.loadFailed()) {
        this.initialReady.settle();
        return;
      }
      if (
        entry.initialReadiness === 'frame' &&
        this.component() !== null &&
        (widget.dataState.status === 'success' ||
          widget.dataState.status === 'error' ||
          widget.dataState.cached)
      ) {
        this.initialReady.settle();
      }
    });

    effect(() => {
      const e = this.entry();
      if (!e || this.loaded()?.entry === e) {
        return;
      }
      untracked(() => {
        this.componentLoader.load(this.widget().widgetKey).then(
          (component) => {
            if (this.entry() === e) {
              this.loaded.set({ entry: e, component });
            }
          },
          () => {
            // Chunk download failed (offline, or a deploy replaced the hashed file): show the placeholder.
            if (this.entry() === e) {
              this.failedEntry.set(e);
            }
          },
        );
      });
    });

    effect(() => {
      const w = this.widget();
      // Layout-only changes (move/resize) replace the widget object; only re-seed when the seed itself changed.
      if (
        w.instanceId === this.boundId &&
        w.dataState === this.boundState &&
        w.data === this.boundData
      ) {
        return;
      }
      this.boundId = w.instanceId;
      this.boundState = w.dataState;
      this.boundData = w.data;
      this.dataStore.bind({ instanceId: w.instanceId, state: w.dataState, data: w.data });
    });
  }
}
