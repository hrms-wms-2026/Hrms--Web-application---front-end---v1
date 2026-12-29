import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DraftChip, DraftsStore } from '../../../shared/state/drafts.store';
import { NavigationStateService } from '../nav/navigation-state.service';
import { DraftsBarComponent } from './drafts-bar.component';
import { InitialRouteReadyService } from '../../../core/startup/initial-route-ready.service';

describe('DraftsBarComponent', () => {
  let fixture: ComponentFixture<DraftsBarComponent>;
  const chips = signal<DraftChip[]>([]);
  const activeDraft = signal<DraftChip | null>(null);
  const store = {
    chips,
    activeDraft,
    load: vi.fn(async () => {}),
    removeChip: vi.fn(async () => true),
    openDraft: vi.fn(),
  };
  const el = () => fixture.nativeElement as HTMLElement;
  const offset = () => document.documentElement.style.getPropertyValue('--bottom-tray-offset');

  const TWO_CHIPS: DraftChip[] = [
    { kind: 'task', id: 't1', label: 'Fix login', badge: null, projectId: 'p1' },
    { kind: 'employee', id: 'e1', label: 'Jane', badge: 'Awaiting approval', projectId: null },
  ];

  beforeEach(() => {
    chips.set([]);
    activeDraft.set(null);
    store.load.mockClear();
    store.removeChip.mockClear();
    store.openDraft.mockClear();
    TestBed.configureTestingModule({
      imports: [DraftsBarComponent],
      providers: [
        { provide: DraftsStore, useValue: store },
        {
          provide: InitialRouteReadyService,
          useValue: { runNonCritical: (task: () => void) => task() },
        },
      ],
    });
    fixture = TestBed.createComponent(DraftsBarComponent);
    fixture.detectChanges();
  });

  it('renders nothing and zero offset when there are no drafts', () => {
    expect(el().querySelector('[data-testid="drafts-bar"]')).toBeNull();
    expect(offset()).toBe('0px');
  });

  it('loads drafts when it is created', () => {
    expect(store.load).toHaveBeenCalled();
  });

  it('renders one chip per draft with badge, and reserves bottom space', () => {
    chips.set(TWO_CHIPS);
    fixture.detectChanges();
    expect(el().querySelector('[data-testid="draft-chip-task-t1"]')!.textContent).toContain(
      'Fix login',
    );
    expect(el().querySelector('[data-testid="draft-chip-employee-e1"]')!.textContent).toContain(
      'Awaiting approval',
    );
    expect(offset()).toBe('40px');
  });

  it('opens the draft in-place via the store', () => {
    chips.set(TWO_CHIPS);
    fixture.detectChanges();
    (el().querySelector('[data-testid="draft-chip-task-t1"]') as HTMLElement).click();
    expect(store.openDraft).toHaveBeenCalledWith(TWO_CHIPS[0]);
    (el().querySelector('[data-testid="draft-chip-employee-e1"]') as HTMLElement).click();
    expect(store.openDraft).toHaveBeenCalledWith(TWO_CHIPS[1]);
  });

  it('highlights the chip when it is the active draft', () => {
    chips.set(TWO_CHIPS);
    activeDraft.set(TWO_CHIPS[0]);
    fixture.detectChanges();
    const chipEl = el()
      .querySelector('[data-testid="draft-chip-task-t1"]')
      ?.closest('.drafts-bar__chip');
    expect(chipEl?.classList.contains('drafts-bar__chip--active')).toBe(true);
  });

  it('asks before deleting, then removes via the store', async () => {
    chips.set(TWO_CHIPS);
    fixture.detectChanges();
    (el().querySelector('[data-testid="draft-chip-remove-task-t1"]') as HTMLElement).click();
    fixture.detectChanges();
    expect(store.removeChip).not.toHaveBeenCalled();
    expect(el().textContent).toContain('Delete draft?');

    await (
      fixture.componentInstance as unknown as { confirmDelete: () => Promise<void> }
    ).confirmDelete();

    expect(store.removeChip).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }));
  });

  it('keeps the confirmation open with an error when deleting fails', async () => {
    chips.set(TWO_CHIPS);
    fixture.detectChanges();
    store.removeChip.mockResolvedValueOnce(false);
    (el().querySelector('[data-testid="draft-chip-remove-task-t1"]') as HTMLElement).click();
    fixture.detectChanges();

    await (
      fixture.componentInstance as unknown as { confirmDelete: () => Promise<void> }
    ).confirmDelete();
    fixture.detectChanges();

    expect(el().querySelector('[role="alert"]')?.textContent).toContain(
      'Could not delete the draft.',
    );
  });

  it('reloads on window focus', () => {
    store.load.mockClear();
    window.dispatchEvent(new Event('focus'));
    expect(store.load).toHaveBeenCalled();
  });

  it('applies has-sub-nav host class and 80px offset when sub-navigation is present', () => {
    TestBed.resetTestingModule();
    const navStateMock = {
      activeChildren: signal([
        { id: 'c1', label: 'Child 1', path: '/child1' },
        { id: 'c2', label: 'Child 2', path: '/child2' },
      ]),
    };
    TestBed.configureTestingModule({
      imports: [DraftsBarComponent],
      providers: [
        { provide: DraftsStore, useValue: store },
        {
          provide: InitialRouteReadyService,
          useValue: { runNonCritical: (task: () => void) => task() },
        },
        { provide: NavigationStateService, useValue: navStateMock },
      ],
    });
    const subFixture = TestBed.createComponent(DraftsBarComponent);
    chips.set(TWO_CHIPS);
    subFixture.detectChanges();
    expect(subFixture.nativeElement.classList.contains('drafts-bar--has-sub-nav')).toBe(true);
    expect(offset()).toBe('80px');
  });
});
