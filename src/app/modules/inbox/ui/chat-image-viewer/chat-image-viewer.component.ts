import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import { RealtimeConversationAttachment } from '../../../../core/realtime/inbox-realtime.models';
import { ChatImageCache } from '../chat-image/chat-image-cache.service';

/** A chat's pictures full page: previous/next (buttons or arrow keys), download, Escape or a click outside closes. */
@Component({
  selector: 'app-chat-image-viewer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialog
      tabindex="-1"
      class="civ"
      data-testid="chat-image-viewer"
      aria-label="Image preview"
      (close)="closed.emit()"
      (click)="onClick($event)"
      (keydown)="onKey($event)"
    >
      @if (current(); as image) {
        <div class="civ__bar">
          <span class="civ__name">{{ image.fileName }}</span>
          @if (images().length > 1) {
            <span class="civ__count">{{ index() + 1 }} / {{ images().length }}</span>
          }
          <button
            type="button"
            class="civ__btn"
            data-testid="chat-image-download"
            aria-label="Download"
            title="Download"
            (click)="downloaded.emit(image)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
            </svg>
          </button>
          <button
            type="button"
            class="civ__btn"
            data-testid="chat-image-close"
            aria-label="Close"
            title="Close"
            (click)="closed.emit()"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div class="civ__stage">
          @if (images().length > 1) {
            <button
              type="button"
              class="civ__btn"
              data-testid="chat-image-previous"
              aria-label="Previous image"
              (click)="step(-1)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
            </button>
          }
          @if (url(); as src) {
            <img
              class="civ__img"
              [src]="src"
              [alt]="image.fileName"
              (error)="cache.markFailed(image.id)"
            />
          } @else {
            <span class="civ__note" role="status">{{
              failed() ? 'This image could not be loaded.' : 'Loading…'
            }}</span>
          }
          @if (images().length > 1) {
            <button
              type="button"
              class="civ__btn"
              data-testid="chat-image-next"
              aria-label="Next image"
              (click)="step(1)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
            </button>
          }
        </div>
      }
    </dialog>
  `,
  styles: [
    `
      .civ {
        width: 100vw;
        max-width: 100vw;
        height: 100vh;
        max-height: 100vh;
        margin: 0;
        padding: 0;
        border: 0;
        background: rgb(0 0 0 / 0.92);
        color: var(--color-text-on-solid);
      }
      .civ[open] {
        display: flex;
        flex-direction: column;
        animation: civ-in 160ms ease-out;
      }
      .civ__bar {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px 16px;
        font-size: 13px;
      }
      .civ__name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .civ__count {
        font-variant-numeric: tabular-nums;
        opacity: 0.7;
      }
      .civ__stage {
        display: flex;
        flex: 1;
        min-height: 0;
        align-items: center;
        justify-content: center;
        gap: 16px;
        padding: 0 16px 16px;
      }
      .civ__img {
        min-width: 0;
        max-width: 100%;
        max-height: 100%;
        object-fit: contain;
      }
      .civ__note {
        padding: 24px;
        font-size: 14px;
      }
      .civ__btn {
        display: inline-flex;
        width: 40px;
        height: 40px;
        flex: 0 0 auto;
        align-items: center;
        justify-content: center;
        border: 0;
        border-radius: 999px;
        background: rgb(255 255 255 / 0.12);
        color: inherit;
        cursor: pointer;
      }
      .civ__btn:hover {
        background: rgb(255 255 255 / 0.22);
      }
      .civ__btn:focus-visible {
        outline: 2px solid var(--color-focus-ring);
        outline-offset: 2px;
      }
      .civ__btn svg {
        width: 20px;
        height: 20px;
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      @keyframes civ-in {
        from {
          opacity: 0;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .civ[open] {
          animation: none;
        }
      }
    `,
  ],
})
export class ChatImageViewerComponent {
  protected readonly cache = inject(ChatImageCache);

  conversationId = input.required<string>();
  images = input.required<readonly RealtimeConversationAttachment[]>();
  /** The picture showing; null when the viewer is closed. */
  activeId = input.required<string | null>();
  activeChange = output<string>();
  downloaded = output<RealtimeConversationAttachment>();
  closed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly index = computed(() =>
    this.images().findIndex((i) => i.id === this.activeId()),
  );
  protected readonly current = computed(() => this.images()[this.index()] ?? null);

  private readonly state = computed(() => {
    const image = this.current();
    return image ? this.cache.state(image.id) : null;
  });
  protected readonly url = computed(() => {
    const state = this.state();
    return state?.status === 'ready' ? state.url : null;
  });
  protected readonly failed = computed(() => this.state()?.status === 'failed');

  constructor() {
    effect(() => {
      const image = this.current();
      const conversationId = this.conversationId();
      if (image) untracked(() => this.cache.load(conversationId, image.id));
    });
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.current() && !dialog.open) {
        // showModal puts it in the top layer, above the inbox panes.
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
      } else if (!this.current() && dialog.open) {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      }
    });
  }

  protected step(by: number): void {
    const images = this.images();
    if (images.length < 2 || this.index() < 0) return;
    this.activeChange.emit(images[(this.index() + by + images.length) % images.length].id);
  }

  protected onKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowLeft') this.step(-1);
    else if (event.key === 'ArrowRight') this.step(1);
  }

  /** A click on the dark area around the picture closes the viewer. */
  protected onClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (target === event.currentTarget || target.classList.contains('civ__stage'))
      this.closed.emit();
  }
}
