import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  DASHBOARD_WIDGET_REGISTRY,
  WidgetComponentLoader,
} from './widget-component-loader';

@Component({ standalone: true, template: '' })
class FakeCard {}

describe('WidgetComponentLoader', () => {
  it('deduplicates duplicate instances and lets frames reuse the preload promise', async () => {
    let resolve!: (component: typeof FakeCard) => void;
    const pending = new Promise<typeof FakeCard>((done) => (resolve = done));
    const load = vi.fn(() => pending);
    TestBed.configureTestingModule({
      providers: [
        WidgetComponentLoader,
        {
          provide: DASHBOARD_WIDGET_REGISTRY,
          useValue: { visible: { load, skeleton: 'summary', initialReadiness: 'frame' } },
        },
      ],
    });
    const loader = TestBed.inject(WidgetComponentLoader);

    const preload = loader.preload(['visible', 'visible']);
    const frameLoad = loader.load('visible');
    expect(load).toHaveBeenCalledTimes(1);
    resolve(FakeCard);

    await expect(frameLoad).resolves.toBe(FakeCard);
    await expect(preload).resolves.toBeUndefined();
  });

  it('uses all-settled semantics when one selected chunk rejects', async () => {
    TestBed.configureTestingModule({
      providers: [
        WidgetComponentLoader,
        {
          provide: DASHBOARD_WIDGET_REGISTRY,
          useValue: {
            good: { load: () => Promise.resolve(FakeCard), skeleton: 'summary' },
            bad: { load: () => Promise.reject(new Error('chunk failed')), skeleton: 'summary' },
          },
        },
      ],
    });

    await expect(
      TestBed.inject(WidgetComponentLoader).preload(['good', 'bad']),
    ).resolves.toBeUndefined();
  });
});
