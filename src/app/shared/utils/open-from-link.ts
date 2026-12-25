import { Signal, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

export interface OpenFromLinkOptions {
  /** Query parameter that asks for the form, e.g. 'create' for `?create=true`. */
  param: string;
  value?: string;
  /** True once the page has loaded what the form needs. */
  ready: Signal<boolean>;
  open: () => void;
}

/**
 * Opens a page's form when its link asks for it (the sidebar's + menu), also while the page is already showing.
 * The parameter is then removed, so a reload or Back doesn't open the form again and the same link works twice.
 * Call it from a constructor or field initializer.
 */
export function openFromLink({ param, value = 'true', ready, open }: OpenFromLinkOptions): void {
  const route = inject(ActivatedRoute, { optional: true });
  if (!route) return;
  const router = inject(Router);
  const params = toSignal(route.queryParamMap, { initialValue: route.snapshot.queryParamMap });
  const asked = computed(() => params().get(param) === value && ready());

  effect(() => {
    if (!asked()) return;
    untracked(() => {
      open();
      void router.navigate([], {
        relativeTo: route,
        queryParams: { [param]: null },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });
  });
}
