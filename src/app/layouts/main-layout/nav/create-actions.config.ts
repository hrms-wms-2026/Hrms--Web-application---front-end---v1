import { NavItem } from './nav-item.model';

/** One thing the sub-sidebar's + menu can create. It opens the page that already owns the form. */
export interface CreateAction {
  id: string;
  /** Title of the menu group; actions of one group are listed together. Null: on its own, under a line. */
  section: string | null;
  label: string;
  description: string;
  /** SVG path data for a 24x24 stroke icon. */
  iconPath: string;
  /** Sub-sidebar entry this belongs to: the action shows only to someone who can open that entry. */
  navItemId: string;
  /** Any-of match, on top of the entry's own access. */
  requiredPermissions: readonly string[];
  path: string;
  queryParams?: Readonly<Record<string, string | null>>;
}

export const CREATE_ACTIONS: readonly CreateAction[] = [
  {
    id: 'department',
    section: 'Organization',
    label: 'Department',
    description: 'Group people into a team',
    iconPath: 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4',
    navItemId: 'organization-departments',
    requiredPermissions: ['org:manage'],
    path: '/organization/departments',
    queryParams: { create: 'true' },
  },
  {
    id: 'position',
    section: 'Organization',
    label: 'Position',
    description: 'A role and who it reports to',
    iconPath: 'M4 7h16v13H4zM9 7V4h6v3M4 13h16',
    navItemId: 'organization-positions',
    requiredPermissions: ['org:manage'],
    path: '/organization/positions',
    queryParams: { create: 'true' },
  },
  {
    id: 'employee',
    section: 'People',
    label: 'Employee',
    description: 'Add and invite one person',
    iconPath: 'M15 20v-1a5 5 0 0 0-10 0v1M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M19 8v6M16 11h6',
    navItemId: 'people-employees',
    requiredPermissions: ['employees:write'],
    path: '/people/employees',
    queryParams: { addEmployee: 'true' },
  },
  {
    id: 'checklist',
    section: 'People',
    label: 'Checklist',
    description: 'Onboarding or offboarding tasks',
    iconPath: 'M3 6l1.5 1.5L7 5M3 13l1.5 1.5L7 12M3 20l1.5 1.5L7 19M11 6h10M11 13h10M11 20h10',
    navItemId: 'people-checklists',
    requiredPermissions: ['checklists:manage'],
    path: '/people/checklists',
    queryParams: { create: 'true' },
  },
  {
    id: 'offboarding',
    section: 'People',
    label: 'Offboarding',
    description: 'Start someone’s exit',
    iconPath: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    navItemId: 'people-offboarding',
    requiredPermissions: ['employees:offboard'],
    path: '/people/offboarding',
    queryParams: { create: 'true' },
  },
  {
    id: 'import-employees',
    section: null,
    label: 'Import employees',
    description: 'Add many people from a file',
    iconPath: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
    navItemId: 'people-employees',
    requiredPermissions: ['employees:write'],
    path: '/settings/bulk-onboarding',
  },
  {
    id: 'attendance-correction',
    section: 'My requests',
    label: 'Attendance correction',
    description: 'Fix clock-in, clock-out or breaks',
    iconPath: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20M12 6v6l4 2',
    navItemId: 'attendance-mine',
    requiredPermissions: ['attendance:read-own', 'attendance:write-own'],
    path: '/attendance',
    queryParams: { openCorrection: 'today', view: null },
  },
  {
    id: 'work-mode-change',
    section: 'My requests',
    label: 'Work mode change',
    description: 'Switch between on-site and remote',
    iconPath: 'M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0M12 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
    navItemId: 'attendance-mine',
    requiredPermissions: ['attendance:read-own', 'attendance:write-own'],
    path: '/attendance',
    queryParams: { openWorkModeChange: 'true', view: null },
  },
  {
    id: 'assign-shift',
    section: 'Shifts',
    label: 'Assign shift',
    description: 'Put people on a shift',
    iconPath:
      'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M9 15l2 2 4-4',
    navItemId: 'attendance-shifts',
    requiredPermissions: ['employees:write'],
    path: '/attendance/shifts',
    queryParams: { create: 'true' },
  },
  {
    id: 'new-shift',
    section: 'Shifts',
    label: 'New shift',
    description: 'Create a shift and its hours',
    iconPath:
      'M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2M12 13v5M9.5 15.5h5',
    navItemId: 'attendance-shifts',
    requiredPermissions: ['employees:write'],
    path: '/attendance/shifts/manage',
    queryParams: { create: 'true' },
  },
];

/** The actions for the entries the viewer can open (already filtered by access), in menu order. */
export function createActionsFor(
  reachable: readonly NavItem[],
  hasAnyPermission: (permissions: readonly string[]) => boolean,
): readonly CreateAction[] {
  const ids = new Set(reachable.map((item) => item.id));
  return CREATE_ACTIONS.filter(
    (action) => ids.has(action.navItemId) && hasAnyPermission(action.requiredPermissions),
  );
}
