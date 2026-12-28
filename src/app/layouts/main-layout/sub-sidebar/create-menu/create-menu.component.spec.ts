import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { NAV_ITEMS } from '../../nav/nav-items.config';
import { CreateMenuComponent } from './create-menu.component';

describe('CreateMenuComponent', () => {
  const org = NAV_ITEMS.find((item) => item.id === 'organization')!.children!;
  let fixture: ComponentFixture<CreateMenuComponent>;

  function render(permissions: string[]): HTMLElement {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: PermissionService,
          useValue: {
            hasAnyPermission: (codes: string[]) => codes.some((c) => permissions.includes(c)),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(CreateMenuComponent);
    fixture.componentRef.setInput('items', org);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }
  function openMenu(el: HTMLElement): void {
    el.querySelector<HTMLButtonElement>('[data-testid="sidebar-create"]')!.click();
    fixture.detectChanges();
  }

  it('shows no + when there is nothing to create', () => {
    expect(render(['org:read']).querySelector('button')).toBeNull();
  });

  it('lists the actions under their group titles', () => {
    const el = render(['org:manage', 'employees:write']);
    openMenu(el);
    const titles = [...el.querySelectorAll('.dropdown-menu__section')].map((t) => t.textContent);
    expect(titles).toEqual(['Organization', 'People']);
    expect(el.querySelectorAll('.dropdown-menu__divider')).toHaveLength(2);
    expect(el.querySelector('[data-testid="menu-item-department"]')?.textContent).toContain(
      'Group people into a team',
    );
  });

  it('opens the page that owns the form, keeping its filters when it is already showing', () => {
    const el = render(['org:manage', 'employees:write']);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    vi.spyOn(router, 'url', 'get').mockReturnValue('/people/employees?search=ann');
    openMenu(el);
    el.querySelector<HTMLButtonElement>('[data-testid="menu-item-employee"]')!.click();
    expect(navigate).toHaveBeenLastCalledWith(['/people/employees'], {
      queryParams: { addEmployee: 'true' },
      queryParamsHandling: 'merge',
    });
    fixture.detectChanges();
    openMenu(el);
    el.querySelector<HTMLButtonElement>('[data-testid="menu-item-department"]')!.click();
    expect(navigate).toHaveBeenLastCalledWith(['/organization/departments'], {
      queryParams: { create: 'true' },
      queryParamsHandling: undefined,
    });
  });
});
