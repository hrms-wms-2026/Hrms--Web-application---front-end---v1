import { Signal, computed, effect, signal, untracked } from '@angular/core';
import { Observable, Subject, takeUntil } from 'rxjs';

export interface LoadResource<T> {
  /** The answer; undefined until there is one. Kept during a reload, dropped when the params change. */
  readonly value: Signal<T>;
  readonly error: Signal<unknown>;
  readonly isLoading: Signal<boolean>;
  hasValue(): this is LoadResource<Exclude<T, undefined>>;
  reload(): void;
}

interface LoadState<T> {
  readonly value?: T;
  readonly error?: unknown;
  readonly loading: boolean;
}

/**
 * Loads `stream` again whenever `params` change and drops the answer to older ones; undefined params load nothing.
 * Call in an injection context.
 *
 * Used instead of Angular's `rxResource`, which ends up in the start-up bundle even when only lazy screens use it.
 */
export function loadResource<P, T>(options: {
  readonly params: () => P | undefined;
  readonly stream: (request: { readonly params: P }) => Observable<T>;
}): LoadResource<T | undefined> {
  const params = computed(options.params);
  const reloads = signal(0);
  const state = signal<LoadState<T>>({ loading: false });
  let loadedFor: P | undefined;

  effect((onCleanup) => {
    const current = params();
    reloads();
    untracked(() => {
      const kept = current === loadedFor ? state().value : undefined;
      loadedFor = current;
      state.set({ value: kept, loading: current !== undefined });
      if (current === undefined) return;
      const outdated = new Subject<void>();
      onCleanup(() => outdated.next());
      options
        .stream({ params: current })
        .pipe(takeUntil(outdated))
        .subscribe({
          next: (value) => state.set({ value, loading: false }),
          error: (error: unknown) => state.set({ error, loading: false }),
        });
    });
  });

  // Read by itself, so that whoever shows the answer is not told of a reload that brought nothing new.
  const value = computed(() => state().value);
  return {
    value,
    error: computed(() => state().error),
    isLoading: computed(() => state().loading),
    hasValue(): this is LoadResource<Exclude<T | undefined, undefined>> {
      return value() !== undefined;
    },
    reload: () => reloads.update((n) => n + 1),
  };
}
