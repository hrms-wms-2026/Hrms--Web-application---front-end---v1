import { SETTINGS_ROUTES } from '../../settings.routes';

describe('clock-in-policy routes', () => {
  it('exposes /settings/clock-in-policy settings screen with attendance:read + time_attendance', () => {
    const clockIn = SETTINGS_ROUTES.find((c) => c.path === 'clock-in-policy');
    expect(clockIn).toBeTruthy();
    expect(clockIn!.children).toBeTruthy();

    const index = clockIn!.children!.find((c) => c.path === '');
    expect(index).toBeTruthy();
    expect(index!.data).toEqual(
      expect.objectContaining({
        title: 'Clock-in Policy',
        permissions: ['attendance:read'],
        modules: ['time_attendance'],
      }),
    );

    const legacyNew = clockIn!.children!.find((c) => c.path === 'new');
    expect(legacyNew?.redirectTo).toBe('');

    const legacyEdit = clockIn!.children!.find((c) => c.path === ':id/edit');
    expect(legacyEdit?.redirectTo).toBe('');
  });

  it('exposes /settings/reports with attendance:read + time_attendance', () => {
    const reports = SETTINGS_ROUTES.find((c) => c.path === 'reports');
    expect(reports?.data).toEqual(
      expect.objectContaining({ permissions: ['attendance:read'], modules: ['time_attendance'] }),
    );
  });
});
