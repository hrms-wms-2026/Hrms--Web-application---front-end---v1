import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionCenterCardComponent } from '../feature/action-center-card/action-center-card.component';
import { ActiveProjectsCardComponent } from '../feature/active-projects-card/active-projects-card.component';
import { DashboardNotificationsCardComponent } from '../feature/dashboard-notifications-card/dashboard-notifications-card.component';
import { MyTasksCardComponent } from '../feature/my-tasks-card/my-tasks-card.component';
import { QuickActionsCardComponent } from '../feature/quick-actions-card/quick-actions-card.component';
import { TeamAttendanceCardComponent } from '../feature/team-attendance-card/team-attendance-card.component';
import { TeamEmployeeForecastCardComponent } from '../feature/team-employee-forecast-card/team-employee-forecast-card.component';
import { TeamModuleForecastCardComponent } from '../feature/team-module-forecast-card/team-module-forecast-card.component';
import { TeamPlanTodayCardComponent } from '../feature/team-plan-today-card/team-plan-today-card.component';
import { TeamProgressCardComponent } from '../feature/team-progress-card/team-progress-card.component';
import { TeamScheduleCardComponent } from '../feature/team-schedule-card/team-schedule-card.component';
import { TeamStatusCardComponent } from '../feature/team-status-card/team-status-card.component';
import { TeamWorkTaskCardComponent } from '../feature/team-work-task-card/team-work-task-card.component';
import { TodayAtAGlanceCardComponent } from '../feature/today-at-a-glance-card/today-at-a-glance-card.component';
import { TodaysScheduleCardComponent } from '../feature/todays-schedule-card/todays-schedule-card.component';
import { WeeklyProgressCardComponent } from '../feature/weekly-progress-card/weekly-progress-card.component';
import { WellbeingCarouselCardComponent } from '../feature/wellbeing-carousel-card/wellbeing-carousel-card.component';
import { WorkPatternCardComponent } from '../feature/work-pattern-card/work-pattern-card.component';
import {
  DASHBOARD_REVEAL_FRAME_SCHEDULER,
  DashboardInitialRevealCoordinator,
} from '../state/dashboard-initial-reveal-coordinator';
import {
  WidgetInitialReadyStore,
  injectDashboardWidgetInitialReady,
} from './widget-initial-ready';
import { HIDDEN_WIDGET_KEYS, WIDGET_REGISTRY } from './widget-registry';

describe('WidgetInitialReadyStore', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  function setup(): {
    coordinator: DashboardInitialRevealCoordinator;
    store: WidgetInitialReadyStore;
  } {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        DashboardInitialRevealCoordinator,
        WidgetInitialReadyStore,
        {
          provide: DASHBOARD_REVEAL_FRAME_SCHEDULER,
          useValue: (callback: () => void) => {
            callback();
            return () => undefined;
          },
        },
      ],
    });
    return {
      coordinator: TestBed.inject(DashboardInitialRevealCoordinator),
      store: TestBed.inject(WidgetInitialReadyStore),
    };
  }

  it('does_nothing_until_bound_then_settles_the_real_generation_once', () => {
    const { coordinator, store } = setup();
    const generation = coordinator.prepare(['card-a']);
    coordinator.begin(generation);

    store.settle();
    expect(coordinator.phase()).toBe('waiting');

    store.bind('card-a', generation);
    store.settle();
    store.settle();
    expect(coordinator.phase()).toBe('complete');
    expect(coordinator.unresolvedIds().size).toBe(0);
  });

  it('rebinds_without_allowing_an_old_generation_to_release_the_new_one', () => {
    const { coordinator, store } = setup();
    const oldGeneration = coordinator.prepare(['same-card']);
    store.bind('same-card', oldGeneration);

    const replacementGeneration = coordinator.prepare(['same-card']);
    coordinator.begin(replacementGeneration);
    store.settle();
    expect(coordinator.phase()).toBe('waiting');

    store.bind('same-card', replacementGeneration);
    store.settle();
    expect(coordinator.phase()).toBe('complete');
  });

  it('can_relay_a_retained_component_settlement_into_a_new_generation', () => {
    const { coordinator, store } = setup();
    const firstGeneration = coordinator.prepare(['same-card']);
    store.bind('same-card', firstGeneration, true);
    store.settle();

    const replacementGeneration = coordinator.prepare(['same-card', 'other-card']);
    store.bind('same-card', replacementGeneration, true);
    coordinator.begin(replacementGeneration);

    expect([...coordinator.unresolvedIds()]).toEqual(['other-card']);
  });

  it('optional_injector_returns_null_outside_a_dashboard_frame', () => {
    TestBed.configureTestingModule({});

    const ref = TestBed.runInInjectionContext(() => injectDashboardWidgetInitialReady());

    expect(ref).toBeNull();
  });
});

