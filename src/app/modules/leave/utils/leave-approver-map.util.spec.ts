import { describe, expect, it } from 'vitest';
import {
  LeaveApproverMap,
  LeaveApproverMapPerson,
  LeaveApproverMapRoute,
} from '../models/leave-approver-map.model';
import {
  NODE_HEIGHT,
  NODE_WIDTH,
  buildApproverMapIndex,
  buildCompanyGraph,
  buildPersonGraph,
  routeSummary,
  stepReason,
} from './leave-approver-map.util';

const person = (
  id: string,
  over: Partial<LeaveApproverMapPerson> = {},
): LeaveApproverMapPerson => ({
  employeeId: id,
  name: id,
  positionName: null,
  avatarFileId: null,
  canApprove: false,
  ...over,
});
const route = (
  id: string,
  approvers: readonly string[],
  over: Partial<LeaveApproverMapRoute> = {},
): LeaveApproverMapRoute => ({
  employeeId: id,
  outcome: 'approvers',
  policyId: 'p',
  policyName: 'Annual',
  approvalMode: 'any_one',
  approvers: approvers.map((employeeId) => ({
    employeeId,
    reason: 'manager',
    coversForEmployeeId: null,
  })),
  canNoLongerApprove: [],
  ...over,
});
const index = (
  people: readonly LeaveApproverMapPerson[],
  routes: readonly LeaveApproverMapRoute[],
) => buildApproverMapIndex({ leaveTypeId: 't', people, routes } satisfies LeaveApproverMap);

describe('leave approver map', () => {
  it('counts who each person approves for and lists the others with permission', () => {
    const i = index(
      [person('Maya', { canApprove: true }), person('Ravi', { canApprove: true }), person('Asha')],
      [
        route('Asha', ['Maya']),
        route('Ravi', ['Maya']),
        route('Maya', [], { outcome: 'automatic' }),
      ],
    );
    expect(i.decidesFor.get('Maya')).toEqual(['Asha', 'Ravi']);
    expect(i.alsoHasPermission.map((p) => p.name)).toEqual(['Ravi']);
    expect(i.automaticCount).toBe(1);
  });

  it('groups the people one problem affects', () => {
    const i = index(
      ['Maya', 'Dilan', 'A', 'B', 'C'].map((n) => person(n)),
      [
        route('A', ['Maya'], { canNoLongerApprove: ['Dilan'] }),
        route('B', ['Maya'], { canNoLongerApprove: ['Dilan'] }),
        route('C', [], { outcome: 'nobody' }),
      ],
    );
    expect(i.problems).toEqual([
      {
        text: 'The policy “Annual” names Dilan, who can no longer approve. HR approves instead.',
        employeeIds: ['A', 'B'],
      },
      { text: 'Nobody can approve their time off.', employeeIds: ['C'] },
    ]);
  });

  it('draws two people who approve each other once each, with a line both ways', () => {
    const i = index(
      [person('Maya'), person('Ravi')],
      [route('Maya', ['Ravi']), route('Ravi', ['Maya'])],
    );
    for (const graph of [buildCompanyGraph(i), buildPersonGraph(i, 'Maya')]) {
      expect(graph.nodes.map((n) => n.person.name).sort()).toEqual(['Maya', 'Ravi']);
      expect(graph.links.map((l) => l.key).sort()).toEqual(['Maya>Ravi', 'Ravi>Maya']);
      expect(new Set(graph.links.map((l) => l.path)).size).toBe(2);
    }
  });

  it('numbers several approvers and puts them above, the people they approve below', () => {
    const i = index(
      ['Asha', 'Maya', 'Ravi', 'Team'].map((n) => person(n)),
      [route('Asha', ['Maya', 'Ravi']), route('Team', ['Asha'])],
    );
    const at = new Map(buildPersonGraph(i, 'Asha').nodes.map((n) => [n.person.name, n]));
    expect([at.get('Maya')?.step, at.get('Ravi')?.step, at.get('Team')?.step]).toEqual([
      1,
      2,
      null,
    ]);
    expect(at.get('Maya')!.y).toBeLessThan(at.get('Asha')!.y);
    expect(at.get('Team')!.y).toBeGreaterThan(at.get('Asha')!.y);
  });

  it('draws only approvers in a big company, without cards on top of each other', () => {
    const staff = Array.from({ length: 200 }, (_, n) => `E${n}`);
    const i = index(
      staff.map((n) => person(n)),
      staff.map((n, k) => route(n, [`E${(k % 15) + 185}`])),
    );
    const graph = buildCompanyGraph(i);
    expect(graph.nodes).toHaveLength(15);
    for (const a of graph.nodes)
      for (const b of graph.nodes)
        if (a !== b)
          expect(
            Math.abs(a.x - b.x) >= NODE_WIDTH - 1 || Math.abs(a.y - b.y) >= NODE_HEIGHT - 1,
          ).toBe(true);
    expect(Math.min(...graph.nodes.map((n) => n.x), ...graph.nodes.map((n) => n.y))).toBe(0);
    expect(buildCompanyGraph(i)).toEqual(graph);
  });

  it('is empty when nobody needs an approver', () => {
    const i = index(
      [person('Asha')],
      [route('Asha', [], { outcome: 'automatic', approvalMode: 'none' })],
    );
    expect(buildCompanyGraph(i).nodes).toEqual([]);
    expect(buildPersonGraph(i, 'Asha').nodes).toHaveLength(1);
  });

  it('says why each approver was chosen and how they decide together', () => {
    const people = new Map(['Maya', 'Dilan'].map((n) => [n, person(n)]));
    const r = route('Asha', ['Maya', 'Ravi'], {
      approvalMode: 'in_order',
      canNoLongerApprove: ['Dilan'],
    });
    const reason = (over: object) => stepReason({ ...r.approvers[0], ...over }, r, people);
    expect(reason({})).toBe('Their manager');
    expect(reason({ coversForEmployeeId: 'Maya' })).toBe('Covering for Maya, their manager');
    expect(reason({ reason: 'hr_for_named' })).toBe('HR, because Dilan can no longer approve');
    expect(routeSummary(r)).toBe('They approve one after another, in this order.');
    expect(routeSummary(route('Asha', ['Maya']))).toBe('');
    expect(routeSummary(route('Asha', [], { outcome: 'no_policy' }))).toContain(
      'cannot ask for it',
    );
  });
});
