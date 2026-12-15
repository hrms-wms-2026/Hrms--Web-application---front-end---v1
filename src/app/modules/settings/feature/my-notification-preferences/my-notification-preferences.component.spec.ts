import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  DEFAULT_NOTIFICATION_PREFERENCE,
  NotificationPreference,
} from '../../../../core/notifications/notification-preference.model';
import { NotificationPreferenceStore } from '../../../../core/notifications/notification-preference.store';
import { NotificationSoundService } from '../../../../core/notifications/notification-sound.service';
import { WebPushService } from '../../../../core/notifications/web-push.service';
import { NotificationService } from '../../../../core/services/notification.service';
import { MyNotificationPreferencesComponent } from './my-notification-preferences.component';

describe('MyNotificationPreferencesComponent', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function setup(permission: NotificationPermission = 'default', saves = true) {
    const requestPermission = vi.fn().mockResolvedValue('granted');
    vi.stubGlobal('Notification', { permission, requestPermission });
    const preference = signal<NotificationPreference>(DEFAULT_NOTIFICATION_PREFERENCE);
    const save = vi.fn((change: Partial<NotificationPreference>) => {
      if (saves) preference.update((p) => ({ ...p, ...change }));
      return Promise.resolve(saves);
    });
    const play = vi.fn().mockResolvedValue(true);
    const syncWebPush = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      imports: [MyNotificationPreferencesComponent],
      providers: [
        {
          provide: NotificationPreferenceStore,
          useValue: { preference, save, load: vi.fn().mockResolvedValue(undefined) },
        },
        { provide: NotificationSoundService, useValue: { play } },
        { provide: WebPushService, useValue: { sync: syncWebPush } },
      ],
    });
    const fixture = TestBed.createComponent(MyNotificationPreferencesComponent);
    await fixture.whenStable();
    const get = <T extends HTMLElement = HTMLInputElement>(id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector<T>(`[data-testid="${id}"]`)!;
    return { fixture, get, save, play, requestPermission, preference, syncWebPush };
  }

  it('turns the sound off and disables the sound picker', async () => {
    const { fixture, get, save } = await setup();
    get('pref-sound-enabled').click();
    await fixture.whenStable();
    expect(save).toHaveBeenCalledWith({ soundEnabled: false });
    expect(get('pref-sound-preview').disabled).toBe(true);
  });

  it('plays the chosen sound from the preview button', async () => {
    const { get, play } = await setup();
    get('pref-sound-preview').click();
    expect(play).toHaveBeenCalledWith('default');
  });

  it('asks the browser for permission from the click, then turns popups on', async () => {
    const { fixture, get, save, requestPermission, syncWebPush } = await setup('default');
    expect(get('pref-desktop-enabled').checked).toBe(false);
    get('pref-desktop-enabled').click();
    await fixture.whenStable();
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ desktopEnabled: true });
    expect(get('pref-desktop-enabled').checked).toBe(true);
    expect(syncWebPush).toHaveBeenLastCalledWith(true);

    get('pref-desktop-enabled').click();
    await fixture.whenStable();
    expect(syncWebPush).toHaveBeenLastCalledWith(false);
  });

  it('stays off when the browser refuses', async () => {
    const { fixture, get, save, requestPermission } = await setup('default');
    requestPermission.mockResolvedValue('denied');
    get('pref-desktop-enabled').click();
    await fixture.whenStable();
    expect(save).not.toHaveBeenCalled();
    expect(get('pref-desktop-enabled').checked).toBe(false);
    expect(get('pref-desktop-hint').textContent).toContain('blocking popups');
  });

  it('says so when a change could not be saved', async () => {
    const { fixture, get } = await setup('granted', false);
    get('pref-sound-enabled').click();
    await fixture.whenStable();
    expect(TestBed.inject(NotificationService).notifications()[0].kind).toBe('error');
  });
});
