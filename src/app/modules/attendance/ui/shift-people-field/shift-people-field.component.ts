import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { ButtonComponent } from '../../../../shared/ui/button/button.component';
import { ShiftPeople } from '../../models/shift.model';
import { countText } from '../../utils/shift.util';

const CHIPS_SHOWN = 8;
const PEOPLE_SHOWN = 100;

/** The chips of the chosen people. The list itself is ShiftPeoplePickerComponent, which the host places. */
@Component({
  selector: 'app-shift-people-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <span class="field-label" id="shift-people-label">People or department</span>
    <div class="field" [class.field--open]="open()">
      @for (person of chips(); track person.id) {
        <span class="chip" [title]="person.name">
          {{ person.label }}
          <button
            type="button"
            [attr.aria-label]="'Remove ' + person.name"
            (click)="removed.emit(person.id)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </span>
      }
      @if (hiddenCount()) {
        <span class="chip">+{{ hiddenCount() }} more</span>
      }
      <button
        type="button"
        class="field__toggle"
        data-testid="people-toggle"
        aria-labelledby="shift-people-label"
        [attr.aria-expanded]="open()"
        (click)="toggled.emit()"
      >
        <span>{{ chips().length ? '' : 'Choose people or a department' }}</span>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
    </div>
  `,
  styleUrl: './shift-people-field.component.css',
})
export class ShiftPeopleFieldComponent {
  readonly people = input.required<ShiftPeople | null>();
  readonly selected = input.required<ReadonlySet<string>>();
  readonly open = input(false);
  readonly toggled = output<void>();
  readonly removed = output<string>();

  private readonly chosen = computed(() =>
    (this.people()?.people ?? []).filter((person) => this.selected().has(person.id)),
  );
  /** First names, or the full name where two chosen people share one. */
  protected readonly chips = computed(() => {
    const shown = this.chosen().slice(0, CHIPS_SHOWN);
    const first = (name: string): string => name.split(' ')[0];
    const names = this.chosen().map((person) => first(person.name));
    return shown.map((person) => {
      const label = first(person.name);
      const shared = names.filter((name) => name === label).length > 1;
      return { id: person.id, name: person.name, label: shared ? person.name : label };
    });
  });
  protected readonly hiddenCount = computed(() => Math.max(0, this.chosen().length - CHIPS_SHOWN));
}

/** Departments and people with checkboxes. A department ticks everyone who is in it now. */
@Component({
  selector: 'app-shift-people-picker',
  standalone: true,
  imports: [ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="picker" role="group" aria-label="Choose people">
      <input
        type="search"
        class="picker__search"
        placeholder="Search people or departments"
        aria-label="Search people or departments"
        [value]="search()"
        (input)="search.set($any($event.target).value)"
      />
      <div class="picker__columns">
        <div class="picker__departments">
          <h4>Departments</h4>
          <div class="picker__list">
            @for (department of departments(); track department.id) {
              <label>
                <input
                  type="checkbox"
                  data-testid="pick-department"
                  [checked]="department.all"
                  [indeterminate]="department.some"
                  (change)="setMany(department.memberIds, $any($event.target).checked)"
                />
                <span>{{ department.name }}</span>
                <small>{{ count(department.memberIds.length, 'employee') }}</small>
              </label>
            } @empty {
              <p>No matching departments</p>
            }
          </div>
          <p>Selects current department members only.</p>
        </div>
        <div class="picker__people">
          <h4>People</h4>
          <div class="picker__list picker__list--two">
            @for (person of matches().slice(0, shown); track person.id) {
              <label>
                <input
                  type="checkbox"
                  data-testid="pick-person"
                  [checked]="selected().has(person.id)"
                  (change)="setMany([person.id], $any($event.target).checked)"
                />
                <span [title]="person.name + ' · ' + person.employeeNumber">{{ person.name }}</span>
              </label>
            } @empty {
              <p>No matching people</p>
            }
          </div>
          @if (matches().length > shown) {
            <p>Showing {{ shown }} of {{ matches().length }}. Search to find someone else.</p>
          }
        </div>
      </div>
      <div class="picker__done">
        <app-button size="sm" data-testid="people-done" (pressed)="done.emit()">Done</app-button>
      </div>
    </div>
  `,
  styleUrl: './shift-people-field.component.css',
})
export class ShiftPeoplePickerComponent {
  readonly people = input.required<ShiftPeople>();
  readonly selected = input.required<ReadonlySet<string>>();
  readonly selectedChange = output<ReadonlySet<string>>();
  readonly done = output<void>();

  protected readonly shown = PEOPLE_SHOWN;
  protected readonly search = signal('');
  protected readonly count = countText;
  private readonly term = computed(() => this.search().trim().toLowerCase());

  protected readonly matches = computed(() =>
    this.people().people.filter((person) =>
      `${person.name} ${person.employeeNumber} ${person.department ?? ''}`
        .toLowerCase()
        .includes(this.term()),
    ),
  );
  protected readonly departments = computed(() =>
    this.people()
      .departments.filter((d) => d.name.toLowerCase().includes(this.term()))
      .map((department) => {
        const memberIds = this.people()
          .people.filter((person) => person.departmentId === department.id)
          .map((person) => person.id);
        const picked = memberIds.filter((id) => this.selected().has(id)).length;
        const all = picked > 0 && picked === memberIds.length;
        return { ...department, memberIds, all, some: picked > 0 && !all };
      })
      .filter((department) => department.memberIds.length > 0),
  );

  protected setMany(ids: readonly string[], on: boolean): void {
    const next = new Set(this.selected());
    for (const id of ids) {
      if (on) next.add(id);
      else next.delete(id);
    }
    this.selectedChange.emit(next);
  }
}
