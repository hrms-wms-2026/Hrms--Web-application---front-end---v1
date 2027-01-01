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

  it('asks the browser for permission from its own button, without changing the saved choice', async () => {
    const { fixture, get, save, requestPermission, syncWebPush } = await setup('default');
    expect(get('pref-desktop-enabled').checked).toBe(true);
    get('pref-desktop-allow').click();
    await fixture.whenStable();
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(save).not.toHaveBeenCalled();
    expect(syncWebPush).toHaveBeenLastCalledWith(true);
    expect(get('pref-desktop-allow')).toBeNull();
  });

  it('turns popups off and on again, asking for permission when they come back on', async () => {
    const { fixture, get, save, requestPermission, syncWebPush } = await setup('default');
    get('pref-desktop-enabled').click();
    await fixture.whenStable();
    expect(save).toHaveBeenLastCalledWith({ desktopEnabled: false });
    expect(requestPermission).not.toHaveBeenCalled();
    expect(syncWebPush).toHaveBeenLastCalledWith(false);
    expect(get('pref-desktop-allow')).toBeNull();

    get('pref-desktop-enabled').click();
    await fixture.whenStable();
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenLastCalledWith({ desktopEnabled: true });
    expect(get('pref-desktop-enabled').checked).toBe(true);
    expect(syncWebPush).toHaveBeenLastCalledWith(true);
  });

  it('can still turn the tray popups off when the browser blocks its own', async () => {
    const { fixture, get, save } = await setup('denied');
    expect(get('pref-desktop-hint').textContent).toContain('blocking popups');
    expect(get('pref-desktop-enabled').disabled).toBe(false);
    get('pref-desktop-enabled').click();
    await fixture.whenStable();
    expect(save).toHaveBeenCalledWith({ desktopEnabled: false });
    expect(get('pref-desktop-enabled').checked).toBe(false);
    expect(get('pref-desktop-hint').textContent).not.toContain('blocking popups');
  });

  it('keeps the switch where it was when the save fails', async () => {
    const { fixture, get } = await setup('granted', false);
    get('pref-desktop-enabled').click();
    await fixture.whenStable();
    expect(get('pref-desktop-enabled').checked).toBe(true);
  });

  it('says so when a change could not be saved', async () => {
    const { fixture, get } = await setup('granted', false);
    get('pref-sound-enabled').click();
    await fixture.whenStable();
    expect(TestBed.inject(NotificationService).notifications()[0].kind).toBe('error');
  });
});
