import { NotificationItem } from '../../../../core/services/notification-api.service';

export type NotificationCategory = 'all' | 'work' | 'hr' | 'approvals' | 'system';
export type NotificationDateGroup = 'today' | 'yesterday' | 'earlier';

export interface NotificationCategoryCounts {
  readonly all: number;
  readonly work: number;
  readonly hr: number;
  readonly approvals: number;
  readonly system: number;
}

export interface NotificationGroup {
  readonly key: NotificationDateGroup;
  readonly label: string;
  readonly items: readonly NotificationItem[];
}

const APPROVAL_TEMPLATE_CODES = new Set([
  'work_task_creation_request_created',
  'work_task_status_change_request_created',
  'work_allocation_extend_request_created',
  'work_objective_edit_request_created',
  'work_approval_requested',
  'work_project_member_invited',
  'work_objective_invitation_created',
  'attendance_correction_request_created',
  'work_area_change_request_created',
  'leave_request_next_approval_required',
  'calendar_event_resolution_requested',
]);

const WORK_PREFIXES = ['work_', 'planner_', 'conversation_'];
const HR_PREFIXES = ['leave_', 'attendance_', 'work_area_', 'face_verification_', 'exception_'];
const WORK_ENTITY_PREFIXES = ['project', 'objective', 'module', 'sprint', 'task', 'work_'];
const HR_ENTITY_PREFIXES = ['leave', 'attendance', 'employee', 'work_area', 'monitoring'];

export function categoryFor(item: NotificationItem): Exclude<NotificationCategory, 'all'> {
  if (APPROVAL_TEMPLATE_CODES.has(item.templateCode)) return 'approvals';
  if (
    startsWithAny(item.templateCode, WORK_PREFIXES) ||
    startsWithAny(item.relatedEntityType, WORK_ENTITY_PREFIXES)
  )
    return 'work';
  if (
    startsWithAny(item.templateCode, HR_PREFIXES) ||
    startsWithAny(item.relatedEntityType, HR_ENTITY_PREFIXES)
  )
    return 'hr';
  return 'system';
}

export function countByCategory(items: readonly NotificationItem[]): NotificationCategoryCounts {
  const counts = { all: items.length, work: 0, hr: 0, approvals: 0, system: 0 };
  for (const item of items) counts[categoryFor(item)] += 1;
  return counts;
}

export function groupNotifications(
  items: readonly NotificationItem[],
  category: NotificationCategory,
  now = new Date(),
): readonly NotificationGroup[] {
  const today = startOfLocalDay(now);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);

  const grouped: Record<NotificationDateGroup, NotificationItem[]> = {
    today: [],
    yesterday: [],
    earlier: [],
  };
  const visible =
    category === 'all' ? items : items.filter((item) => categoryFor(item) === category);

  for (const item of [...visible].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())) {
    const createdDay = startOfLocalDay(item.createdAt);
    if (createdDay.getTime() === today.getTime()) grouped.today.push(item);
    else if (createdDay.getTime() === yesterday.getTime()) grouped.yesterday.push(item);
    else grouped.earlier.push(item);
  }

  return (
    [
      ['today', 'Today'],
      ['yesterday', 'Yesterday'],
      ['earlier', 'Earlier'],
    ] as const
  )
    .filter(([key]) => grouped[key].length > 0)
    .map(([key, label]) => ({ key, label, items: grouped[key] }));
}

function startsWithAny(value: string | null, prefixes: readonly string[]): boolean {
  return value !== null && prefixes.some((prefix) => value.startsWith(prefix));
}

function startOfLocalDay(value: Date): Date {
  return new Date(value.getFullYear(), value.getMonth(), value.getDate());
}
