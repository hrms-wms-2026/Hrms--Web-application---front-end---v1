import { DatePipe } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { NotificationItem } from '../../../../../core/services/notification-api.service';
import { NotificationCategory, categoryFor, countByCategory, groupNotifications } from '../notification-presentation';

const CATEGORIES: readonly { readonly key: NotificationCategory; readonly label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'work', label: 'Work' },
  { key: 'hr', label: 'HR' },
  { key: 'approvals', label: 'Approvals' },
  { key: 'system', label: 'System' }
];

@Component({
  selector: 'app-notification-dropdown',
  standalone: true,
  imports: [DatePipe],
  template: `
    <section class="notification-drawer" aria-labelledby="notification-drawer-title" data-testid="notification-dropdown">
      <header class="notification-drawer__header">
        <span class="notification-drawer__header-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M10 21h4"/></svg>
        </span>
        <span class="notification-drawer__heading"><strong id="notification-drawer-title">Notifications</strong><span>Your work, people and system updates</span></span>
        <span class="notification-drawer__header-actions">
          <button type="button" class="notification-drawer__icon-button" aria-label="Notification settings" data-testid="notification-settings" (click)="settingsRequested.emit()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/></svg>
          </button>
          <button type="button" class="notification-drawer__icon-button" aria-label="Close notifications" data-testid="notification-close" (click)="closeRequested.emit()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>
          </button>
        </span>
      </header>

      <div class="notification-drawer__filters" role="tablist" aria-label="Notification categories">
        @for (category of categories; track category.key) {
          <button type="button" role="tab" class="notification-drawer__filter" [class.notification-drawer__filter--active]="selectedCategory() === category.key" [attr.aria-selected]="selectedCategory() === category.key" (click)="selectedCategory.set(category.key)">
            {{ category.label }} <span>{{ counts()[category.key] }}</span>
          </button>
        }
      </div>

      <div class="notification-drawer__feed" [class.notification-drawer__feed--empty]="groups().length === 0">
        @if (groups().length === 0) {
          <div class="notification-drawer__empty" data-testid="notification-empty">
            <span class="notification-drawer__empty-icon" aria-hidden="true">✓</span><strong>{{ emptyTitle() }}</strong><span>New updates will appear here.</span>
          </div>
        } @else {
          @for (group of groups(); track group.key) {
            <section class="notification-drawer__group" [attr.aria-labelledby]="'notification-group-' + group.key">
              <h3 [id]="'notification-group-' + group.key" data-testid="notification-date-group">{{ group.label }}</h3>
              <div class="notification-drawer__group-items">
                @for (item of group.items; track item.id) {
                  <button type="button" class="notification-drawer__item" [class.notification-drawer__item--unread]="!item.isRead" [attr.data-category]="itemCategory(item)" data-testid="notification-item" (click)="itemClicked.emit(item)">
                    <span class="notification-drawer__item-icon" aria-hidden="true">
                      @switch (itemCategory(item)) {
                        @case ('approvals') { <span>!</span> }
                        @case ('hr') { <span>✓</span> }
                        @case ('work') { <span>◇</span> }
                        @default { <span>i</span> }
                      }
                    </span>
                    <span class="notification-drawer__copy"><strong>{{ item.title }}</strong><span>{{ item.body }}</span></span>
                    <time [attr.datetime]="item.createdAt.toISOString()">{{ item.createdAt | date: 'h:mm a' }}</time>
                    @if (!item.isRead) { <span class="notification-drawer__unread" data-testid="notification-unread"><span class="sr-only">Unread</span></span> }
                  </button>
                }
              </div>
            </section>
          }
        }
      </div>

      <footer class="notification-drawer__footer">
        <button type="button" data-testid="notification-mark-all" (click)="markAllRead.emit()"><span aria-hidden="true">✓✓</span> Mark all as read</button>
        <button type="button" data-testid="notification-view-all" (click)="viewAllRequested.emit()">View all notifications <span aria-hidden="true">→</span></button>
      </footer>
    </section>
  `,
  styles: [`
    :host { display: block; }
    .notification-drawer { display:flex; flex-direction:column; width:min(27.5rem,calc(100vw - 1.5rem)); max-height:min(45rem,calc(100vh - 5rem)); overflow:hidden; color:var(--color-text-primary); background:var(--color-surface); border:1px solid var(--color-border); border-radius:1.25rem; box-shadow:0 1.5rem 3.5rem color-mix(in srgb,var(--color-text-primary) 18%,transparent); }
    .notification-drawer__header { display:grid; grid-template-columns:2.5rem minmax(0,1fr) auto; align-items:center; gap:.75rem; padding:1rem 1rem .875rem; }
    .notification-drawer__header-icon,.notification-drawer__item-icon,.notification-drawer__empty-icon { display:inline-grid; place-items:center; flex:none; color:var(--color-accent); background:color-mix(in srgb,var(--color-accent) 13%,var(--color-surface)); }
    .notification-drawer__header-icon { width:2.5rem; height:2.5rem; border-radius:.75rem; }
    .notification-drawer__header-icon svg { width:1.125rem; height:1.125rem; }
    .notification-drawer__heading { display:flex; min-width:0; flex-direction:column; gap:.125rem; }
    .notification-drawer__heading strong { font-size:1.125rem; line-height:1.35; }
    .notification-drawer__heading>span { overflow:hidden; color:var(--color-text-secondary); font-size:.75rem; text-overflow:ellipsis; white-space:nowrap; }
    .notification-drawer__header-actions { display:flex; gap:.125rem; }
    .notification-drawer__icon-button { display:inline-grid; place-items:center; width:2.25rem; height:2.25rem; padding:0; border:0; border-radius:.625rem; color:var(--color-text-secondary); background:transparent; cursor:pointer; }
    .notification-drawer__icon-button:hover { color:var(--color-text-primary); background:var(--color-surface-secondary); }
    .notification-drawer__icon-button svg { width:1rem; height:1rem; }
    .notification-drawer__filters { display:grid; grid-template-columns:repeat(5,max-content); justify-content:space-between; gap:.375rem; padding:0 1rem .875rem; border-bottom:1px solid var(--color-border); }
    .notification-drawer__filter { min-height:2.25rem; padding:.375rem .625rem; border:1px solid var(--color-border); border-radius:999px; color:var(--color-text-secondary); background:var(--color-surface); font-size:.75rem; font-weight:600; white-space:nowrap; cursor:pointer; }
    .notification-drawer__filter span { margin-left:.25rem; font-variant-numeric:tabular-nums; }
    .notification-drawer__filter--active { color:var(--color-text-on-solid); background:var(--color-accent-solid); border-color:var(--color-accent-solid); }
    .notification-drawer__feed { flex:1; min-height:9rem; overflow-y:auto; padding:.875rem .75rem .5rem; }
    .notification-drawer__feed--empty { flex:none; min-height:0; overflow:visible; padding:.75rem; }
    .notification-drawer__group+.notification-drawer__group { margin-top:1rem; }
    .notification-drawer__group h3 { margin:0 .375rem .5rem; color:var(--color-text-secondary); font-size:.75rem; font-weight:700; }
    .notification-drawer__group-items { display:grid; gap:.625rem; }
    .notification-drawer__item { position:relative; display:grid; grid-template-columns:2.25rem minmax(0,1fr) auto; gap:.625rem; width:100%; padding:.75rem; overflow:hidden; border:1px solid color-mix(in srgb,var(--color-border) 76%,transparent); border-radius:.875rem; color:var(--color-text-primary); background:var(--color-surface); box-shadow:0 .5rem 1.375rem color-mix(in srgb,var(--color-text-primary) 16%,transparent),inset 0 1px color-mix(in srgb,var(--color-surface) 78%,transparent); text-align:left; cursor:pointer; transition:transform 140ms ease,border-color 140ms ease,box-shadow 140ms ease; }
    .notification-drawer__item:hover { transform:translateY(-1px); border-color:color-mix(in srgb,var(--color-accent) 30%,var(--color-border)); }
    .notification-drawer__item--unread { border-color:color-mix(in srgb,var(--color-accent) 28%,var(--color-border)); background:linear-gradient(90deg,color-mix(in srgb,var(--color-accent) 10%,var(--color-surface)),var(--color-surface) 74%); box-shadow:0 .625rem 1.625rem color-mix(in srgb,var(--color-text-primary) 21%,transparent),0 0 0 1px color-mix(in srgb,var(--color-accent) 12%,transparent),inset 0 1px color-mix(in srgb,var(--color-surface) 82%,transparent); }
    .notification-drawer__item-icon { width:2.25rem; height:2.25rem; border-radius:.6875rem; font-weight:700; }
    .notification-drawer__item[data-category='hr'] .notification-drawer__item-icon { color:var(--color-success); background:color-mix(in srgb,var(--color-success) 12%,var(--color-surface)); }
    .notification-drawer__item[data-category='approvals'] .notification-drawer__item-icon { color:var(--color-warning); background:color-mix(in srgb,var(--color-warning) 12%,var(--color-surface)); }
    .notification-drawer__item[data-category='system'] .notification-drawer__item-icon { color:var(--color-text-secondary); background:var(--color-surface-secondary); }
    .notification-drawer__copy { display:flex; min-width:0; flex-direction:column; gap:.1875rem; }
    .notification-drawer__copy strong { font-size:.8125rem; line-height:1.35; }
    .notification-drawer__copy>span { display:-webkit-box; overflow:hidden; color:var(--color-text-secondary); font-size:.75rem; line-height:1.4; -webkit-box-orient:vertical; -webkit-line-clamp:2; }
    .notification-drawer__item time { padding-top:.125rem; color:var(--color-text-secondary); font-size:.6875rem; white-space:nowrap; }
    .notification-drawer__unread { position:absolute; right:.75rem; bottom:.75rem; width:.4375rem; height:.4375rem; border-radius:50%; background:var(--color-accent); }
    .notification-drawer__empty { display:grid; grid-template-columns:2.5rem minmax(0,1fr); align-items:center; column-gap:.75rem; row-gap:.125rem; min-height:0; padding:.875rem; border:1px solid var(--color-border); border-radius:.875rem; color:var(--color-text-secondary); background:var(--color-surface-secondary); text-align:left; }
    .notification-drawer__empty-icon { grid-row:1/3; width:2.5rem; height:2.5rem; border-radius:50%; }
    .notification-drawer__empty strong { color:var(--color-text-primary); font-size:.875rem; }
    .notification-drawer__empty>span:last-child { font-size:.75rem; }
    .notification-drawer__footer { display:flex; align-items:center; justify-content:space-between; gap:.75rem; padding:.75rem 1rem; border-top:1px solid var(--color-border); background:var(--color-surface); }
    .notification-drawer__footer button { padding:.375rem 0; border:0; color:var(--color-accent); background:transparent; font-size:.75rem; font-weight:700; cursor:pointer; }
    .notification-drawer__footer button:last-child { text-align:right; }
    button:focus-visible { outline:2px solid var(--color-accent); outline-offset:2px; }
    .sr-only { position:absolute; width:1px; height:1px; padding:0; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
    @media (max-width:40rem) { .notification-drawer { width:calc(100vw - 1rem); max-height:calc(100vh - 4rem); border-radius:1rem; } .notification-drawer__header,.notification-drawer__filters,.notification-drawer__footer { padding-inline:.875rem; } .notification-drawer__feed { padding-inline:.625rem; } }
    @media (max-width:30rem) { .notification-drawer__filters { grid-template-columns:repeat(3,minmax(0,1fr)); } .notification-drawer__filter { width:100%; padding-inline:.5rem; } }
    @media (prefers-reduced-motion:reduce) { .notification-drawer__item { transition:none; } .notification-drawer__item:hover { transform:none; } }
  `]
})
export class NotificationDropdownComponent {
  items = input.required<readonly NotificationItem[]>();
  itemClicked = output<NotificationItem>();
  markAllRead = output<void>();
  closeRequested = output<void>();
  settingsRequested = output<void>();
  viewAllRequested = output<void>();

  protected readonly categories = CATEGORIES;
  protected readonly selectedCategory = signal<NotificationCategory>('all');
  protected readonly counts = computed(() => countByCategory(this.items()));
  protected readonly groups = computed(() => groupNotifications(this.items(), this.selectedCategory()));
  protected readonly emptyTitle = computed(() => {
    const selected = CATEGORIES.find(category => category.key === this.selectedCategory())!;
    return this.selectedCategory() === 'all' ? "You're all caught up" : `No ${selected.label} notifications`;
  });

  protected itemCategory(item: NotificationItem): Exclude<NotificationCategory, 'all'> { return categoryFor(item); }
}
