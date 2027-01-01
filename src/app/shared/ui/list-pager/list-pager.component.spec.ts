import { TestBed } from '@angular/core/testing';
import { ListPagerComponent } from './list-pager.component';

function create(page: number, total: number) {
  const fixture = TestBed.createComponent(ListPagerComponent);
  for (const [key, value] of Object.entries({ page, total, pageSize: 10, noun: 'people' }))
    fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement };
}

describe('ListPagerComponent', () => {
  it('shows nothing for an empty list and no page buttons for a single page', () => {
    expect(create(1, 0).host.querySelector('nav')).toBeNull();
    const { host } = create(1, 7);
    expect(host.textContent).toContain('Showing all 7 people');
    expect(host.querySelector('button')).toBeNull();
  });

  it('shows the range and five pages around the current one', () => {
    const { host } = create(9, 95);
    expect(host.textContent).toContain('Showing 81–90 of 95 people');
    const labels = [...host.querySelectorAll('button')].map((b) => b.textContent.trim());
    expect(labels).toEqual(['‹', '6', '7', '8', '9', '10', '›']);
    expect(host.querySelector('[aria-current="page"]')?.textContent.trim()).toBe('9');
  });

  it('asks for the next page and stops at the last', () => {
    const { fixture, host } = create(1, 15);
    const asked: number[] = [];
    fixture.componentInstance.pageChanged.subscribe((n) => asked.push(n));
    host.querySelector<HTMLButtonElement>('[aria-label="Next page"]')!.click();
    expect(asked).toEqual([2]);
    expect(
      create(2, 15).host.querySelector<HTMLButtonElement>('[aria-label="Next page"]')!.disabled,
    ).toBe(true);
  });
});