describe('WIDGET_REGISTRY initial readiness policy', () => {
  it('classifies_every_current_widget_by_its_real_initial_readiness_owner', () => {
    const keysFor = (policy: 'frame' | 'component' | 'pinned' | 'excluded') =>
      Object.entries(WIDGET_REGISTRY)
        .filter(([, entry]) => entry.initialReadiness === policy)
        .map(([key]) => key)
        .sort();

    expect(keysFor('frame')).toEqual(
      [
        'active-projects',
        'team-attendance',
        'team-progress',
        'team-schedule',
        'team-status',
        'today-total-time',
      ].sort(),
    );
    expect(keysFor('component')).toEqual(
      [
        'action-center',
        'team-employee-forecast',
        'team-module-forecast',
        'team-plan-today',
        'team-work-vs-task',
        'today-at-a-glance',
        'todays-schedule',
      ].sort(),
    );
    expect(keysFor('pinned')).toEqual(['quick-actions', 'team-quick-actions']);
    expect(keysFor('excluded')).toEqual([...HIDDEN_WIDGET_KEYS].sort());
    expect(Object.values(WIDGET_REGISTRY).every((entry) => entry.initialReadiness)).toBe(true);
  });
});

describe('WIDGET_REGISTRY', () => {
  it('maps_each_key_to_a_loader_for_its_component', async () => {
    const expected: Record<string, unknown> = {
      'today-at-a-glance': TodayAtAGlanceCardComponent,
      'todays-schedule': TodaysScheduleCardComponent,
      'today-total-time': WeeklyProgressCardComponent,
      'active-projects': ActiveProjectsCardComponent,
      'my-tasks': MyTasksCardComponent,
      notifications: DashboardNotificationsCardComponent,
      'quick-actions': QuickActionsCardComponent,
      wellbeing: WellbeingCarouselCardComponent,
      'work-pattern': WorkPatternCardComponent,
      'action-center': ActionCenterCardComponent,
      'team-status': TeamStatusCardComponent,
      'team-progress': TeamProgressCardComponent,
      'team-attendance': TeamAttendanceCardComponent,
      'team-schedule': TeamScheduleCardComponent,
      'team-plan-today': TeamPlanTodayCardComponent,
      'team-work-vs-task': TeamWorkTaskCardComponent,
      'team-module-forecast': TeamModuleForecastCardComponent,
      'team-employee-forecast': TeamEmployeeForecastCardComponent,
      'team-quick-actions': QuickActionsCardComponent,
    };
    expect(Object.keys(WIDGET_REGISTRY).sort()).toEqual(Object.keys(expected).sort());
    for (const [key, component] of Object.entries(expected)) {
      expect(await WIDGET_REGISTRY[key].load(), key).toBe(component);
    }
  });

  it('team_quick_actions_passes_onTeamDashboard', () => {
    expect(WIDGET_REGISTRY['team-quick-actions'].inputs).toEqual({ onTeamDashboard: true });
    expect(WIDGET_REGISTRY['quick-actions'].inputs).toBeUndefined();
  });

  it('only_work_pattern_is_overflow_visible', () => {
    const flagged = Object.keys(WIDGET_REGISTRY).filter(
      (key) => WIDGET_REGISTRY[key].overflowVisible,
    );
    expect(flagged).toEqual(['work-pattern']);
  });

  it('declares_a_body_only_loading_presentation_for_every_widget', () => {
    const allowed = [
      'summary',
      'progress',
      'list',
      'timeline',
      'people',
      'today-at-a-glance',
      'weekly-progress',
      'quick-actions',
      'today-schedule',
      'action-center',
      'active-projects',
    ];
    for (const [key, entry] of Object.entries(WIDGET_REGISTRY)) {
      expect(allowed, key).toContain(entry.skeleton);
      expect(entry).not.toHaveProperty('layout');
      expect(entry).not.toHaveProperty('permissions');
    }
  });
});
