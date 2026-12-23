import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';

const NAME = 'notification-alerts';
/** Without navigator.locks: how long a tab waits for the current alert tab to answer before taking over. */
const SEEK_MS = 300;

type TabMessage =
  | { readonly type: 'lead' | 'seek' }
  | { readonly type: 'alerted'; readonly key: string; readonly at: number };

/**
 * Picks the one tab that shows popups and plays sounds when several are open: the tab the user looked at last.
 * That tab takes ("steals") a browser lock; when it closes, the browser hands the lock to another open tab.
 * Browsers without navigator.locks agree over a BroadcastChannel instead.
 */
@Injectable({ providedIn: 'root' })
export class AlertTabService {
  private readonly document = inject(DOCUMENT);
  private readonly window = this.document.defaultView;
  private readonly locks = this.window?.navigator.locks as LockManager | undefined;
  private readonly channel =
    typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(NAME);
  private readonly leadingState = signal(false);
  private readonly lastAlerts = new Map<string, number>();

  private started = false;
  private release: (() => void) | null = null;
  private waiting: AbortController | null = null;
  private seekTimer: ReturnType<typeof setTimeout> | null = null;

  /** True in the tab that alerts. */
  readonly leading = this.leadingState.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  start(): void {
    if (this.started || !this.window) return;
    this.started = true;
    this.window.addEventListener('focus', this.onActive);
    this.window.addEventListener('pagehide', this.onLeave);
    this.document.addEventListener('visibilitychange', this.onActive);
    this.channel?.addEventListener('message', this.onMessage);
    if (this.document.visibilityState === 'visible') this.lead();
    else this.queue();
  }

  /** True when no tab alerted for this key in the last `windowMs`; records the alert for every tab. */
  claim(key: string, windowMs: number): boolean {
    const now = Date.now();
    for (const [old, time] of this.lastAlerts) {
      if (now - time >= windowMs) this.lastAlerts.delete(old);
    }
    if (this.lastAlerts.has(key)) return false;
    this.lastAlerts.set(key, now);
    this.post({ type: 'alerted', key, at: now });
    return true;
  }

  private readonly onActive = (): void => {
    if (this.document.visibilityState === 'visible') this.lead();
  };

  private readonly onLeave = (): void => {
    // Locks are released by the browser; the fallback has to tell the other tabs.
    if (!this.locks && this.leadingState()) {
      this.leadingState.set(false);
      this.post({ type: 'seek' });
    }
  };

  private readonly onMessage = ({ data }: MessageEvent<TabMessage>): void => {
    if (data.type === 'alerted') {
      this.lastAlerts.set(data.key, data.at);
    } else if (!this.locks && data.type === 'lead') {
      this.cancelSeek();
      this.leadingState.set(false);
    } else if (!this.locks && data.type === 'seek') {
      if (this.leadingState()) this.post({ type: 'lead' });
      else this.seek(false);
    }
  };

  /** Become the alert tab now. */
  private lead(): void {
    if (this.leadingState()) return;
    if (this.locks) {
      this.waiting?.abort();
      this.waiting = null;
      this.hold(this.locks, { steal: true });
      return;
    }
    this.cancelSeek();
    this.leadingState.set(true);
    this.post({ type: 'lead' });
  }

  /** Become the alert tab once no other tab is. */
  private queue(): void {
    if (!this.locks) {
      this.seek(true);
      return;
    }
    this.waiting = new AbortController();
    this.hold(this.locks, { signal: this.waiting.signal });
  }

  private hold(locks: LockManager, options: LockOptions): void {
    let held = false;
    locks
      .request(NAME, options, () => {
        held = true;
        this.waiting = null;
        this.leadingState.set(true);
        return new Promise<void>((resolve) => (this.release = resolve));
      })
      .catch(() => {
        // Another tab took the lock (the user moved there), or a newer request of this tab replaced this one.
        if (!held || !this.started) return;
        this.leadingState.set(false);
        this.queue();
      });
  }

  private seek(ask: boolean): void {
    if (this.seekTimer) return;
    // The random part keeps two waiting tabs from taking over together.
    this.seekTimer = setTimeout(
      () => {
        this.seekTimer = null;
        this.lead();
      },
      SEEK_MS + Math.random() * SEEK_MS,
    );
    if (ask) this.post({ type: 'seek' });
  }

  private cancelSeek(): void {
    if (this.seekTimer) clearTimeout(this.seekTimer);
    this.seekTimer = null;
  }

  private post(message: TabMessage): void {
    this.channel?.postMessage(message);
  }

  private stop(): void {
    this.onLeave();
    this.started = false;
    this.cancelSeek();
    this.waiting?.abort();
    this.release?.();
    this.channel?.removeEventListener('message', this.onMessage);
    this.channel?.close();
    this.window?.removeEventListener('focus', this.onActive);
    this.window?.removeEventListener('pagehide', this.onLeave);
    this.document.removeEventListener('visibilitychange', this.onActive);
  }
}
