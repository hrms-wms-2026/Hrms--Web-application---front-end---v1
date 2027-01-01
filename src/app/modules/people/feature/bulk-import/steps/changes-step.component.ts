import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { Router } from '@angular/router';
import { toApiError } from '../../../../../core/errors/api-error';
import { ButtonComponent } from '../../../../../shared/ui/button/button.component';
import { EmptyStateComponent } from '../../../../../shared/ui/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../../../../shared/ui/error-state/error-state.component';
import { IconComponent } from '../../../../../shared/ui/icon/icon.component';
import { LoaderComponent } from '../../../../../shared/ui/loader/loader.component';
import { loadResource } from '../../../../../shared/utils/load-resource';
import { BulkImportApiService } from '../../../data-access/bulk-import-api.service';
import {
  ImportChoice,
  ImportDecision,
  ImportDifferencePerson,
  plural,
  recordSubtitle,
} from '../../../models/bulk-import.model';
import { BulkImportRunStore } from '../../../state/bulk-import-run.store';
import {
  DifferenceChoices,
  DifferenceTableComponent,
  choiceSummary,
  carriedChoices,
} from '../../../ui/bulk-import/difference-table.component';
import { ImportPageComponent } from '../../../ui/bulk-import/import-page.component';
import {
  ImportIdentityComponent,
  ImportNoticeComponent,
} from '../../../ui/bulk-import/import-parts.component';

