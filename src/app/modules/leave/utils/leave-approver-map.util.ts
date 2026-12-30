import {
  SimulationLinkDatum,
  SimulationNodeDatum,
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
} from 'd3-force';
import {
  LeaveApproverMap,
  LeaveApproverMapPerson,
  LeaveApproverMapRoute,
  LeaveApproverMapStep,
} from '../models/leave-approver-map.model';

/** Up to this many people the company view draws everyone; above it, only the people who approve. */
export const MAX_PEOPLE_DRAWN = 60;
/** People drawn under one approver; the side panel lists all of them. */
export const MAX_DECIDES_FOR_DRAWN = 24;

export const NODE_WIDTH = 128;
export const NODE_HEIGHT = 96;
/** Middle of the photo, measured from the top of the node: lines run from photo to photo. */
export const PHOTO_CENTER_Y = 28;
const PHOTO_RADIUS = 28;

export interface ApproverMapProblem {
  readonly text: string;
  /** Whose time off it affects. */
  readonly employeeIds: readonly string[];
}

export interface ApproverMapIndex {
  readonly people: ReadonlyMap<string, LeaveApproverMapPerson>;
  readonly routes: ReadonlyMap<string, LeaveApproverMapRoute>;
  /** Approver id → the people whose requests go to them. */
  readonly decidesFor: ReadonlyMap<string, readonly string[]>;
  /** People with permission to approve whom no request goes to now. */
  readonly alsoHasPermission: readonly LeaveApproverMapPerson[];
  readonly problems: readonly ApproverMapProblem[];
  readonly automaticCount: number;
  readonly noPolicyCount: number;
}

export interface ApproverMapNode {
  readonly person: LeaveApproverMapPerson;
  readonly x: number;
  readonly y: number;
  /** How many people's requests go to them. */
  readonly decidesForCount: number;
  /** 1, 2, 3… for the selected person's approvers when there are several. */
  readonly step: number | null;
  readonly hasProblem: boolean;
  readonly isExtra: boolean;
}

export interface ApproverMapLink {
  readonly key: string;
  /** From the person asking to the person who approves. */
  readonly path: string;
}

export interface ApproverMapGraph {
  readonly nodes: readonly ApproverMapNode[];
  readonly links: readonly ApproverMapLink[];
  readonly width: number;
  readonly height: number;
}

const nameOf = (people: ReadonlyMap<string, LeaveApproverMapPerson>, id: string): string =>
  people.get(id)?.name ?? 'Unknown person';

const namesOf = (
  people: ReadonlyMap<string, LeaveApproverMapPerson>,
  ids: readonly string[],
): string => ids.map((id) => nameOf(people, id)).join(' and ');

export function buildApproverMapIndex(map: LeaveApproverMap): ApproverMapIndex {
  const people = new Map(map.people.map((p) => [p.employeeId, p]));
  const routes = new Map(map.routes.map((r) => [r.employeeId, r]));
  const decidesFor = new Map<string, string[]>();
  const problems = new Map<string, string[]>();
  const push = (lists: Map<string, string[]>, key: string, id: string) => {
    const list = lists.get(key);
    if (list) list.push(id);
    else lists.set(key, [id]);
  };
  for (const route of map.routes) {
    for (const step of route.approvers) push(decidesFor, step.employeeId, route.employeeId);
    if (route.outcome === 'nobody')
      push(problems, 'Nobody can approve their time off.', route.employeeId);
    else if (route.canNoLongerApprove.length)
      push(
        problems,
        `The policy “${route.policyName}” names ${namesOf(people, route.canNoLongerApprove)}, who can no longer approve. HR approves instead.`,
        route.employeeId,
      );
  }
  const count = (outcome: string) => map.routes.filter((r) => r.outcome === outcome).length;
  return {
    people,
    routes,
    decidesFor,
    alsoHasPermission: map.people.filter((p) => p.canApprove && !decidesFor.has(p.employeeId)),
    problems: [...problems].map(([text, employeeIds]) => ({ text, employeeIds })),
    automaticCount: count('automatic'),
    noPolicyCount: count('no_policy'),
  };
}

