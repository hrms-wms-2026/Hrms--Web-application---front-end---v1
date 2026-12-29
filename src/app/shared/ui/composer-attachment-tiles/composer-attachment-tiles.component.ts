import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/** One file in a composer, from the moment it is picked or pasted until the message is sent. */
export interface ComposerUpload {
  /** Local id: the server's fileId exists only once the upload is done. */
  key: string;
  file: File;
  /** Object URL of a picture, shown while it still uploads; null for other files. */
  previewUrl: string | null;
  status: 'uploading' | 'done' | 'failed';
  fileId: string | null;
  name: string;
  sizeBytes: number;
}

/** The files of a message being written: pictures as thumbnails, others by name, each with its upload state. */
@Component({
  selector: 'app-composer-attachment-tiles',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (uploads().length > 0) {
      <ul class="cat" aria-label="Attached files">
        @for (item of uploads(); track item.key) {
          <li
            class="cat__tile"
            data-testid="composer-tile"
            [class.cat__tile--file]="!item.previewUrl"
            [class.cat__tile--failed]="item.status === 'failed'"
            [attr.data-status]="item.status"
            [attr.aria-busy]="item.status === 'uploading'"
            [title]="item.name"
          >
            @if (item.previewUrl) {
              <img class="cat__img" [src]="item.previewUrl" [alt]="item.name" />
            } @else {
              <svg class="cat__icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
                <path d="M14 3v5h5" />
              </svg>
              <span class="cat__name">{{ item.name }}</span>
            }
            @if (item.status === 'uploading') {
              <span class="cat__veil"><span class="cat__ring" aria-hidden="true"></span></span>
            } @else if (item.status === 'failed') {
              <button
                type="button"
                class="cat__veil cat__retry"
                data-testid="composer-tile-retry"
                [attr.aria-label]="'Retry ' + item.name"
                (click)="retried.emit(item.key)"
              >
                Retry
              </button>
            }
            <button
              type="button"
              class="cat__remove"
              data-testid="composer-tile-remove"
              [attr.aria-label]="'Remove ' + item.name"
              (click)="removed.emit(item.key)"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>
          </li>
        }
      </ul>
    }
    <span class="cat__status" role="status">{{ statusText() }}</span>
  `,
  styles: [
    `
      :host {
        display: block;
      }
      .cat {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        margin: 0;
        padding: 6px 8px 4px;
        list-style: none;
      }
      .cat__tile {
        position: relative;
        display: flex;
        width: 76px;
        height: 76px;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        border: 1px solid var(--color-border);
        border-radius: 12px;
        background: var(--color-surface-secondary);
        color: var(--color-text-primary);
        animation: cat-in 200ms cubic-bezier(0.2, 0.8, 0.3, 1.1);
      }
      .cat__tile--file {
        width: 190px;
        justify-content: flex-start;
        gap: 8px;
        padding: 0 34px 0 12px;
      }
      .cat__tile--failed {
        border-color: var(--color-danger-text);
      }
      .cat__img {
        display: block;
        width: 100%;
        height: 100%;
        object-fit: cover;
      }
      .cat__icon {
        width: 20px;
        height: 20px;
        flex: 0 0 auto;
      }
      .cat__icon,
      .cat__remove svg {
        fill: none;
        stroke: currentColor;
        stroke-width: 2;
        stroke-linecap: round;
        stroke-linejoin: round;
      }
      .cat__name {
        min-width: 0;
        overflow: hidden;
        font-size: 12px;
        font-weight: 600;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .cat__veil {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 0;
        background: color-mix(in srgb, var(--color-surface) 60%, transparent);
      }
      .cat__ring {
        width: 26px;
        height: 26px;
        border: 3px solid color-mix(in srgb, var(--color-accent) 25%, transparent);
        border-top-color: var(--color-accent);
        border-radius: 999px;
        animation: cat-spin 800ms linear infinite;
      }
      .cat__retry {
        color: var(--color-danger-text);
        font: inherit;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
      }
      /* Beside the name, not over it: the name says which file to retry. */
      .cat__tile--file .cat__retry {
        position: static;
        flex: 0 0 auto;
        align-self: stretch;
        padding: 0;
        background: none;
      }
      .cat__remove {
        position: absolute;
        top: 4px;
        right: 4px;
        display: inline-flex;
        width: 22px;
        height: 22px;
        align-items: center;
        justify-content: center;
        border: 1px solid var(--color-border);
        border-radius: 999px;
        background: var(--color-surface);
        color: var(--color-text-primary);
        cursor: pointer;
      }
      .cat__remove svg {
        width: 12px;
        height: 12px;
      }
      .cat__retry:focus-visible,
      .cat__remove:focus-visible {
        outline: 2px solid var(--color-focus-ring);
        outline-offset: -2px;
      }
      .cat__status {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
      @keyframes cat-in {
        from {
          opacity: 0;
          transform: scale(0.85);
        }
      }
      @keyframes cat-spin {
        to {
          transform: rotate(360deg);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .cat__tile,
        .cat__ring {
          animation: none;
        }
      }
    `,
  ],
})
export class ComposerAttachmentTilesComponent {
  uploads = input.required<readonly ComposerUpload[]>();
  removed = output<string>();
  retried = output<string>();

  /** Read out by screen readers, which cannot see the ring. */
  protected statusText(): string {
    const uploading = this.uploads().filter((u) => u.status === 'uploading').length;
    if (uploading === 0) return '';
    return uploading === 1 ? 'Uploading 1 file' : `Uploading ${uploading} files`;
  }
}
