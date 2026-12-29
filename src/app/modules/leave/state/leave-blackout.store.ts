import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { toSafeErrorMessage } from '../../../core/services/error-handler.service';
import { ApiError, toApiError } from '../../../core/errors/api-error';
import { LeaveBlackoutApiService } from '../data-access/leave-blackout-api.service';
import {
  LeaveBlackoutCalendarItem,
  LeaveBlackoutImpactResponse,
  LeaveBlackoutResponse,
  LeaveBlackoutStatusFilter,
  SaveLeaveBlackoutRequest
} from '../models/leave-blackout.model';

export interface LeaveBlackoutState {
  readonly items: readonly LeaveBlackoutResponse[];
  readonly status: LeaveBlackoutStatusFilter;
  readonly loading: boolean;
  readonly loaded: boolean;
  readonly loadError: string | null;
  readonly saving: boolean;
  readonly actionError: string | null;
  readonly actionApiError: ApiError | null;
  readonly checkingImpact: boolean;
  /** Blackouts for the signed-in employee (New Request date picker). */
  readonly calendar: readonly LeaveBlackoutCalendarItem[];
}

const initialState: LeaveBlackoutState = {
  items: [],
  status: 'active',
  loading: false,
  loaded: false,
  loadError: null,
  saving: false,
  actionError: null,
  actionApiError: null,
  checkingImpact: false,
  calendar: []
};

/** YYYY-MM-DD of a local date. */
function isoDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Every YYYY-MM-DD from start to end (inclusive), parsed as local calendar days. */
export function blackoutDays(startDate: string, endDate: string): string[] {
  const days: string[] = [];
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const cursor = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  for (let guard = 0; cursor <= end && guard < 400; guard++) {
    days.push(isoDay(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export const LeaveBlackoutStore = signalStore(
  { providedIn: 'root' },
  withState<LeaveBlackoutState>(initialState),
  withComputed(({ items }) => ({
    activeCount: computed(() => items().filter((b) => b.isActive).length),
    /** Active blackouts that have not ended yet (today included). */
    upcomingCount: computed(() => {
      const today = isoDay(new Date());
      return items().filter((b) => b.isActive && b.endDate >= today).length;
    })
  })),
  withMethods((store, api = inject(LeaveBlackoutApiService)) => ({
    clearSaveError(): void {
      patchState(store, { actionError: null, actionApiError: null });
    },

    async load(status: LeaveBlackoutStatusFilter = store.status()): Promise<void> {
      patchState(store, { loading: true, loadError: null, status });
      try {
        const items = await firstValueFrom(api.list(status));
        patchState(store, { items, loading: false, loaded: true });
      } catch (err) {
        patchState(store, { loading: false, loadError: toSafeErrorMessage(err, 'Failed to load blackout days.') });
      }
    },

    /** DEC-131: how many approved / pending requests the blackout would overlap. Null when the check failed. */
    async checkImpact(payload: SaveLeaveBlackoutRequest): Promise<LeaveBlackoutImpactResponse | null> {
      patchState(store, { checkingImpact: true, actionError: null, actionApiError: null });
      try {
        const impact = await firstValueFrom(api.impact(payload));
        patchState(store, { checkingImpact: false });
        return impact;
      } catch (err) {
        const apiError = toApiError(err, 'Could not check which requests overlap these dates.');
        patchState(store, { checkingImpact: false, actionError: apiError.message, actionApiError: apiError });
        return null;
      }
    },

    async save(id: string | null, payload: SaveLeaveBlackoutRequest): Promise<boolean> {
      patchState(store, { saving: true, actionError: null, actionApiError: null });
      try {
        await firstValueFrom(id ? api.update(id, payload) : api.create(payload));
        patchState(store, { saving: false });
        await this.load();
        return true;
      } catch (err) {
        const apiError = toApiError(err, 'Failed to save the blackout.');
        patchState(store, { saving: false, actionError: apiError.message, actionApiError: apiError });
        return false;
      }
    },

    async deactivate(id: string): Promise<boolean> {
      patchState(store, { saving: true, actionError: null });
      try {
        await firstValueFrom(api.deactivate(id));
        patchState(store, { saving: false });
        await this.load();
        return true;
      } catch (err) {
        patchState(store, { saving: false, actionError: toSafeErrorMessage(err, 'Failed to deactivate the blackout.') });
        return false;
      }
    },

    /** Loads the signed-in employee's blackouts from today for a year. A failure just leaves no marks. */
    async loadCalendar(): Promise<void> {
      const from = new Date();
      const to = new Date(from.getFullYear() + 1, from.getMonth(), from.getDate() - 1);
      try {
        const calendar = await firstValueFrom(api.calendar(isoDay(from), isoDay(to)));
        patchState(store, { calendar });
      } catch {
        patchState(store, { calendar: [] });
      }
    }
  }))
);
