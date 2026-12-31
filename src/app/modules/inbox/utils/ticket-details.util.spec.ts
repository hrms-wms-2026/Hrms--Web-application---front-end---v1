import { InboxItemDetailDto } from '../models/inbox.dto';
import { ticketSections } from './ticket-details.util';

describe('ticketSections for time off', () => {
  const detail = (facts: InboxItemDetailDto['facts']) =>
    ({
      item: { source: 'leave', kind: 'request', createdAt: '2026-12-29T06:00:00Z' },
      steps: [],
      changeSet: [],
      facts,
    }) as unknown as InboxItemDetailDto;

  it('shows who was told, so the person who is away can see it', () => {
    const rows = ticketSections(
      detail([{ label: 'People told', value: 'Maya Silva, Priya Rao' }]),
    ).rows;
    expect(rows.find((r) => r.key === 'people_told')?.value).toBe('Maya Silva, Priya Rao');
  });

  it('shows the task cover, with what still needs attention in amber', () => {
    const rows = ticketSections(
      detail([
        { label: 'Task cover', value: 'Nimal, 1 task: accepted' },
        { label: 'Is covering', value: 'Arjun, 2 tasks on 7 Jan. No replacement' },
      ]),
    ).rows.filter((r) => r.key.startsWith('task_cover'));
    expect(rows.map((r) => [r.label, r.value, r.tone])).toEqual([
      ['Task cover', 'Nimal, 1 task: accepted', undefined],
      ['Is covering', 'Arjun, 2 tasks on 7 Jan. No replacement', 'warning'],
    ]);
  });

  it('has no such row when nobody was told', () => {
    expect(ticketSections(detail(null)).rows.some((r) => r.key === 'people_told')).toBe(false);
  });
});
