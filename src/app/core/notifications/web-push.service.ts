import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { WebPushApiService } from './web-push-api.service';

const WORKER_URL = '/push-sw.js';
/** Signing out never waits longer than this. A browser's very first subscription can take half a minute. */
const SIGN_OUT_TIMEOUT_MS = 3_000;

/**
 * Lets this browser show popups while the app is closed. It never asks for permission: that needs a click, on the
 * notification preferences page. A browser without Web Push is left alone.
 */
@Injectable({ providedIn: 'root' })
export class WebPushService {
  private readonly api = inject(WebPushApiService);
  private readonly window = inject(DOCUMENT).defaultView;
  private queue: Promise<void> = Promise.resolve();

  readonly supported =
    !!this.window?.navigator.serviceWorker &&
    'PushManager' in this.window &&
    'Notification' in this.window;

  /** Subscribes or unsubscribes this browser to match the user's choice. Never throws. */
  sync(wanted: boolean): Promise<void> {
    if (!this.supported) return Promise.resolve();
    // One at a time: switching popups off and on quickly must end in the last choice.
    this.queue = this.queue.then(() => (wanted ? this.turnOn() : this.turnOff()));
    return this.queue;
  }

  /** Before signing out: on a shared computer the next person must not see this user's popups. */
  async signOut(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      this.sync(false),
      new Promise<void>((resolve) => (timer = setTimeout(resolve, SIGN_OUT_TIMEOUT_MS))),
    ]);
    clearTimeout(timer);
  }

  private async turnOn(): Promise<void> {
    if (Notification.permission !== 'granted') return;
    try {
      const { publicKey } = await firstValueFrom(this.api.getPublicKey());
      if (!publicKey) return;

      const workers = this.window!.navigator.serviceWorker;
      await workers.register(WORKER_URL);
      const { pushManager } = await workers.ready;
      const key = fromBase64Url(publicKey);
      let subscription = await pushManager.getSubscription();
      if (subscription && !sameBytes(subscription.options.applicationServerKey, key)) {
        // Made with another server key: the server could not send to it.
        await subscription.unsubscribe();
        subscription = null;
      }
      subscription ??= await pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      });

      const { endpoint, keys } = subscription.toJSON();
      if (endpoint && keys) {
        await firstValueFrom(
          this.api.save({ endpoint, p256dh: keys['p256dh'], auth: keys['auth'] }),
        );
      }
    } catch {
      // Popups still work while the app is open; the next start tries again.
    }
  }

  private async turnOff(): Promise<void> {
    try {
      const registration = await this.window!.navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (!subscription) return;
      const { endpoint } = subscription;
      // The browser first: that alone stops the popups, also when the server cannot be reached.
      await subscription.unsubscribe();
      await firstValueFrom(this.api.remove(endpoint));
    } catch {
      // The server forgets the browser when its next push is refused.
    }
  }
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}

function sameBytes(a: ArrayBuffer | null, b: Uint8Array): boolean {
  if (!a || a.byteLength !== b.length) return false;
  return new Uint8Array(a).every((byte, i) => byte === b[i]);
}
