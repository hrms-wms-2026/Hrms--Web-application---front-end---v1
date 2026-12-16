import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { NotificationPreferenceApiService } from './notification-preference-api.service';
import {
  DEFAULT_NOTIFICATION_PREFERENCE,
  NotificationPreference,
} from './notification-preference.model';

interface NotificationPreferenceState {
  readonly preference: NotificationPreference;
}

/** How the signed-in user wants to be alerted. Until it loads (or if it cannot) the defaults apply. */
export const NotificationPreferenceStore = signalStore(
  { providedIn: 'root' },
  withState<NotificationPreferenceState>({ preference: DEFAULT_NOTIFICATION_PREFERENCE }),
  withMethods((store, api = inject(NotificationPreferenceApiService)) => {
    let saved = DEFAULT_NOTIFICATION_PREFERENCE;
    let pendingSaves = 0;
    let saveCount = 0;
    let queue: Promise<unknown> = Promise.resolve();

    return {
      /** False when the saved choice is not known: loading failed, or a newer choice is being saved. */
      async load(): Promise<boolean> {
        const savesBefore = saveCount;
        try {
          const preference = await firstValueFrom(api.getMine());
          // A choice made while this was loading is newer than the answer.
          if (saveCount !== savesBefore || pendingSaves > 0) return false;
          saved = preference;
          patchState(store, { preference });
          return true;
        } catch {
          // Alerts still work with what is known; the next load tries again.
          return false;
        }
      },

      /** Applies a change at once and saves it. Saves run one after another, so the last click wins. */
      save(change: Partial<NotificationPreference>): Promise<boolean> {
        const next = { ...store.preference(), ...change };
        patchState(store, { preference: next });
        pendingSaves++;
        saveCount++;
        const result = queue.then(async () => {
          try {
            saved = await firstValueFrom(api.updateMine(next));
            return true;
          } catch {
            return false;
          } finally {
            pendingSaves--;
            // Only the last save settles the screen: an earlier one must not undo a later click.
            if (pendingSaves === 0) patchState(store, { preference: saved });
          }
        });
        queue = result;
        return result;
      },
    };
  }),
);
