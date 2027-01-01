import { DOCUMENT } from '@angular/common';
import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AlertTabService } from './alert-tab.service';

/** One exclusive lock shared by all tabs, with steal, queueing and abort like the Web Locks API. */
class FakeLocks {
  private holder: { reject: (reason: Error) => void } | null = null;
  private readonly waiting: (() => void)[] = [];

  request(_name: string, options: LockOptions, callback: () => Promise<void>): Promise<void> {
    return new Promise((resolve, reject) => {
      const grant = () => {
        const mine = { reject };
        this.holder = mine;
        void Promise.resolve(callback()).then(() => {
          if (this.holder !== mine) return;
          this.holder = null;
          resolve();
          this.waiting.shift()?.();
        });
      };
      options.signal?.addEventListener('abort', () => {
        const index = this.waiting.indexOf(grant);
        if (index < 0) return;
        this.waiting.splice(index, 1);
        reject(new Error('aborted'));
      });
      if (options.steal) {
        this.holder?.reject(new Error('stolen'));
        grant();
      } else if (this.holder) {
        this.waiting.push(grant);
      } else {
        grant();
      }
    });
  }
}

class FakeChannel {
  static open: FakeChannel[] = [];
  private listener: ((event: MessageEvent) => void) | null = null;
  constructor() {
    FakeChannel.open.push(this);
  }
  addEventListener(_type: string, listener: (event: MessageEvent) => void): void {
    this.listener = listener;
  }
  removeEventListener(): void {
    this.listener = null;
  }
  postMessage(data: unknown): void {
    for (const other of FakeChannel.open) {
      if (other !== this) other.listener?.({ data } as MessageEvent);
    }
  }
  close(): void {
    FakeChannel.open = FakeChannel.open.filter((c) => c !== this);
  }
}

describe('AlertTabService', () => {
  beforeEach(() => {
    FakeChannel.open = [];
    vi.stubGlobal('BroadcastChannel', FakeChannel);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  /** A browser tab: its own document and window, sharing the browser's locks and channel. */
  function openTab(locks: FakeLocks | undefined, visible = true) {
    const window = Object.assign(new EventTarget(), { navigator: { locks } });
    const document = Object.assign(new EventTarget(), {
      defaultView: window,
      visibilityState: visible ? 'visible' : 'hidden',
    });
    const injector: EnvironmentInjector = createEnvironmentInjector(
      [AlertTabService, { provide: DOCUMENT, useValue: document }],
      TestBed.inject(EnvironmentInjector),
    );
    const tab = injector.get(AlertTabService);
    tab.start();
    return {
      leading: tab.leading,
      claim: (key: string) => tab.claim(key, 60_000),
      focus: () => {
        document.visibilityState = 'visible';
        window.dispatchEvent(new Event('focus'));
      },
      close: () => injector.destroy(),
    };
  }

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve));

  it('has exactly one alert tab out of three: the one used last', async () => {
    const locks = new FakeLocks();
    const tabs = [openTab(locks), openTab(locks), openTab(locks, false)];
    const leading = () => tabs.map((t) => t.leading());
    await settle();
    expect(leading()).toEqual([false, true, false]);

    tabs[0].focus();
    await settle();
    expect(leading()).toEqual([true, false, false]);
  });

  it('hands over to another open tab when the alert tab closes', async () => {
    const locks = new FakeLocks();
    const [first, second] = [openTab(locks), openTab(locks)];
    await settle();
    second.close();
    await settle();
    expect(first.leading()).toBe(true);
  });

  it('claims a key once per window across all tabs', () => {
    vi.useFakeTimers();
    const locks = new FakeLocks();
    const [first, second] = [openTab(locks), openTab(locks)];
    expect(first.claim('c-1')).toBe(true);
    expect(second.claim('c-1')).toBe(false);
    expect(second.claim('c-2')).toBe(true);
    vi.advanceTimersByTime(60_000);
    expect(second.claim('c-1')).toBe(true);
  });

  it('works without navigator.locks', () => {
    vi.useFakeTimers();
    const tabs = [openTab(undefined), openTab(undefined), openTab(undefined, false)];
    const leading = () => tabs.map((t) => t.leading());
    vi.advanceTimersByTime(1_000);
    expect(leading()).toEqual([false, true, false]);

    tabs[0].focus();
    expect(leading()).toEqual([true, false, false]);

    tabs[0].close();
    vi.advanceTimersByTime(1_000);
    expect(leading().slice(1).filter(Boolean)).toHaveLength(1);
  });
});
