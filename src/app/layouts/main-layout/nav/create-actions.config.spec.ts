import { CREATE_ACTIONS, createActionsFor } from './create-actions.config';
import { NAV_ITEMS } from './nav-items.config';

describe('create actions', () => {
  const org = NAV_ITEMS.find((item) => item.id === 'organization')!.children!;
  const attendance = NAV_ITEMS.find((item) => item.id === 'time-attendance')!.children!;
  const labels = (items: typeof org, permissions: string[]): string[] =>
    createActionsFor(items, (codes) => codes.some((code) => permissions.includes(code))).map(
      (action) => action.label,
    );

  it('each belong to an existing sidebar entry and keep their group together', () => {
    const ids = NAV_ITEMS.flatMap((item) => item.children ?? []).map((child) => child.id);
    for (const action of CREATE_ACTIONS) expect(ids).toContain(action.navItemId);
    const runs = CREATE_ACTIONS.map((a) => a.section).filter((s, i, all) => s !== all[i - 1]);
    expect(new Set(runs).size).toBe(runs.length);
  });

  it('offer HR everything in the section, in order', () => {
    const all = ['org:manage', 'employees:write', 'checklists:manage', 'employees:offboard'];
    expect(labels(org, all)).toEqual([
      'Department',
      'Position',
      'Employee',
      'Checklist',
      'Offboarding',
      'Import employees',
    ]);
    expect(labels(attendance, ['attendance:read-own', 'employees:write'])).toEqual([
      'Attendance correction',
      'Work mode change',
      'Assign shift',
      'New shift',
    ]);
  });

  it('leave out what the viewer may not create', () => {
    expect(labels(org, ['org:read'])).toEqual([]);
    expect(labels(attendance, ['attendance:read', 'attendance:read-own'])).toEqual([
      'Attendance correction',
      'Work mode change',
    ]);
  });

  it('leave out actions whose page the viewer cannot open', () => {
    const people = org.filter((item) => item.section === 'People');
    expect(labels(people, ['org:manage', 'employees:write'])).toEqual([
      'Employee',
      'Import employees',
    ]);
  });
});
