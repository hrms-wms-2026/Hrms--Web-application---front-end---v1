import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { Observable, firstValueFrom, tap } from 'rxjs';
import { NotificationService } from '../../../core/services/notification.service';
import { PlannerApiService } from '../../work/planner/data-access/planner-api.service';
import {
  PlannerFocusResponse,
  PlannerRangeDay,
  PlannerRangeResponse,
} from '../../work/planner/models/planner.models';
import { PlannerAvailabilityService } from '../../work/planner/state/planner-availability.service';
import { plannerErrorMessage } from '../../work/planner/utils/planner-error-messages';
import { PendingMove, withMoves } from '../utils/planner-moves.util';

interface PlannerLayerState {
  /** The planner is on and its reads answered; while false the page is the plain calendar. */
  readonly active: boolean;
  readonly range: PlannerRangeResponse | null;
  readonly focus: PlannerFocusResponse | null;
  /** Moves not yet saved, by block: shown at once, dropped (so the block goes back) when the save is refused. */
  readonly pendingMoves: Readonly<Record<string, PendingMove>>;
  readonly saving: boolean;
  readonly error: string | null;
  readonly from: string | null;
  readonly to: string | null;
}

function errorCode(err: unknown): string | undefined {
  return err instanceof HttpErrorResponse ? err.error?.code : undefined;
}

/**
 * The planner layer of the calendar page (2026-10-27 Planner = Calendar design): the visible days' blocks and work windows
 * and the Focus list. It stays empty unless the planner is on, so the page falls back to the plain calendar.
 */
export const PlannerLayerStore = signalStore(
  withState<PlannerLayerState>({
    active: false,
    range: null,
    focus: null,
    pendingMoves: {},
    saving: false,
    error: null,
    from: null,
    to: null,
  }),
  withComputed((store) => ({
    dayByDate: computed<ReadonlyMap<string, PlannerRangeDay>>(
      () =>
        new Map(
          (withMoves(store.range(), store.pendingMoves())?.days ?? []).map((d) => [d.date, d]),
        ),
    ),
    focusCount: computed(() => (store.focus()?.groups ?? []).reduce((sum, g) => sum + g.count, 0)),
  })),
  withMethods(
    (
      store,
      api = inject(PlannerApiService),
      availability = inject(PlannerAvailabilityService),
      notify = inject(NotificationService),
    ) => {
      // Only the newest load may land: paging quickly, or a write's refetch racing a navigation, must not leave another
      // range on screen.
      let latest = 0;

      async function load(from: string, to: string): Promise<void> {
        const mine = ++latest;
        patchState(store, { from, to });
        if (availability.state() !== 'on') {
          patchState(store, { active: false });
          return;
        }
        try {
          const [range, focus] = await Promise.all([
            firstValueFrom(api.getRange(from, to)),
            firstValueFrom(api.getFocus()),
          ]);
          if (mine !== latest) return;
          patchState(store, { active: true, range, focus, error: null });
        } catch (err) {
          if (mine !== latest) return;
          if (errorCode(err) === 'planner_disabled') {
            availability.markAvailable(false);
            patchState(store, { active: false, range: null, focus: null });
            return;
          }
          // The planner is on and this read failed (the API restarting, say): stay the Planner and say so, not a plain calendar.
          patchState(store, { active: true, error: plannerErrorMessage(errorCode(err)) });
        }
      }

      /** quiet: the caller shows the refusal itself (the store still keeps it in `error`). */
      async function write(call: Observable<unknown>, quiet = false): Promise<boolean> {
        patchState(store, { saving: true, error: null });
        try {
          await firstValueFrom(call);
          patchState(store, { saving: false });
          const { from, to } = { from: store.from(), to: store.to() };
          if (from && to) await load(from, to);
          return true;
        } catch (err) {
          const message = plannerErrorMessage(errorCode(err));
          patchState(store, { saving: false, error: message });
          if (!quiet) notify.error(message);
          return false;
        }
      }

      let lastWrite: Promise<unknown> | null = null;

      /** Block changes run one after another, so two quick moves can't be saved in the wrong order. */
      function inTurn(job: () => Promise<boolean>): Promise<boolean> {
        const run = lastWrite ? lastWrite.then(job) : job();
        lastWrite = run;
        void run.then(() => {
          if (lastWrite === run) lastWrite = null;
        });
        return run;
      }

      async function moveBlock(blockId: string, startAt: string, endAt: string): Promise<boolean> {
        const move: PendingMove = { startAt, endAt };
        patchState(store, (s) => ({ pendingMoves: { ...s.pendingMoves, [blockId]: move } }));
        const saved = await inTurn(() =>
          write(
            api
              .moveBlock(blockId, { startAt, endAt })
              // Saved: keep it in the range too, so it stays put even if the reload that follows fails.
              .pipe(
                tap(() =>
                  patchState(store, (s) => ({ range: withMoves(s.range, { [blockId]: move }) })),
                ),
              ),
          ),
        );
        // A newer move of the same block has replaced this one; leave that in place.
        if (store.pendingMoves()[blockId] === move) {
          patchState(store, (s) => ({
            pendingMoves: Object.fromEntries(
              Object.entries(s.pendingMoves).filter(([id]) => id !== blockId),
            ),
          }));
        }
        return saved;
      }

      return {
        load,
        createBlock: (taskId: string, startAt: string, endAt: string, opts?: { quiet?: boolean }) =>
          inTurn(() => write(api.createBlock({ taskId, startAt, endAt }), opts?.quiet ?? false)),
        moveBlock,
        removeBlock: (blockId: string) => inTurn(() => write(api.deleteBlock(blockId))),
      };
    },
  ),
);
