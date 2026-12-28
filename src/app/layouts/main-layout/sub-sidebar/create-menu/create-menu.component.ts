import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import {
  DropdownMenuComponent,
  MenuItem,
} from '../../../../shared/ui/dropdown-menu/dropdown-menu.component';
import { createActionsFor } from '../../nav/create-actions.config';
import { NavItem } from '../../nav/nav-item.model';

/** The sub-sidebar's + button: everything the viewer can create in this section. Hidden when that is nothing. */
@Component({
  selector: 'app-create-menu',
  standalone: true,
  imports: [DropdownMenuComponent],
  template: `
    @if (menuItems().length > 0) {
      <app-dropdown-menu
        [items]="menuItems()"
        [floating]="true"
        ariaLabel="Create"
        (selected)="open($event)"
      >
        <button
          menu-trigger
          type="button"
          class="create-menu__button"
          data-testid="sidebar-create"
          title="Create"
          aria-label="Create"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          <svg class="create-menu__chevron" viewBox="0 0 24 24" aria-hidden="true">
            <path d="m6 9 6 6 6-6" />
          </svg>
        </button>
      </app-dropdown-menu>
    }
  `,
  styleUrl: './create-menu.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CreateMenuComponent {
  private readonly permissions = inject(PermissionService);
  private readonly router = inject(Router);

  /** The section's entries the viewer can open. */
  items = input.required<readonly NavItem[]>();

  private readonly actions = computed(() =>
    createActionsFor(this.items(), (codes) => this.permissions.hasAnyPermission(codes)),
  );
  protected readonly menuItems = computed<MenuItem[]>(() =>
    this.actions().map(({ id, label, description, iconPath, section }, i) => ({
      id,
      label,
      description,
      iconPath,
      section: section ?? undefined,
      dividerBefore: section === null && i > 0,
    })),
  );

  protected open(id: string): void {
    const action = this.actions().find((candidate) => candidate.id === id);
    if (!action) return;
    // Already on the page: keep its filters and only ask for the form.
    const samePage = this.router.url.split(/[?#]/)[0] === action.path;
    void this.router.navigate([action.path], {
      queryParams: action.queryParams,
      queryParamsHandling: samePage ? 'merge' : undefined,
    });
  }
}
