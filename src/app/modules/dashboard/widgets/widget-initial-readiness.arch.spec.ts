import { describe, expect, it } from 'vitest';
import { HIDDEN_WIDGET_KEYS, WIDGET_REGISTRY } from './widget-registry';

const READINESS_COVERED_COMPONENT_KEYS = new Set([
  'today-at-a-glance',
  'action-center',
  'todays-schedule',
  'team-plan-today',
  'team-work-vs-task',
  'team-module-forecast',
  'team-employee-forecast',
]);

describe('dashboard initial-readiness architecture', () => {
  it('requires_an_explicit_policy_for_every_registered_widget', () => {
    for (const [key, entry] of Object.entries(WIDGET_REGISTRY)) {
      expect(['frame', 'component', 'pinned', 'excluded'], key).toContain(entry.initialReadiness);
    }
  });

  it('keeps_hidden_widgets_excluded_and_component_owned_widgets_covered', () => {
    for (const key of HIDDEN_WIDGET_KEYS) {
      expect(WIDGET_REGISTRY[key]?.initialReadiness, key).toBe('excluded');
    }
    const componentKeys = Object.entries(WIDGET_REGISTRY)
      .filter(([, entry]) => entry.initialReadiness === 'component')
      .map(([key]) => key)
      .sort();
    expect(componentKeys).toEqual([...READINESS_COVERED_COMPONENT_KEYS].sort());
  });
});
