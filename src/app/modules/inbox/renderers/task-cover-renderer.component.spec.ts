import { Component, input, output } from '@angular/core';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { TaskFormModalComponent } from '../../work/ui/task-form-modal/task-form-modal.component';
import { TaskCoverRendererComponent } from './task-cover-renderer.component';

@Component({ selector: 'app-task-form-modal', standalone: true, template: '' })
class TaskFormModalStub {
  open = input(false);
  mode = input('');
  coverOnly = input(false);
  projectId = input('');
  taskId = input('');
  closed = output<void>();
}

describe('TaskCoverRendererComponent', () => {
  async function render(canOpen: boolean) {
    TestBed.configureTestingModule({ deferBlockBehavior: DeferBlockBehavior.Manual });
    TestBed.overrideComponent(TaskCoverRendererComponent, {
      remove: { imports: [TaskFormModalComponent] },
      add: { imports: [TaskFormModalStub] },
    });
    await TestBed.compileComponents();
    const fixture = TestBed.createComponent(TaskCoverRendererComponent);
    fixture.componentRef.setInput('extra', {
      fromDate: '2027-01-05',
      toDate: '2027-01-07',
      tasks: [
        {
          taskId: 't1',
          title: 'Report',
          projectId: 'p1',
          projectName: 'Site',
          dueDate: '2027-01-06',
          canOpen,
        },
      ],
    });
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  it('shows the days and the tasks, which stay closed until the cover is on', async () => {
    const { el } = await render(false);
    expect(el.querySelector('[data-testid="cover-days"]')!.textContent).toContain('5 Jan – 7 Jan');
    expect(el.querySelector('[data-testid="cover-task"]')!.textContent).toContain('Report · Site');
    expect(el.querySelector('[data-testid="cover-open-task"]')).toBeNull();
  });

  it('opens a task in the cover popup while the cover is on', async () => {
    const { fixture, el } = await render(true);
    el.querySelector<HTMLElement>('[data-testid="cover-open-task"]')!.click();
    fixture.detectChanges();
    const [lazy] = await fixture.getDeferBlocks();
    await lazy.render(DeferBlockState.Complete);
    const popup = fixture.debugElement.query(
      (d) => d.componentInstance instanceof TaskFormModalStub,
    ).componentInstance as TaskFormModalStub;
    expect([popup.open(), popup.coverOnly(), popup.projectId(), popup.taskId()]).toEqual([
      true,
      true,
      'p1',
      't1',
    ]);
    popup.closed.emit();
    fixture.detectChanges();
    expect(el.querySelector('app-task-form-modal')).toBeNull();
  });
});
