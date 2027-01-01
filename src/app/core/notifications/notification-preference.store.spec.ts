import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DEFAULT_NOTIFICATION_PREFERENCE } from './notification-preference.model';
import { NotificationPreferenceStore } from './notification-preference.store';

describe('NotificationPreferenceStore', () => {
  function setup() {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const next = () => http.expectOne((r) => r.url.endsWith('/notifications/preferences/me'));
    return { store: TestBed.inject(NotificationPreferenceStore), http, next };
  }

  it('loads the saved choice', async () => {
    const { store, next } = setup();
    const loading = store.load();
    next().flush({ soundKey: 'pop', soundEnabled: false, desktopEnabled: true });
    await loading;
    expect(store.preference()).toEqual({
      soundKey: 'pop',
      soundEnabled: false,
      desktopEnabled: true,
    });
  });

  it('keeps the defaults when loading fails', async () => {
    const { store, next } = setup();
    const loading = store.load();
    next().flush(null, { status: 500, statusText: 'Error' });
    await loading;
    expect(store.preference()).toEqual(DEFAULT_NOTIFICATION_PREFERENCE);
  });

  it('applies a change at once and puts it back when saving fails', async () => {
    const { store, next } = setup();
    const saving = store.save({ soundKey: 'bell' });
    expect(store.preference().soundKey).toBe('bell');
    await Promise.resolve();
    next().flush(null, { status: 500, statusText: 'Error' });
    expect(await saving).toBe(false);
    expect(store.preference().soundKey).toBe('default');
  });

  it('saves quick changes one after another and keeps the last one', async () => {
    const { store, next } = setup();
    const first = store.save({ soundKey: 'bell' });
    const second = store.save({ soundEnabled: false });
    await Promise.resolve();
    const request = next();
    request.flush(request.request.body);
    await first;
    expect(store.preference()).toMatchObject({ soundKey: 'bell', soundEnabled: false });
    await Promise.resolve();
    const last = next();
    expect(last.request.body).toMatchObject({ soundKey: 'bell', soundEnabled: false });
    last.flush(last.request.body);
    expect(await second).toBe(true);
  });

  it('does not let a slow load undo a newer choice', async () => {
    const { store, http } = setup();
    const loading = store.load();
    const saving = store.save({ soundKey: 'soft' });
    await Promise.resolve();
    const save = http.expectOne({ method: 'PUT' });
    save.flush(save.request.body);
    await saving;
    http.expectOne({ method: 'GET' }).flush(DEFAULT_NOTIFICATION_PREFERENCE);
    await loading;
    expect(store.preference().soundKey).toBe('soft');
  });
});
