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
  signal,
  viewChild,
} from '@angular/core';
import { Observable, catchError, map, of } from 'rxjs';
import { PeopleApiService } from '../../../people/data-access/people-api.service';
import { buildFileUrl } from '../../../../shared/data-access/file-api.service';
import { AvatarComponent } from '../../../../shared/ui/avatar/avatar.component';

export interface MemberSearchOption {
  id: string;
  name: string;
  avatarFileId: string | null;
  detail: string;
}

/** Where suggestions come from; by default the caller's employee directory. */
export type MemberSearchSource = (text: string) => Observable<readonly MemberSearchOption[]>;

const SEARCH_DEBOUNCE_MS = 250;
/** Fetch a few more than we show, so people already in can be dropped and the list still fills. */
const FETCH_SIZE = 20;

/**
 * Search box with a short suggestion list (the first `limit` matches, people in `excludeIds` left out).
 * Each row has one action button (`actionLabel`); ids in `doneIds` show `doneLabel` instead, and ids in
 * `statusLabels` show their status (already in, invite pending) instead.
 * Used by the members popup both to invite people and to pick a new module owner.
 */
@Component({
  selector: 'app-member-search',
  standalone: true,
  imports: [AvatarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="mms" data-testid="member-search">
      <label class="mms__box">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          #box
          type="search"
          [placeholder]="placeholder()"
          [attr.aria-label]="placeholder()"
          data-testid="member-search-input"
          [value]="text()"
          (input)="onType($any($event.target).value)"
          (keydown.escape)="onEscape($event)"
        />
      </label>
      <ul class="mms__list" data-testid="member-search-list">
        @for (p of rows(); track p.id) {
          <li class="mms__row" [attr.data-testid]="'member-search-row-' + p.id">
            <app-avatar [userName]="p.name" [avatarUrl]="avatarUrl(p.avatarFileId)" size="sm" />
            <span class="mms__text">
              <span class="mms__name">{{ p.name }}</span>
              @if (p.detail) {
                <span class="mms__sub">{{ p.detail }}</span>
              }
            </span>
            @if (doneIds().includes(p.id)) {
              <span class="mms__done" data-testid="member-search-done">{{ doneLabel() }}</span>
            } @else if (statusLabels()[p.id]; as status) {
              <span class="mms__status" [attr.data-testid]="'member-search-status-' + p.id">{{
                status
              }}</span>
            } @else {
              <button
                type="button"
                class="mms__action"
                [disabled]="busy()"
                [attr.data-testid]="'member-search-action-' + p.id"
                (click)="picked.emit(p)"
              >
                {{ actionLabel() }}
              </button>
            }
          </li>
        } @empty {
          <li class="mms__empty">
            {{
              loading()
                ? 'Searching…'
                : text().trim()
                  ? 'No one matches that name'
                  : 'No people to suggest'
            }}
          </li>
        }
        @if (hint()) {
          <li class="mms__hint">{{ hint() }}</li>
        }
      </ul>
    </div>
  `,
  styles: `
    .mms {
      position: relative;
    }
    .mms__box {
      display: flex;
      align-items: center;
      gap: 8px;
      height: 38px;
      padding: 0 12px;
      border: 1.5px solid var(--color-accent);
      border-radius: 999px;
      background: var(--color-surface);
      color: var(--color-text-secondary);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-accent) 15%, transparent);
    }
    .mms__box svg {
      width: 16px;
      height: 16px;
      flex: 0 0 auto;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
    }
    .mms__box input {
      min-width: 0;
      flex: 1;
      border: 0;
      outline: 0;
      background: transparent;
      color: var(--color-text-primary);
      font: inherit;
      font-size: 13px;
    }
    .mms__list {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      left: 0;
      z-index: 5;
      display: flex;
      flex-direction: column;
      gap: 1px;
      padding: 4px;
      border: 1px solid var(--color-border);
      border-radius: 12px;
      background: var(--color-surface);
      box-shadow: 0 12px 32px rgb(0 0 0 / 0.14);
      list-style: none;
      margin: 0;
    }
    .mms__hint {
      margin-top: 2px;
      padding: 8px 8px 4px;
      border-top: 1px solid var(--color-border);
      color: var(--color-text-secondary);
      font-size: 11px;
    }
    .mms__row {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 8px;
      border-radius: 8px;
    }
    .mms__row:hover {
      background: var(--color-surface-secondary);
    }
    .mms__text {
      display: flex;
      min-width: 0;
      flex: 1;
      flex-direction: column;
    }
    .mms__name {
      overflow: hidden;
      color: var(--color-text-primary);
      font-size: 13px;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .mms__sub {
      overflow: hidden;
      color: var(--color-text-secondary);
      font-size: 11px;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .mms__action {
      flex: 0 0 auto;
      height: 28px;
      padding: 0 12px;
      border: 1px solid var(--color-accent);
      border-radius: 999px;
      background: var(--color-accent);
      color: var(--color-accent-contrast, #fff);
      font: inherit;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    .mms__action:disabled {
      opacity: 0.5;
      cursor: default;
    }
    .mms__action:focus-visible {
      outline: 2px solid var(--color-focus-ring);
      outline-offset: 2px;
    }
    .mms__done {
      flex: 0 0 auto;
      color: var(--color-success-text, var(--color-text-secondary));
      font-size: 12px;
      font-weight: 600;
    }
    .mms__status {
      flex: 0 0 auto;
      padding: 3px 10px;
      border-radius: 999px;
      background: var(--color-surface-secondary);
      color: var(--color-text-secondary);
      font-size: 11px;
      font-weight: 600;
    }
    .mms__empty {
      padding: 14px 0;
      color: var(--color-text-secondary);
      font-size: 12px;
      text-align: center;
    }
  `,
})
export class MemberSearchComponent {
  private readonly people = inject(PeopleApiService);

  placeholder = input('Search people…');
  actionLabel = input('Invite');
  doneLabel = input('Invited');
  /** People never suggested (already members). */
  excludeIds = input<readonly string[]>([]);
  /** People the action already ran for: shown with `doneLabel`. */
  doneIds = input<readonly string[]>([]);
  /** People listed with a status (e.g. "Pending", "Member") in place of the action button. */
  statusLabels = input<Readonly<Record<string, string>>>({});
  limit = input(6);
  /** Optional one-line note under the suggestions. */
  hint = input('');
  busy = input(false);
  /** Optional suggestion source; null = the employee directory. */
  search = input<MemberSearchSource | null>(null);

  picked = output<MemberSearchOption>();
  /** Escape in the empty box: the parent may collapse the search. */
  dismissed = output<void>();

  protected readonly text = signal('');
  protected readonly loading = signal(false);
  private readonly found = signal<readonly MemberSearchOption[]>([]);
  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  private timer: ReturnType<typeof setTimeout> | null = null;
  private request = 0;

  protected readonly rows = computed(() => {
    const excluded = new Set(this.excludeIds());
    return this.found()
      .filter((p) => !excluded.has(p.id))
      .slice(0, this.limit());
  });

  constructor() {
    afterNextRender(() => this.query(''));
    afterNextRender(() => this.box()?.nativeElement.focus());
    inject(DestroyRef).onDestroy(() => {
      if (this.timer) clearTimeout(this.timer);
    });
  }

  protected onType(text: string): void {
    this.text.set(text);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.query(text.trim()), SEARCH_DEBOUNCE_MS);
  }

  protected onEscape(event: Event): void {
    if (this.text()) {
      // First Escape clears the text; it must not also close the whole popup.
      event.stopPropagation();
      this.onType('');
      return;
    }
    event.stopPropagation();
    this.dismissed.emit();
  }

  protected avatarUrl(fileId: string | null): string | null {
    return fileId ? buildFileUrl(fileId) : null;
  }

  private readonly directory: MemberSearchSource = (text) =>
    this.people.listEmployees({ search: text, page: 1, pageSize: FETCH_SIZE }).pipe(
      map((page) =>
        page.items.map((e): MemberSearchOption => ({
          id: e.id,
          name: e.fullName,
          avatarFileId: e.avatarFileId ?? null,
          detail: [e.positionName, e.departmentName].filter(Boolean).join(' · ') || e.email,
        })),
      ),
    );

  private query(text: string): void {
    const mine = ++this.request;
    this.loading.set(true);
    const source = this.search() ?? this.directory;
    source(text)
      .pipe(catchError(() => of([] as readonly MemberSearchOption[])))
      .subscribe((people) => {
        if (mine !== this.request) return;
        this.found.set(people);
        this.loading.set(false);
      });
  }
}
