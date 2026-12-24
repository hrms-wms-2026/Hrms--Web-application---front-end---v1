import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { RealtimeConversationAttachment } from '../../../../core/realtime/inbox-realtime.models';
import { ChatImageCache } from './chat-image-cache.service';

/** Bigger pictures wait for a click: there is no thumbnail endpoint, so a bubble downloads the whole file. */
export const AUTO_LOAD_MAX_BYTES = 5 * 1024 * 1024;

/** A picture inside a chat bubble: fetched when it scrolls into view, opened full page on click. */
@Component({
  selector: 'app-chat-image',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="ci"
      [class.ci--tile]="tile()"
      [class.ci--waiting]="state()?.status !== 'ready'"
      [class.ci--loading]="loading()"
      [attr.data-testid]="'chat-image-' + image().id"
      [attr.aria-label]="label()"
      [attr.aria-busy]="loading()"
      (click)="onClick()"
    >
      @if (state(); as s) {
        @if (s.status === 'ready') {
          <img
            class="ci__img"
            [src]="s.url"
            alt=""
            (load)="shown.emit()"
            (error)="cache.markFailed(image().id)"
          />
        } @else if (s.status === 'failed') {
          <span class="ci__note">Could not load. Try again</span>
        }
      } @else if (tooBig()) {
        <span class="ci__note">Show image ({{ megabytes() }} MB)</span>
      }
    </button>
  `,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .ci {
        display: block;
        max-width: 100%;
        padding: 0;
        overflow: hidden;
        border: 0;
        border-radius: 10px;
        background: transparent;
        color: var(--color-text-secondary);
        font: inherit;
        cursor: zoom-in;
      }
      .ci:focus-visible {
        outline: 2px solid var(--color-focus-ring);
        outline-offset: 2px;
      }
      .ci--waiting {
        display: flex;
        width: 240px;
        height: 170px;
        align-items: center;
        justify-content: center;
        background: var(--color-surface-secondary);
        cursor: pointer;
      }
      .ci--loading {
        background: linear-gradient(
            100deg,
            transparent 30%,
            color-mix(in srgb, var(--color-surface) 70%, transparent) 50%,
            transparent 70%
          )
          var(--color-surface-secondary);
        background-size: 220% 100%;
        animation: ci-shimmer 1.3s linear infinite;
      }
      .ci__img {
        display: block;
        /* Not a percentage: the bubble would then size itself to the picture's full width. */
        max-width: min(300px, 62vw);
        max-height: 320px;
        animation: ci-in 200ms ease-out;
      }
      .ci--tile {
        width: 100%;
        height: auto;
        aspect-ratio: 1;
      }
      .ci--tile .ci__img {
        width: 100%;
        max-width: none;
        height: 100%;
        max-height: none;
        object-fit: cover;
      }
      .ci__note {
        padding: 8px;
        font-size: 12px;
        font-weight: 600;
      }
      @keyframes ci-in {
        from {
          opacity: 0;
        }
      }
      @keyframes ci-shimmer {
        from {
          background-position: 160% 0;
        }
        to {
          background-position: -60% 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .ci--loading,
        .ci__img {
          animation: none;
        }
      }
    `,
  ],
})
export class ChatImageComponent {
  protected readonly cache = inject(ChatImageCache);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  conversationId = input.required<string>();
  image = input.required<RealtimeConversationAttachment>();
  /** One of several in a message: a square in the grid instead of the picture's own shape. */
  tile = input(false);
  /** Clicked while it is showing: the host opens the viewer. */
  opened = output<void>();
  /** The picture took its real height, so a reader at the bottom can be kept there. */
  shown = output<void>();

  protected readonly state = computed(() => this.cache.state(this.image().id));
  protected readonly tooBig = computed(() => this.image().sizeBytes > AUTO_LOAD_MAX_BYTES);
  protected readonly loading = computed(() => {
    const state = this.state();
    return state ? state.status === 'loading' : !this.tooBig();
  });
  protected readonly megabytes = computed(() => (this.image().sizeBytes / 1_048_576).toFixed(1));
  protected readonly label = computed(() => {
    const name = this.image().fileName;
    if (this.state()?.status === 'failed') return `Try loading ${name} again`;
    return this.state() || !this.tooBig() ? `Open ${name}` : `Show ${name}`;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (this.tooBig()) return;
      if (typeof IntersectionObserver === 'undefined') {
        this.load();
        return;
      }
      const observer = new IntersectionObserver((entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        this.load();
      });
      observer.observe(this.host.nativeElement);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

  protected onClick(): void {
    if (this.state()?.status === 'ready') this.opened.emit();
    else this.load();
  }

  private load(): void {
    this.cache.load(this.conversationId(), this.image().id);
  }
}
