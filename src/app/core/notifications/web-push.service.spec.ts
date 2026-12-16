import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { WebPushApiService } from './web-push-api.service';
import { WebPushService } from './web-push.service';

// base64url of the bytes 251, 255, 1
const SERVER_KEY = '-_8B';
const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc';

describe('WebPushService', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  function setup(
    options: {
      permission?: NotificationPermission;
      publicKey?: string | null;
      subscribedWith?: number[];
      removeFails?: boolean;
    } = {},
  ) {
    const unsubscribe = vi.fn(() => {
      current = null;
      return Promise.resolve(true);
    });
    const make = (key: Uint8Array) => ({
      endpoint: ENDPOINT,
      options: { applicationServerKey: new Uint8Array(key).buffer },
      unsubscribe,
      toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'p', auth: 'a' } }),
    });
    let current = options.subscribedWith ? make(Uint8Array.from(options.subscribedWith)) : null;
    const subscribe = vi.fn((o: { applicationServerKey: Uint8Array }) =>
      Promise.resolve((current = make(o.applicationServerKey))),
    );
    const registration = {
      pushManager: { getSubscription: () => Promise.resolve(current), subscribe },
    };
    const register = vi.fn().mockResolvedValue(registration);
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: {
        register,
        ready: Promise.resolve(registration),
        getRegistration: () => Promise.resolve(registration),
      },
    });
    vi.stubGlobal('PushManager', class {});
    vi.stubGlobal('Notification', { permission: options.permission ?? 'granted' });
    const api = {
      getPublicKey: vi.fn(() =>
        of({ publicKey: options.publicKey === undefined ? SERVER_KEY : options.publicKey }),
      ),
      save: vi.fn(() => of(undefined)),
      remove: vi.fn(() =>
        options.removeFails ? throwError(() => new Error('offline')) : of(undefined),
      ),
    };
    TestBed.configureTestingModule({ providers: [{ provide: WebPushApiService, useValue: api }] });
    return { service: TestBed.inject(WebPushService), api, register, subscribe, unsubscribe };
  }

  it('subscribes the browser with the server key and tells the server', async () => {
    const { service, api, register, subscribe } = setup();
    await service.sync(true);
    expect(register).toHaveBeenCalledWith('/push-sw.js');
    expect(subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: Uint8Array.from([251, 255, 1]),
    });
    expect(api.save).toHaveBeenCalledWith({ endpoint: ENDPOINT, p256dh: 'p', auth: 'a' });
  });

  it('confirms an existing subscription without making a new one', async () => {
    const { service, api, subscribe } = setup({ subscribedWith: [251, 255, 1] });
    await service.sync(true);
    expect(subscribe).not.toHaveBeenCalled();
    expect(api.save).toHaveBeenCalledTimes(1);
  });

  it('replaces a subscription made with an old server key', async () => {
    const { service, subscribe, unsubscribe } = setup({ subscribedWith: [1, 2, 3] });
    await service.sync(true);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(subscribe).toHaveBeenCalledTimes(1);
  });

  it.each([{ permission: 'default' as const }, { publicKey: null }])(
    'does nothing without permission or a server key (%o)',
    async (options) => {
      const { service, api, register } = setup(options);
      await service.sync(true);
      expect(register).not.toHaveBeenCalled();
      expect(api.save).not.toHaveBeenCalled();
    },
  );

  it('unsubscribes the browser and tells the server', async () => {
    const { service, api, unsubscribe } = setup({ subscribedWith: [251, 255, 1] });
    await service.sync(false);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect(api.remove).toHaveBeenCalledWith(ENDPOINT);
  });

  it('still unsubscribes the browser when the server cannot be reached', async () => {
    const { service, unsubscribe } = setup({ subscribedWith: [251, 255, 1], removeFails: true });
    await service.sync(false);
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('does not hold up signing out while the browser is still subscribing', async () => {
    const { service, subscribe, register } = setup();
    subscribe.mockReturnValue(new Promise(() => undefined));
    void service.sync(true);
    await vi.waitFor(() => expect(register).toHaveBeenCalled());
    vi.useFakeTimers();
    try {
      const done = vi.fn();
      void service.signOut().then(done);
      await vi.advanceTimersByTimeAsync(3_000);
      expect(done).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('ends in the last choice when switched quickly', async () => {
    const { service, api } = setup();
    void service.sync(true);
    await service.sync(false);
    expect(api.save).toHaveBeenCalledTimes(1);
    expect(api.remove).toHaveBeenCalledWith(ENDPOINT);
  });
});
