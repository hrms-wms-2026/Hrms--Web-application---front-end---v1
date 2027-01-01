import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { AvatarComponent } from '../../../../shared/ui/avatar/avatar.component';
import { IconComponent, IconName } from '../../../../shared/ui/icon/icon.component';
import { ImportChip, runLabel } from '../../models/bulk-import.model';

/** Small coloured status label with a dot. */
@Component({
  selector: 'app-import-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="chip" [attr.data-tone]="chip().tone"
    ><span class="chip__dot" aria-hidden="true"></span>{{ chip().label }}</span
  >`,
  styles: `
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 0.2rem 0.5rem;
      border-radius: 6px;
      background: var(--color-surface-secondary);
      color: var(--color-text-secondary);
      font-size: 0.75rem;
      font-weight: 500;
      line-height: 1.2;
      white-space: nowrap;
    }
    .chip__dot {
      width: 6px;
      height: 6px;
      flex-shrink: 0;
      border-radius: 50%;
      background: currentColor;
    }
    .chip[data-tone='accent'] {
      background: var(--color-accent-subtle);
      color: var(--color-accent);
    }
    .chip[data-tone='success'] {
      background: var(--color-success-chip);
      color: var(--color-success-text);
    }
    .chip[data-tone='warning'] {
      background: var(--color-warning-chip);
      color: var(--color-warning-text);
    }
    .chip[data-tone='danger'] {
      background: var(--color-danger-chip);
      color: var(--color-danger-text);
    }
  `,
})
export class ImportChipComponent {
  readonly chip = input.required<ImportChip>();
}

/** A one-line explanation or warning, with room for a button at its end. */
@Component({
  selector: 'app-import-notice',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="notice"
      [attr.data-tone]="tone()"
      [attr.role]="tone() === 'danger' ? 'alert' : null"
    >
      <app-icon [name]="tone() === 'info' ? 'info' : 'alert-triangle'" [size]="16" />
      <div class="notice__text"><ng-content /></div>
      <ng-content select="[noticeAction]" />
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .notice {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      padding: 0.6rem 0.85rem;
      border: 1px solid color-mix(in srgb, var(--color-accent) 25%, transparent);
      border-radius: 8px;
      background: color-mix(in srgb, var(--color-accent) 8%, transparent);
      color: var(--color-accent);
      font-size: 0.8125rem;
      line-height: 1.4;
    }
    .notice app-icon {
      flex-shrink: 0;
    }
    .notice__text {
      min-width: 0;
      flex: 1;
    }
    .notice[data-tone='warning'] {
      border-color: color-mix(in srgb, var(--color-warning) 35%, transparent);
      background: color-mix(in srgb, var(--color-warning) 10%, transparent);
      color: var(--color-warning-text);
    }
    .notice[data-tone='danger'] {
      border-color: color-mix(in srgb, var(--color-danger) 30%, transparent);
      background: var(--color-danger-subtle);
      color: var(--color-danger-text);
    }
  `,
})
export class ImportNoticeComponent {
  readonly tone = input<'info' | 'warning' | 'danger'>('info');
}

/** Name with a picture or icon on its left and a muted line below. */
@Component({
  selector: 'app-import-identity',
  standalone: true,
  imports: [AvatarComponent, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (icon(); as name) {
      <span class="tile" [class.tile--accent]="accent()"><app-icon [name]="name" /></span>
    } @else {
      <app-avatar size="sm" [userName]="name()" />
    }
    <span class="text">
      <strong [title]="name()">{{ name() }}</strong>
      <span>{{ detail() }}</span>
    </span>
  `,
  styles: `
    :host {
      display: flex;
      min-width: 0;
      align-items: center;
      gap: 0.65rem;
    }
    .tile {
      display: inline-flex;
      width: 2.125rem;
      height: 2.125rem;
      flex-shrink: 0;
      align-items: center;
      justify-content: center;
      border-radius: 8px;
      background: var(--color-success-chip);
      color: var(--color-success-text);
    }
    .tile--accent {
      background: var(--color-accent-subtle);
      color: var(--color-accent);
    }
    .text {
      display: flex;
      min-width: 0;
      flex-direction: column;
      line-height: 1.35;
    }
    .text strong,
    .text span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .text strong {
      color: var(--color-text-primary);
      font-size: 0.8125rem;
      font-weight: 600;
    }
    .text span {
      color: var(--color-text-secondary);
      font-size: 0.75rem;
    }
  `,
})
export class ImportIdentityComponent {
  readonly name = input.required<string>();
  readonly detail = input('');
  /** Shows this icon instead of the person's picture. */
  readonly icon = input<IconName | null>(null);
  readonly accent = input(false);
}

/** The header's search button, which opens into a box. Emits after typing pauses. */
@Component({
  selector: 'app-import-search',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="ui-field ui-field--sm box">
        <span class="ui-field__addon" aria-hidden="true"
          ><app-icon name="search" [size]="15"
        /></span>
        <input
          #box
          type="text"
          class="ui-field__control"
          [placeholder]="label()"
          [attr.aria-label]="label()"
          [value]="value()"
          (input)="type($any($event.target).value)"
          (keydown.escape)="close()"
        />
        <span class="ui-field__trailing"
          ><button
            type="button"
            class="ui-field__icon-btn"
            aria-label="Close search"
            (click)="close()"
          >
            &times;
          </button></span
        >
      </div>
    } @else {
      <button
        type="button"
        class="ui-square-btn"
        [attr.aria-label]="label()"
        [title]="label()"
        (click)="show()"
      >
        <app-icon name="search" [size]="15" />
      </button>
    }
  `,
  styles: `
    .box {
      width: 15rem;
      max-width: 60vw;
    }
  `,
})
export class ImportSearchComponent {
  readonly label = input('Search employees');
  readonly searched = output<string>();

  protected readonly open = signal(false);
  protected readonly value = signal('');
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected show(): void {
    this.open.set(true);
    setTimeout(() => this.box()?.nativeElement.focus());
  }

  protected type(text: string): void {
    this.value.set(text);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.searched.emit(text.trim()), 300);
  }

  protected close(): void {
    clearTimeout(this.timer);
    this.open.set(false);
    if (!this.value()) return;
    this.value.set('');
    this.searched.emit('');
  }
}

/** The file an import was made from. */
@Component({
  selector: 'app-import-file',
  standalone: true,
  imports: [ImportIdentityComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<app-import-identity
    icon="file-sheet"
    [name]="run().fileName"
    [detail]="label() + ' · ' + (run().createdAt | date: 'd MMM y')"
  />`,
})
export class ImportFileComponent {
  readonly run = input.required<{
    readonly runNumber: number | null;
    readonly fileName: string;
    readonly createdAt: string;
  }>();
  protected readonly label = computed(() => runLabel(this.run()));
}
