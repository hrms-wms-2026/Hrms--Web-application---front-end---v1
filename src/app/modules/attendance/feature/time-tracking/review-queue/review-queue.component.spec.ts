import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { InboxApiService } from '../../../../inbox/data-access/inbox-api.service';
import { AttendanceReviewQueueComponent } from './review-queue.component';

describe('AttendanceReviewQueueComponent', () => {
  const item = {
    source: 'attendance',
    kind: 'correction',
    id: 'r1',
    subtitle: 'Clock out · 23 Dec 2026',
    requestedBy: { id: 'e1', name: 'Nimal Perera' },
    createdAt: '2026-12-23T10:00:00Z',
  };
  const list = vi.fn();
  let fixture: ComponentFixture<AttendanceReviewQueueComponent>;

  async function render(): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: InboxApiService, useValue: { list } }],
    });
    fixture = TestBed.createComponent(AttendanceReviewQueueComponent);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }
  const button = (el: HTMLElement, text: string): HTMLButtonElement =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;

  beforeEach(() => list.mockReset());

  it('lists the requests waiting for the viewer and opens one in the Inbox', async () => {
    list.mockReturnValue(of({ items: [item], total: 1, page: 1, pageSize: 5 }));
    const el = await render();
    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({
        source: ['attendance'],
        category: ['request'],
        status: ['pending'],
        direction: ['received'],
      }),
    );
    const row = el.querySelector<HTMLElement>('[data-testid="review-request-r1"]')!;
    expect(row.textContent).toContain('Nimal Perera');
    expect(row.textContent).toContain('Attendance correction');
    expect(row.textContent).toContain('Clock out · 23 Dec 2026');
    expect(row.querySelector('a')?.getAttribute('href')).toBe('/inbox/attendance/correction/r1');
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    row.click();
    expect(navigate).toHaveBeenCalledWith(['/inbox', 'attendance', 'correction', 'r1']);
  });

  it('pages through a longer queue', async () => {
    list.mockReturnValue(of({ items: [item], total: 6, page: 1, pageSize: 5 }));
    const el = await render();
    expect(el.querySelector('[data-testid="review-count"]')?.textContent).toBe('6 waiting');
    button(el, 'Next').click();
    await fixture.whenStable();
    expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });

  it('says so when nothing is waiting', async () => {
    list.mockReturnValue(of({ items: [], total: 0, page: 1, pageSize: 5 }));
    expect((await render()).textContent).toContain('No attendance requests are waiting for you.');
  });

  it('offers to try again when loading fails', async () => {
    list.mockReturnValue(throwError(() => new Error('down')));
    const el = await render();
    list.mockReturnValue(of({ items: [item], total: 1, page: 1, pageSize: 5 }));
    button(el, 'Try again').click();
    await fixture.whenStable();
    expect(el.textContent).toContain('Nimal Perera');
  });
});
