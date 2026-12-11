import { NotificationItem } from '../../../../core/services/notification-api.service';
import { categoryFor, countByCategory, groupNotifications } from './notification-presentation';

function item(
  id: string,
  templateCode: string,
  relatedEntityType: string | null,
  createdAt = new Date(2026, 11, 3, 9, 0),
): NotificationItem {
  return {
    id,
    templateCode,
    title: `Notification ${id}`,
    body: `Body ${id}`,
    relatedEntityType,
    relatedEntityId: id,
    isRead: false,
    readAt: null,
    createdAt,
  };
}

describe('notification presentation', () => {
  it('classifies approval and invitation notifications before their Work or HR entity', () => {
    expect(categoryFor(item('a1', 'work_approval_requested', 'work_approval_request'))).toBe(
      'approvals',
    );
    expect(
      categoryFor(item('a2', 'work_project_member_invited', 'project_member_invitation')),
    ).toBe('approvals');
    expect(
      categoryFor(item('a3', 'attendance_correction_request_created', 'attendance_correction')),
    ).toBe('approvals');
  });

  it.each([
    ['work_task_assigned', 'task', 'work'],
    ['work_project_member_accepted', 'project', 'work'],
    ['leave_request_approved', 'leave_request', 'hr'],
    ['attendance_correction_request_decided', 'attendance_correction', 'hr'],
    ['system_security_updated', null, 'system'],
    ['unknown_event', 'unknown_entity', 'system'],
  ] as const)('classifies %s as %s content', (templateCode, entityType, expected) => {
    expect(categoryFor(item(templateCode, templateCode, entityType))).toBe(expected);
  });

  it('counts every loaded item once and includes the all total', () => {
    const counts = countByCategory([
      item('1', 'work_task_assigned', 'task'),
      item('2', 'leave_request_approved', 'leave_request'),
      item('3', 'work_approval_requested', 'work_approval_request'),
      item('4', 'unknown_event', null),
    ]);

    expect(counts).toEqual({ all: 4, work: 1, hr: 1, approvals: 1, system: 1 });
  });

  it('filters by category and groups visible items by the browser-local day', () => {
    const now = new Date(2026, 11, 3, 12, 0);
    const items = [
      item('today-work', 'work_task_assigned', 'task', new Date(2026, 11, 3, 8, 30)),
      item('yesterday-work', 'work_project_updated', 'project', new Date(2026, 11, 2, 23, 59)),
      item('earlier-work', 'work_task_completed', 'task', new Date(2026, 11, 1, 12, 0)),
      item('today-hr', 'leave_request_approved', 'leave_request', new Date(2026, 11, 3, 9, 0)),
    ];

    expect(groupNotifications(items, 'work', now)).toEqual([
      { key: 'today', label: 'Today', items: [items[0]] },
      { key: 'yesterday', label: 'Yesterday', items: [items[1]] },
      { key: 'earlier', label: 'Earlier', items: [items[2]] },
    ]);
  });

  it('omits empty date groups and preserves newest-first item order', () => {
    const now = new Date(2026, 11, 3, 12, 0);
    const older = item(
      'older',
      'leave_request_created',
      'leave_request',
      new Date(2026, 11, 3, 8, 0),
    );
    const newer = item(
      'newer',
      'leave_request_approved',
      'leave_request',
      new Date(2026, 11, 3, 10, 0),
    );

    expect(groupNotifications([older, newer], 'all', now)).toEqual([
      { key: 'today', label: 'Today', items: [newer, older] },
    ]);
  });
});