/** What a corrected file would change about people who already work here. Nothing is replaced without a choice. */
@Component({
  selector: 'app-changes-step',
  standalone: true,
  imports: [
    ButtonComponent,
    DifferenceTableComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    IconComponent,
    ImportIdentityComponent,
    ImportNoticeComponent,
    ImportPageComponent,
    LoaderComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-import-page
      icon="refresh"
      heading="Review existing employee changes"
      subtitle="Choose which uploaded values replace current system data."
      step="validate"
      [run]="store.run()"
      [footer]="true"
    >
      <ng-container importActions>
        @if (people().length) {
          <app-button variant="secondary" (pressed)="keepEverything()"
            >Keep all system values</app-button
          >
        }
      </ng-container>

      @if (people().length) {
        <div class="split">
          <section class="card people" aria-label="Existing employees">
            <h2>Existing employees ({{ people().length }})</h2>
            @for (person of people(); track person.record.id) {
              <button
                type="button"
                [class.on]="person.record.id === current()?.record?.id"
                [attr.aria-pressed]="person.record.id === current()?.record?.id"
                (click)="selected.set(person.record.id)"
              >
                <app-import-identity
                  [name]="person.record.name || 'Unnamed employee'"
                  [detail]="person.record.employeeNumber || ''"
                />
                @if (isDone(person)) {
                  <app-icon class="ok" name="check" [size]="16" />
                } @else {
                  <span class="tag tag--warning">{{
                    plural(person.differences.length, 'field')
                  }}</span>
                }
              </button>
            }
          </section>
          @if (current(); as person) {
            <div class="detail">
              <div class="toolbar">
                <app-import-identity
                  [name]="person.record.name || 'Unnamed employee'"
                  [detail]="subtitle()"
                />
                <span class="spacer"></span>
                <app-button
                  variant="secondary"
                  size="sm"
                  (pressed)="chooseAll(person, 'keep_current')"
                  >Keep all</app-button
                >
                <app-button
                  variant="secondary"
                  size="sm"
                  (pressed)="chooseAll(person, 'apply_proposal')"
                  >Use all file values</app-button
                >
              </div>
              <app-difference-table
                [group]="person.record.id"
                [differences]="person.differences"
                [choices]="choicesOf(person.record.id)"
                (chosen)="choose(person.record.id, $event.fieldKey, $event.choice)"
              />
              <span class="hint">{{ summary() }}</span>
              <app-import-notice
                >Empty cells in the file never erase what is stored.</app-import-notice
              >
            </div>
          }
        </div>
        @if (error()) {
          <app-import-notice tone="danger">{{ error() }}</app-import-notice>
        }
      } @else if (list.error()) {
        <app-error-state [message]="loadError()" [retryable]="true" (retry)="list.reload()" />
      } @else if (loaded()) {
        <app-empty-state
          title="No changes to review"
          description="The file matches what is stored for every existing employee."
        />
      } @else {
        <app-loader label="Loading changes" />
      }

      <ng-container importFooter>
        <button type="button" class="link-btn" (click)="go('validate')">
          <app-icon name="chevron-left" [size]="15" />Back
        </button>
        <span class="hint"
          >{{ doneCount() }} of {{ plural(people().length, 'employee') }} reviewed</span
        >
        <span class="spacer"></span>
        <app-button
          data-testid="save-decisions"
          [disabled]="!loaded() || doneCount() < people().length"
          [loading]="store.busy()"
          (pressed)="save()"
        >
          <span class="with-icon"
            >Save decisions & review<app-icon name="arrow-right" [size]="15"
          /></span>
        </app-button>
      </ng-container>
    </app-import-page>
  `,
  styleUrl: '../../../ui/bulk-import/bulk-import.css',
  styles: `
    .split {
      display: grid;
      grid-template-columns: 18rem minmax(0, 1fr);
      align-items: start;
      gap: 1rem;
    }
    .people {
      display: flex;
      max-height: 32rem;
      flex-direction: column;
      gap: 0.35rem;
      overflow-y: auto;
    }
    .people h2 {
      margin-bottom: 0.35rem;
    }
    .people button {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 0.5rem 0.55rem;
      border: 1px solid transparent;
      border-radius: 8px;
      background: transparent;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .people button:hover {
      background: var(--color-surface-secondary);
    }
    .people button:focus-visible {
      outline: 2px solid var(--color-focus-ring);
    }
    .people button.on {
      border-color: var(--color-accent);
      background: var(--color-accent-subtle);
    }
    .detail {
      display: flex;
      min-width: 0;
      flex-direction: column;
      gap: 0.85rem;
    }
    @media (max-width: 1100px) {
      .split {
        grid-template-columns: minmax(0, 1fr);
      }
    }
  `,
})
export class ChangesStepComponent {
  private readonly api = inject(BulkImportApiService);
  private readonly router = inject(Router);
  protected readonly store = inject(BulkImportRunStore);

  protected readonly plural = plural;
  protected readonly selected = signal('');
  protected readonly error = signal('');
  /** Choices by person, starting from what was decided before. */
  protected readonly choices = signal<Readonly<Record<string, DifferenceChoices | undefined>>>({});
  protected readonly list = loadResource({
    params: () => {
      const run = this.store.run();
      return run ? { id: run.id, change: this.store.changes() } : undefined;
    },
    stream: ({ params }) => this.api.differences(params.id),
  });
  private readonly latest = signal<readonly ImportDifferencePerson[] | null>(null);
  protected readonly loaded = computed(() => this.latest() !== null);
  protected readonly people = computed(() => this.latest() ?? []);
  protected readonly current = computed(
    () => this.people().find((p) => p.record.id === this.selected()) ?? this.people().at(0) ?? null,
  );
  protected readonly subtitle = computed(() => {
    const person = this.current();
    return person ? recordSubtitle(person.record) : '';
  });
  protected readonly summary = computed(() => {
    const person = this.current();
    return person ? choiceSummary(person.differences, this.choicesOf(person.record.id)) : '';
  });
  protected readonly doneCount = computed(() => this.people().filter((p) => this.isDone(p)).length);
  protected readonly loadError = computed(
    () => toApiError(this.list.error(), 'The changes could not be loaded.').message,
  );

  constructor() {
    effect(() => {
      if (!this.list.hasValue()) return;
      const people = this.list.value();
      const before = new Map(untracked(this.people).map((p) => [p.record.id, p.differences]));
      const mine = untracked(this.choices);
      this.latest.set(people);
      this.choices.set(
        Object.fromEntries(
          people.map((p) => [
            p.record.id,
            carriedChoices(before.get(p.record.id) ?? [], p.differences, mine[p.record.id] ?? {}),
          ]),
        ),
      );
    });
  }

  protected choicesOf(recordId: string): DifferenceChoices {
    return this.choices()[recordId] ?? {};
  }

  protected isDone(person: ImportDifferencePerson): boolean {
    const choices = this.choicesOf(person.record.id);
    return person.differences.every((d) => !d.canApply || choices[d.fieldKey]);
  }

  protected choose(recordId: string, fieldKey: string, choice: ImportChoice): void {
    this.choices.update((all) => ({
      ...all,
      [recordId]: { ...all[recordId], [fieldKey]: choice },
    }));
  }

  protected chooseAll(person: ImportDifferencePerson, choice: ImportChoice): void {
    this.choices.update((all) => ({ ...all, [person.record.id]: everyField(person, choice) }));
  }

  protected keepEverything(): void {
    this.choices.set(
      Object.fromEntries(this.people().map((p) => [p.record.id, everyField(p, 'keep_current')])),
    );
  }

  protected async save(): Promise<void> {
    if (this.store.busy()) return;
    this.error.set('');
    const decisions = this.people().flatMap((person) =>
      person.differences.flatMap((d): ImportDecision[] => {
        const choice = this.choicesOf(person.record.id)[d.fieldKey];
        return d.canApply && choice
          ? [{ recordId: person.record.id, fieldKey: d.fieldKey, choice }]
          : [];
      }),
    );
    if (decisions.length) {
      const outcome = await this.store.attempt((id, version) =>
        this.api.decide(id, decisions, version),
      );
      if (!outcome.ok) {
        this.error.set(outcome.error);
        return;
      }
    }
    this.go('hierarchy');
  }

  protected go(step: string): void {
    void this.router.navigate(['/settings/bulk-onboarding', this.store.run()!.id, step]);
  }
}

function everyField(person: ImportDifferencePerson, choice: ImportChoice): DifferenceChoices {
  return Object.fromEntries(
    person.differences.filter((d) => d.canApply).map((d) => [d.fieldKey, choice]),
  );
}
