import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { PopoverComponent } from '../../../../shared/ui/popover/popover.component';

/** Who may raise and follow CROWNUS support tickets; the same permission guards /settings/support. */
export const SUPPORT_PERMISSION = 'support:manage';

interface HelpMenuItem {
  readonly id: 'create-ticket' | 'my-tickets';
  readonly title: string;
  readonly description: string;
  readonly queryParams?: Record<string, string>;
}

/**
 * The top bar's Help & Support menu (DEC-154): a "?" chip before the notification bell that opens a short menu
 * instead of leaving the page. First version: support tickets only, for users who may raise them. Settings >
 * Support stays as the other way in. Help Center and Contact support come later, once their content exists.
 */
@Component({
  selector: 'app-help-menu',
  standalone: true,
  imports: [PopoverComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <app-popover [open]="isOpen()" ariaLabel="Help and support" (closed)="close()">
        <button
          type="button"
          popover-trigger
          class="help-menu__btn"
          [class.help-menu__btn--open]="isOpen()"
          aria-label="Help and support"
          aria-haspopup="menu"
          [attr.aria-expanded]="isOpen()"
          title="Help & Support"
          (click)="toggle()"
          data-testid="help-menu-button"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <path d="M12 17h.01" />
          </svg>
        </button>

        <div popover-panel class="help-menu__panel" data-testid="help-menu-panel">
          <div class="help-menu__header">
            <span class="help-menu__title">Help &amp; Support</span>
            <span class="help-menu__subtitle">How can we help you today?</span>
          </div>
          <div class="help-menu__divider"></div>
          @for (item of items; track item.id) {
            <button
              type="button"
              role="menuitem"
              class="help-menu__item"
              (click)="open(item)"
              [attr.data-testid]="'help-menu-' + item.id"
            >
              <span class="help-menu__item-icon" aria-hidden="true">
                @if (item.id === 'create-ticket') {
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path
                      d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"
                    />
                    <path d="M9 12h6" />
                    <path d="M12 9v6" />
                  </svg>
                } @else {
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M8 6h13" />
                    <path d="M8 12h13" />
                    <path d="M8 18h13" />
                    <path d="M3 6h.01" />
                    <path d="M3 12h.01" />
                    <path d="M3 18h.01" />
                  </svg>
                }
              </span>
              <span class="help-menu__item-text">
                <span class="help-menu__item-title">{{ item.title }}</span>
                <span class="help-menu__item-description">{{ item.description }}</span>
              </span>
              <svg
                class="help-menu__chevron"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m9 18 6-6-6-6" />
              </svg>
            </button>
          }
        </div>
      </app-popover>
    }
  `,
  styles: [
    `
      .help-menu__btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        /* The same round chip as the notification bell (sizes and colours from top-navbar). */
        width: var(--topbar-control-h, 28px);
        height: var(--topbar-control-h, 28px);
        border-radius: 999px;
        border: 1px solid var(--topbar-chip-border, transparent);
        background: var(--topbar-chip-bg, var(--color-surface-secondary));
        box-shadow: var(--topbar-chip-shadow, none);
        color: var(--color-text-secondary);
        cursor: pointer;
        transition:
          background-color 150ms ease,
          color 150ms ease;
      }
      .help-menu__btn:hover {
        background: var(--topbar-chip-bg-hover, var(--color-border));
        color: var(--color-text-primary);
      }
      .help-menu__btn--open,
      .help-menu__btn--open:hover {
        color: var(--color-accent);
        border-color: var(--color-accent);
      }
      .help-menu__panel {
        display: flex;
        flex-direction: column;
        width: 320px;
        max-width: calc(100vw - 2rem);
        color: var(--color-text-primary);
      }
      .help-menu__header {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        padding: 0.25rem 0.25rem 0.75rem;
      }
      .help-menu__title {
        font-size: 0.9375rem;
        font-weight: 600;
      }
      .help-menu__subtitle {
        font-size: 0.8125rem;
        color: var(--color-text-secondary);
      }
      .help-menu__divider {
        height: 1px;
        margin-bottom: 0.5rem;
        background: var(--color-border);
      }
      .help-menu__item {
        display: flex;
        align-items: center;
        gap: 0.75rem;
        width: 100%;
        padding: 0.625rem 0.5rem;
        border: none;
        border-radius: 0.5rem;
        background: transparent;
        color: inherit;
        text-align: left;
        cursor: pointer;
      }
      .help-menu__item:hover,
      .help-menu__item:focus-visible {
        background: var(--color-surface-secondary);
      }
      .help-menu__item-icon {
        display: inline-flex;
        flex-shrink: 0;
        align-items: center;
        justify-content: center;
        width: 36px;
        height: 36px;
        border-radius: 0.5rem;
        background: var(--color-accent-subtle);
        color: var(--color-accent);
      }
      .help-menu__item-text {
        display: flex;
        flex: 1;
        flex-direction: column;
        gap: 0.125rem;
        min-width: 0;
      }
      .help-menu__item-title {
        font-size: 0.875rem;
        font-weight: 600;
      }
      .help-menu__item-description {
        font-size: 0.8125rem;
        color: var(--color-text-secondary);
      }
      .help-menu__chevron {
        flex-shrink: 0;
        color: var(--color-text-secondary);
      }
    `,
  ],
})
export class HelpMenuComponent {
  private readonly permissions = inject(PermissionService);
  private readonly router = inject(Router);

  protected readonly isOpen = signal(false);
  protected readonly visible = computed(() => this.permissions.hasPermission(SUPPORT_PERMISSION));

  protected readonly items: readonly HelpMenuItem[] = [
    {
      id: 'create-ticket',
      title: 'Create a support ticket',
      description: 'Report an issue or request help',
      queryParams: { new: '1' },
    },
    { id: 'my-tickets', title: 'My support tickets', description: 'View and track your requests' },
  ];

  protected toggle(): void {
    this.isOpen.update((open) => !open);
  }

  protected close(): void {
    this.isOpen.set(false);
  }

  protected open(item: HelpMenuItem): void {
    this.close();
    void this.router.navigate(['/settings/support'], { queryParams: item.queryParams });
  }
}
