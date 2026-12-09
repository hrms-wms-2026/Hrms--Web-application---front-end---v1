import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { PermissionService } from '../../../../core/auth/state/permission.service';
import { HelpMenuComponent, SUPPORT_PERMISSION } from './help-menu.component';

async function setup(permissions: readonly string[]) {
  const navigate = vi.fn().mockResolvedValue(true);
  await TestBed.configureTestingModule({
    imports: [HelpMenuComponent],
    providers: [
      {
        provide: PermissionService,
        useValue: { hasPermission: (code: string) => permissions.includes(code) },
      },
      { provide: Router, useValue: { navigate } },
    ],
  }).compileComponents();

  const fixture = TestBed.createComponent(HelpMenuComponent);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  const button = () => el.querySelector<HTMLButtonElement>('[data-testid="help-menu-button"]');
  const panel = () => el.querySelector('[data-testid="help-menu-panel"]');
  const click = (testId: string) => {
    el.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)!.click();
    fixture.detectChanges();
  };
  return { fixture, el, button, panel, click, navigate };
}

describe('HelpMenuComponent', () => {
  it('shows nothing to a user who may not raise support tickets', async () => {
    const { el } = await setup([]);
    expect(el.querySelector('[data-testid="help-menu-button"]')).toBeNull();
  });

  it('shows the help button, closed, to a support user', async () => {
    const { button, panel } = await setup([SUPPORT_PERMISSION]);
    expect(button()).not.toBeNull();
    expect(button()!.getAttribute('aria-expanded')).toBe('false');
    expect(panel()).toBeNull();
  });

  it('opens the menu with the two ticket items, and closes on a second click', async () => {
    const { button, panel, click, el } = await setup([SUPPORT_PERMISSION]);

    click('help-menu-button');
    expect(panel()).not.toBeNull();
    expect(button()!.getAttribute('aria-expanded')).toBe('true');
    const titles = Array.from(el.querySelectorAll('.help-menu__item-title')).map((n) =>
      n.textContent?.trim(),
    );
    expect(titles).toEqual(['Create a support ticket', 'My support tickets']);

    click('help-menu-button');
    expect(panel()).toBeNull();
  });

  it('opens the ticket form on the support page from "Create a support ticket"', async () => {
    const { click, panel, navigate } = await setup([SUPPORT_PERMISSION]);
    click('help-menu-button');
    click('help-menu-create-ticket');

    expect(navigate).toHaveBeenCalledWith(['/settings/support'], { queryParams: { new: '1' } });
    expect(panel()).toBeNull();
  });

  it('opens the ticket list from "My support tickets"', async () => {
    const { click, navigate } = await setup([SUPPORT_PERMISSION]);
    click('help-menu-button');
    click('help-menu-my-tickets');

    expect(navigate).toHaveBeenCalledWith(['/settings/support'], { queryParams: undefined });
  });

  it('closes on Escape', async () => {
    const { click, panel, fixture } = await setup([SUPPORT_PERMISSION]);
    click('help-menu-button');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(panel()).toBeNull();
  });
});
