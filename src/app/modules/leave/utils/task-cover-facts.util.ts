/** One line about task cover, written by the backend's TaskCoverService.DescribeAsync. */
export interface TaskCoverFact {
  label: string;
  value: string;
}

/** The labels the backend uses, in reading order. True means whoever decides should look at it first. */
const LABELS: Readonly<Record<string, boolean>> = {
  'Task cover': false,
  'No cover yet': true,
  'Is covering': true,
  'Why no cover': false,
};

export function isTaskCoverFact(fact: TaskCoverFact): boolean {
  return fact.label in LABELS;
}

export function isTaskCoverWarning(fact: TaskCoverFact): boolean {
  return LABELS[fact.label] === true;
}
