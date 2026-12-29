import { Injectable, InjectionToken, Type, inject } from '@angular/core';
import { WIDGET_REGISTRY, WidgetRegistryEntry } from './widget-registry';

export const DASHBOARD_WIDGET_REGISTRY = new InjectionToken<Record<string, WidgetRegistryEntry>>(
  'DASHBOARD_WIDGET_REGISTRY',
  { factory: () => WIDGET_REGISTRY },
);

@Injectable({ providedIn: 'root' })
export class WidgetComponentLoader {
  private readonly registry = inject(DASHBOARD_WIDGET_REGISTRY);
  private readonly loads = new Map<string, Promise<Type<unknown>>>();

  load(widgetKey: string): Promise<Type<unknown>> {
    const existing = this.loads.get(widgetKey);
    if (existing) return existing;
    const entry = this.registry[widgetKey];
    if (!entry) return Promise.reject(new Error(`Unsupported dashboard widget '${widgetKey}'.`));
    const pending = entry.load();
    this.loads.set(widgetKey, pending);
    return pending;
  }

  async preload(widgetKeys: readonly string[]): Promise<void> {
    await Promise.allSettled([...new Set(widgetKeys)].map((key) => this.load(key)));
  }
}
