import { TestBed } from '@angular/core/testing';
import { WidgetSkeleton } from '../../widgets/widget-registry';
import { WidgetLazySkeletonComponent } from './widget-lazy-skeleton.component';

function render(kind: WidgetSkeleton): HTMLElement {
  const fixture = TestBed.createComponent(WidgetLazySkeletonComponent);
  fixture.componentRef.setInput('kind', kind);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
}

describe('WidgetLazySkeletonComponent', () => {
  const semantic: WidgetSkeleton[] = [
    'today-at-a-glance',
    'weekly-progress',
    'quick-actions',
    'today-schedule',
    'action-center',
    'active-projects',
  ];

  it.each(semantic)(
    'draws the %s card shape with its own header instead of the generic one',
    (kind) => {
      const el = render(kind);
      const root = el.querySelector('[data-testid="widget-lazy-skeleton"]');
      expect(root?.getAttribute('data-skeleton')).toBe(kind);
      expect(root?.getAttribute('aria-hidden')).toBe('true');
      expect(el.querySelector('.wls__action')).toBeNull();
      expect(root?.children.length).toBeGreaterThan(0);
    },
  );

  it.each<WidgetSkeleton>(['summary', 'progress', 'list', 'timeline', 'people'])(
    'keeps the generic header for the %s shape',
    (kind) => {
      const el = render(kind);
      expect(el.querySelector('.wls__title')).not.toBeNull();
      expect(el.querySelector('.wls__action')).not.toBeNull();
    },
  );

  it('matches the Quick Actions card: a heading over one row of three action buttons', () => {
    const el = render('quick-actions');
    expect(el.querySelector('.wls__qa-title')).not.toBeNull();
    expect(el.querySelectorAll('.wls__qa-list > .wls__qa-btn')).toHaveLength(3);
  });

  it('matches the schedule card: a four-stat strip above numbered event cards', () => {
    const el = render('today-schedule');
    expect(el.querySelectorAll('.wls__stats > .wls__stat')).toHaveLength(4);
    expect(el.querySelectorAll('.wls__events > .wls__event .wls__event-card')).toHaveLength(3);
  });

  it('matches the weekly progress card: summary, progress bar, five day bars, no donut', () => {
    const el = render('weekly-progress');
    expect(el.querySelector('.wls__wp-summary')).not.toBeNull();
    expect(el.querySelectorAll('.wls__bars > .wls__bar')).toHaveLength(5);
    expect(el.querySelector('.wls__donut')).toBeNull();
  });

  it('matches today at a glance: greeting, then the status tiles above the activity bar', () => {
    const el = render('today-at-a-glance');
    const foot = el.querySelector('.wls__glance-foot');
    expect(Array.from(foot?.children ?? []).map((c) => c.getAttribute('data-part'))).toEqual([
      'glance-tiles',
      'activity',
    ]);
    expect(el.querySelectorAll('.wls__glance-tile')).toHaveLength(2);
  });

  it('matches active projects: one row per project with icon, name, progress bar and percent', () => {
    const el = render('active-projects');
    const row = el.querySelector('.wls__project');
    expect(row?.children).toHaveLength(3);
    expect(row?.querySelector('.wls__project-track')).not.toBeNull();
  });
});
