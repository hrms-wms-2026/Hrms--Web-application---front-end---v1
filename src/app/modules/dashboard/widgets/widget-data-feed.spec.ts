import { Component, OnInit } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { injectWidgetDataFeed } from './widget-data-feed';
import { fakeWidgetData } from './widget-data.testing';

const handlers = { apply: vi.fn(), fetch: vi.fn(), refreshing: vi.fn() };

@Component({ selector: 'app-feed-card', template: '' })
class FeedCardComponent implements OnInit {
  readonly feed = injectWidgetDataFeed<string>(handlers);
  ngOnInit(): void {
    this.feed.start();
  }
}

function mount(frame?: ReturnType<typeof fakeWidgetData>) {
  TestBed.configureTestingModule({ providers: frame ? [frame.provider] : [] });
  const fixture = TestBed.createComponent(FeedCardComponent);
  fixture.detectChanges();
  return fixture;
}

describe('injectWidgetDataFeed', () => {
  beforeEach(() => vi.clearAllMocks());

  it('fetches for itself outside a dashboard', () => {
    mount();
    expect(handlers.fetch).toHaveBeenCalledTimes(1);
  });

  it('waits for the dashboard instead of fetching the same data a second time', () => {
    const frame = fakeWidgetData('loading');
    const fixture = mount(frame);
    expect(handlers.fetch).not.toHaveBeenCalled();
    expect(handlers.refreshing).toHaveBeenCalledTimes(1);

    frame.resolve('fresh');
    fixture.detectChanges();
    expect(handlers.apply.mock.calls).toEqual([['fresh']]);
    expect(handlers.fetch).not.toHaveBeenCalled();
  });

  it('later refreshes go through the dashboard after a waited first load', () => {
    const frame = fakeWidgetData('loading');
    const fixture = mount(frame);
    frame.resolve('fresh');
    fixture.detectChanges();
    fixture.componentInstance.feed.reload();
    expect(frame.refresh).toHaveBeenCalledTimes(1);
    expect(handlers.fetch).not.toHaveBeenCalled();
  });

  it('fetches for itself when the dashboard request it waited for fails', () => {
    const frame = fakeWidgetData('loading');
    const fixture = mount(frame);
    frame.fail();
    fixture.detectChanges();
    expect(handlers.fetch).toHaveBeenCalledTimes(1);
  });

  it('fetches for itself when the dashboard answers without data', () => {
    const frame = fakeWidgetData('loading');
    const fixture = mount(frame);
    frame.resolve(null);
    fixture.detectChanges();
    expect(handlers.fetch).toHaveBeenCalledTimes(1);
  });

  describe('with a remembered copy', () => {
    function remembered() {
      const frame = fakeWidgetData('loading', 'old');
      frame.state.update((state) => ({ ...state, cached: true }));
      return frame;
    }

    it('shows it at once and replaces it when the fresh data arrives', () => {
      const frame = remembered();
      const fixture = mount(frame);
      expect(handlers.apply.mock.calls).toEqual([['old']]);
      frame.resolve('fresh');
      fixture.detectChanges();
      expect(handlers.apply.mock.calls).toEqual([['old'], ['fresh']]);
      expect(handlers.fetch).not.toHaveBeenCalled();
    });

    it('still takes the data from a retry after the refresh failed', () => {
      const frame = remembered();
      const fixture = mount(frame);
      frame.fail();
      fixture.detectChanges();
      expect(handlers.fetch).not.toHaveBeenCalled();

      frame.state.update((state) => ({ ...state, status: 'loading' }));
      fixture.detectChanges();
      frame.resolve('fresh');
      fixture.detectChanges();
      expect(handlers.apply).toHaveBeenLastCalledWith('fresh');
    });
  });
});
