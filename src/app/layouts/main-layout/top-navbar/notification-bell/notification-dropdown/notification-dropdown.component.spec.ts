import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { NotificationItem } from '../../../../../core/services/notification-api.service';
import { NotificationDropdownComponent } from './notification-dropdown.component';

function notification(
  id: string,
  templateCode: string,
  relatedEntityType: string | null,
  createdAt: Date,
  isRead = false,
): NotificationItem {
  return {
    id,
    templateCode,
    title: `Title ${id}`,
    body: `Body ${id}`,
    relatedEntityType,
    relatedEntityId: id,
    isRead,
    readAt: isRead ? new Date(createdAt) : null,
    createdAt,
  };
}

describe('NotificationDropdownComponent', () => {
  const now = new Date(2026, 11, 3, 12, 0);
  const items = [
    notification(
      'approval',
      'work_approval_requested',
      'work_approval_request',
      new Date(2026, 11, 3, 11, 53),
    ),
    notification('hr', 'leave_request_approved', 'leave_request', new Date(2026, 11, 3, 10, 24)),
    notification('work', 'work_task_assigned', 'task', new Date(2026, 11, 2, 17, 40), true),
    notification(
      'system',
      'support_ticket_replied',
      'support_ticket',
      new Date(2026, 11, 1, 11, 5),
      true,
    ),
  ];

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    TestBed.configureTestingModule({ imports: [NotificationDropdownComponent] });
  });

  afterEach(() => vi.useRealTimers());

  function setup(source: readonly NotificationItem[] = items) {
    const fixture = TestBed.createComponent(NotificationDropdownComponent);
    fixture.componentRef.setInput('items', source);
    fixture.detectChanges();
    return fixture;
  }

  it('renders a labelled notification drawer with settings and close actions', () => {
    const fixture = setup();
    const drawer = fixture.nativeElement.querySelector('[data-testid="notification-dropdown"]');

    expect(drawer?.getAttribute('role')).toBeNull();
    expect(drawer?.getAttribute('aria-labelledby')).toBe('notification-drawer-title');
    expect(drawer?.querySelector('#notification-drawer-title')?.textContent.trim()).toBe(
      'Notifications',
    );
    expect(drawer?.textContent).toContain(
      'Stay updated with your work, projects and HR activities.',
    );
    expect(drawer?.querySelector('[data-testid="notification-settings"]')).toBeTruthy();
    expect(drawer?.querySelector('[data-testid="notification-close"]')).toBeTruthy();
  });

  it('shows loaded-item counts and filters the rows by category', () => {
    const fixture = setup();
    const tabs = [...fixture.nativeElement.querySelectorAll('[role="tab"]')] as HTMLButtonElement[];

    expect(tabs.map((tab) => tab.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'All 4',
      'Project 1',
      'HR 1',
      'Approvals 1',
      'System 1',
    ]);

    tabs.find((tab) => tab.textContent?.includes('HR'))!.click();
    fixture.detectChanges();

    const rows = [...fixture.nativeElement.querySelectorAll('[data-testid="notification-item"]')];
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('Title hr');
  });

  it('groups visible notifications into Today, Yesterday, and Earlier', () => {
    const fixture = setup();
    const headings = [
      ...fixture.nativeElement.querySelectorAll('[data-testid="notification-date-group"]'),
    ].map((node: Element) => node.textContent?.trim());

    expect(headings).toEqual(['Today', 'Yesterday', 'Earlier']);
  });

  it('keeps unread state visible and exposes no inline decision controls', () => {
    const fixture = setup();
    const unread = fixture.nativeElement.querySelectorAll('[data-testid="notification-unread"]');

    expect(unread).toHaveLength(2);
    expect(fixture.nativeElement.textContent).not.toMatch(/Approve|Reject|Accept|Decline/);
  });

  it('uses defined Crownus accent tokens for interactive and unread states', () => {
    const definition = (
      NotificationDropdownComponent as unknown as {
        ɵcmp: { styles: readonly string[] };
      }
    ).ɵcmp;
    const styles = definition.styles.join('\n');

    expect(styles).toContain('var(--color-accent-solid)');
    expect(styles).toContain('var(--color-accent)');
    expect(styles).not.toContain('--color-primary');
  });

  it('shows a category-specific empty state without hiding footer navigation', () => {
    const fixture = setup([items[2]]);
    const hrTab = [
      ...(fixture.nativeElement.querySelectorAll('[role="tab"]') as NodeListOf<HTMLButtonElement>),
    ].find((tab) => tab.textContent?.includes('HR'))!;

    hrTab.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.notification-drawer__feed')?.classList).toContain(
      'notification-drawer__feed--empty',
    );
    expect(
      fixture.nativeElement.querySelector('[data-testid="notification-empty"]')?.textContent,
    ).toContain('No HR notifications');
    expect(
      fixture.nativeElement.querySelector('[data-testid="notification-view-all"]'),
    ).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('[data-testid="notification-mark-all"]'),
    ).toBeTruthy();
  });

  it('keeps every filter visible and uses a compact empty-state layout', () => {
    const definition = (
      NotificationDropdownComponent as unknown as {
        ɵcmp: { styles: readonly string[] };
      }
    ).ɵcmp;
    const styles = definition.styles.join('\n');

    expect(styles).toContain('grid-template-columns: repeat(5, max-content)');
    expect(styles).toContain('grid-template-columns: repeat(3, minmax(0, 1fr))');
    expect(styles).toContain('.notification-drawer__feed--empty');
    expect(styles).not.toContain('overflow-x: auto');
  });

  it('matches the approved wide grouped-row reference treatment', () => {
    const fixture = setup();
    const viewAll = fixture.nativeElement.querySelector('[data-testid="notification-view-all"]');
    const definition = (
      NotificationDropdownComponent as unknown as {
        ɵcmp: { styles: readonly string[] };
      }
    ).ɵcmp;
    const styles = definition.styles.join('\n');

    expect(viewAll?.classList).toContain('notification-drawer__view-all');
    expect(styles).toContain('width: min(35.5rem');
    expect(styles).toContain('box-shadow: var(--shadow-popover)');
    expect(styles).toContain('border-radius: 0 0 0.875rem 0.875rem');
  });

  it('emits header, footer, and row actions', () => {
    const fixture = setup();
    const component = fixture.componentInstance;
    const settings = vi.fn();
    const close = vi.fn();
    const viewAll = vi.fn();
    const markAll = vi.fn();
    const clicked = vi.fn();
    component.settingsRequested.subscribe(settings);
    component.closeRequested.subscribe(close);
    component.viewAllRequested.subscribe(viewAll);
    component.markAllRead.subscribe(markAll);
    component.itemClicked.subscribe(clicked);

    fixture.nativeElement.querySelector('[data-testid="notification-settings"]').click();
    fixture.nativeElement.querySelector('[data-testid="notification-close"]').click();
    fixture.nativeElement.querySelector('[data-testid="notification-view-all"]').click();
    fixture.nativeElement.querySelector('[data-testid="notification-mark-all"]').click();
    fixture.nativeElement.querySelector('[data-testid="notification-item"]').click();

    expect(settings).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(viewAll).toHaveBeenCalledOnce();
    expect(markAll).toHaveBeenCalledOnce();
    expect(clicked).toHaveBeenCalledWith(items[0]);
  });
});