export function stepReason(
  step: LeaveApproverMapStep,
  route: LeaveApproverMapRoute,
  people: ReadonlyMap<string, LeaveApproverMapPerson>,
): string {
  const text = {
    manager: 'their manager',
    position_owner: 'responsible for their position',
    department_owner: 'responsible for their department',
    named: 'named on the policy',
    hr_no_approver: 'HR, because no manager of theirs can approve',
    hr_for_named: `HR, because ${namesOf(people, route.canNoLongerApprove) || 'the named person'} can no longer approve`,
  }[step.reason];
  return step.coversForEmployeeId
    ? `Covering for ${nameOf(people, step.coversForEmployeeId)}, ${text}`
    : text.charAt(0).toUpperCase() + text.slice(1);
}

/** How the approvers of a route decide together, or what happens without any. */
export function routeSummary(route: LeaveApproverMapRoute): string {
  switch (route.outcome) {
    case 'automatic':
      return 'Approved automatically. The policy needs no approval.';
    case 'no_policy':
      return 'No policy gives them this time off, so they cannot ask for it.';
    case 'not_offered':
      return 'This time off type is not offered to them.';
    case 'nobody':
      return 'Nobody can approve their time off. Give someone permission, or name an approver on the policy.';
    case 'approvers':
      if (route.approvers.length < 2) return '';
      return route.approvalMode === 'in_order'
        ? 'They approve one after another, in this order.'
        : route.approvalMode === 'all_must_approve'
          ? 'All of them have to approve.'
          : 'One approval from any of them is enough.';
  }
}

