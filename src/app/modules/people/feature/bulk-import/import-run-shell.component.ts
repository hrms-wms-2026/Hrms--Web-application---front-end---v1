import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterOutlet } from '@angular/router';
import { ErrorStateComponent } from '../../../../shared/ui/error-state/error-state.component';
import { LoaderComponent } from '../../../../shared/ui/loader/loader.component';
import { BulkImportRunStore } from '../../state/bulk-import-run.store';

/** Loads one import for all of its screens, so they can count on it being there. */
@Component({
  selector: 'app-import-run-shell',
  standalone: true,
  imports: [ErrorStateComponent, LoaderComponent, RouterOutlet],
  providers: [BulkImportRunStore],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (loaded()) {
      <router-outlet />
    } @else if (store.loadError(); as message) {
      <app-error-state [message]="message" [retryable]="true" (retry)="store.reload()" />
    } @else {
      <app-loader label="Loading import" />
    }
  `,
  styles: `
    :host {
      display: flex;
      min-height: 100%;
      flex-direction: column;
    }
    /* The step fills the page, so that its footer stays at the bottom when there is little to show. */
    :host ::ng-deep > router-outlet + * {
      display: flex;
      flex: 1;
      flex-direction: column;
    }
    :host ::ng-deep > router-outlet + * > app-import-page {
      flex: 1;
    }
  `,
})
export class ImportRunShellComponent {
  protected readonly store = inject(BulkImportRunStore);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap);
  protected readonly loaded = computed(() => this.store.run() !== null);

  constructor() {
    effect(() => {
      const runId = this.params()?.get('runId');
      if (runId) void this.store.open(runId);
    });
  }
}
