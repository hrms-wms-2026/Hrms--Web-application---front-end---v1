import { requestGoesToText, waitingForText } from './leave-approver-text.util';

const a = (approverName: string, sequenceOrder: number) => ({ approverName, sequenceOrder });
const people = [a('Priya Nair', 2), a('Maya Silva', 1), a('Ravi Perera', 3)];

describe('leave approver text', () => {
  it('says who a pending request waits for', () => {
    expect(waitingForText(people, 'any_one')).toBe(
      'Waiting for Maya Silva, Priya Nair or Ravi Perera',
    );
    expect(waitingForText(people, 'all_must_approve')).toBe(
      'Waiting for Maya Silva, Priya Nair and Ravi Perera',
    );
    expect(waitingForText(people, 'in_order')).toBe('Waiting for Maya Silva');
    expect(waitingForText([a('', 1)], null)).toBe('Waiting for approver 1');
    expect(waitingForText([], 'any_one')).toBe('');
  });

  it('says who a request will go to before it is sent', () => {
    const two = people.slice(0, 2);
    expect(requestGoesToText(two, 'any_one')).toBe(
      'This request will be sent to Maya Silva and Priya Nair for approval. One approval is enough.',
    );
    expect(requestGoesToText(two, 'all_must_approve')).toContain('All of them have to approve.');
    expect(requestGoesToText(two, 'in_order')).toBe(
      'This request will be sent to Maya Silva first, then to Priya Nair.',
    );
    expect(requestGoesToText([people[1]], 'any_one')).toBe(
      'This request will be sent to Maya Silva for approval.',
    );
    expect(requestGoesToText([], undefined)).toContain('your manager');
    expect(requestGoesToText([], 'none')).toBe('This request does not need approval.');
  });
});