interface Placed {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

interface Edge {
  readonly from: string;
  readonly to: string;
}

/** Everyone (small company) or only the people who approve or could, linked to whoever approves them. */
export function buildCompanyGraph(index: ApproverMapIndex): ApproverMapGraph {
  const everyone = [...index.routes.values()].filter(
    (r) => r.outcome === 'approvers' || r.outcome === 'nobody',
  );
  const approvers = [
    ...index.decidesFor.keys(),
    ...index.alsoHasPermission.map((p) => p.employeeId),
  ];
  const ids = new Set(approvers);
  if (everyone.length <= MAX_PEOPLE_DRAWN) for (const r of everyone) ids.add(r.employeeId);
  const edges = [...ids].flatMap((from) =>
    (index.routes.get(from)?.approvers ?? []).map((step) => ({ from, to: step.employeeId })),
  );
  return toGraph(index, settle([...ids], edges, index), edges, new Map());
}

/** One person: whoever approves their time off above them, and the people they approve below. */
export function buildPersonGraph(index: ApproverMapIndex, personId: string): ApproverMapGraph {
  const route = index.routes.get(personId);
  const above = route?.approvers ?? [];
  const aboveIds = new Set(above.map((s) => s.employeeId));
  // Two people may approve each other: draw them once, above.
  const below = (index.decidesFor.get(personId) ?? [])
    .filter((id) => !aboveIds.has(id))
    .slice(0, MAX_DECIDES_FOR_DRAWN);
  const perRow = Math.max(4, Math.ceil(Math.sqrt(below.length * 2)));
  const column = NODE_WIDTH + 24;
  const row = NODE_HEIGHT + 56;
  const spread = (count: number, i: number) => (i - (count - 1) / 2) * column;
  const placed: Placed[] = [
    ...above.map((s, i) => ({ id: s.employeeId, x: spread(above.length, i), y: -row * 1.2 })),
    { id: personId, x: 0, y: 0 },
    ...below.map((id, i) => {
      const line = Math.floor(i / perRow);
      const inRow = Math.min(perRow, below.length - line * perRow);
      return { id, x: spread(inRow, i % perRow), y: row * (1.2 + line) };
    }),
  ];
  const edges: Edge[] = [
    ...above.map((s) => ({ from: personId, to: s.employeeId })),
    ...below.map((id) => ({ from: id, to: personId })),
    ...(index.decidesFor.get(personId) ?? [])
      .filter((id) => aboveIds.has(id))
      .map((id) => ({ from: id, to: personId })),
  ];
  const steps = new Map(above.length > 1 ? above.map((s, i) => [s.employeeId, i + 1]) : []);
  return toGraph(index, placed, edges, steps);
}

interface SimNode extends SimulationNodeDatum {
  readonly id: string;
}

/** Same input, same picture: d3-force starts every node on a fixed spiral and is run to rest here. */
function settle(ids: readonly string[], edges: readonly Edge[], index: ApproverMapIndex): Placed[] {
  const nodes: SimNode[] = ids.map((id) => ({ id }));
  const links: SimulationLinkDatum<SimNode>[] = edges
    .filter((e) => e.from !== e.to)
    .map((e) => ({ source: e.from, target: e.to }));
  forceSimulation(nodes)
    .force(
      'link',
      forceLink<SimNode, SimulationLinkDatum<SimNode>>(links)
        .id((n) => n.id)
        .distance(150),
    )
    .force('charge', forceManyBody<SimNode>().strength(-420))
    .force(
      'collide',
      forceCollide<SimNode>((n) => (index.decidesFor.has(n.id) ? 88 : 78)).iterations(3),
    )
    .force('x', forceX<SimNode>(0).strength(0.05))
    .force('y', forceY<SimNode>(0).strength(0.09))
    .stop()
    .tick(300);
  return nodes.map((n) => ({ id: n.id, x: n.x ?? 0, y: n.y ?? 0 }));
}

function toGraph(
  index: ApproverMapIndex,
  placed: readonly Placed[],
  edges: readonly Edge[],
  steps: ReadonlyMap<string, number>,
): ApproverMapGraph {
  const known = placed.filter((p) => index.people.has(p.id));
  if (!known.length) return { nodes: [], links: [], width: 0, height: 0 };
  const left = Math.min(...known.map((p) => p.x));
  const top = Math.min(...known.map((p) => p.y));
  const at = new Map(
    known.map((p) => [p.id, { x: Math.round(p.x - left), y: Math.round(p.y - top) }]),
  );
  const problemIds = new Set(index.problems.flatMap((p) => p.employeeIds));
  const extraIds = new Set(index.alsoHasPermission.map((p) => p.employeeId));
  const nodes = known.flatMap(({ id }): ApproverMapNode[] => {
    const person = index.people.get(id);
    const spot = at.get(id);
    if (!person || !spot) return [];
    return [
      {
        person,
        ...spot,
        decidesForCount: index.decidesFor.get(id)?.length ?? 0,
        step: steps.get(id) ?? null,
        hasProblem: problemIds.has(id),
        isExtra: extraIds.has(id),
      },
    ];
  });
  const keys = new Set(edges.map((e) => `${e.from}>${e.to}`));
  const links = edges.flatMap((e): ApproverMapLink[] => {
    const from = at.get(e.from);
    const to = at.get(e.to);
    if (!from || !to) return [];
    const bend = keys.has(`${e.to}>${e.from}`) ? 26 : 0;
    return [{ key: `${e.from}>${e.to}`, path: linkPath(from, to, bend) }];
  });
  return {
    nodes,
    links,
    width: Math.max(...nodes.map((n) => n.x)) + NODE_WIDTH,
    height: Math.max(...nodes.map((n) => n.y)) + NODE_HEIGHT,
  };
}

/** How far a line in this direction keeps from the middle of the photo: clear of the photo, and of the name below it. */
function clearance(ux: number, uy: number): number {
  const photo = PHOTO_RADIUS + 5;
  if (uy <= 0) return photo;
  return Math.max(photo, Math.min(66 / uy, 56 / Math.max(Math.abs(ux), 0.01)));
}

/** From photo edge to photo edge; two people who approve each other get one curve each way. */
function linkPath(
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
  bend: number,
): string {
  const ax = from.x + NODE_WIDTH / 2;
  const ay = from.y + PHOTO_CENTER_Y;
  const bx = to.x + NODE_WIDTH / 2;
  const by = to.y + PHOTO_CENTER_Y;
  const length = Math.hypot(bx - ax, by - ay) || 1;
  const ux = (bx - ax) / length;
  const uy = (by - ay) / length;
  const out = clearance(ux, uy);
  const into = clearance(-ux, -uy) + 4;
  const r = (n: number) => Math.round(n * 10) / 10;
  const start = `${r(ax + ux * out)} ${r(ay + uy * out)}`;
  const end = `${r(bx - ux * into)} ${r(by - uy * into)}`;
  const mid = `${r((ax + bx) / 2 - uy * bend * 2)} ${r((ay + by) / 2 + ux * bend * 2)}`;
  return bend ? `M ${start} Q ${mid} ${end}` : `M ${start} L ${end}`;
}
