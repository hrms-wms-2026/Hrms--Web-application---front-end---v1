import { Injectable, InjectionToken, inject } from '@angular/core';
import { DashboardInitialRevealCoordinator } from '../state/dashboard-initial-reveal-coordinator';

export interface DashboardWidgetInitialReadyRef {
  settle(): void;
}

export const DASHBOARD_WIDGET_INITIAL_READY =
  new InjectionToken<DashboardWidgetInitialReadyRef>('DASHBOARD_WIDGET_INITIAL_READY');

@Injectable()
export class WidgetInitialReadyStore implements DashboardWidgetInitialReadyRef {
  private readonly coordinator = inject(DashboardInitialRevealCoordinator, { optional: true });
  private instanceId: string | null = null;
  private generation: number | null = null;
  private settled = false;

  bind(instanceId: string, generation: number, relayRetainedSettlement = false): void {
    if (this.instanceId === instanceId && this.generation === generation) return;
    const retainedSettlement =
      relayRetainedSettlement && this.instanceId === instanceId && this.settled;
    this.instanceId = instanceId;
    this.generation = generation;
    this.settled = false;
    if (retainedSettlement) this.settle();
  }

  settle(): void {
    if (
      this.settled ||
      !this.coordinator ||
      this.instanceId === null ||
      this.generation === null
    ) {
      return;
    }
    this.settled = true;
    this.coordinator.settle(this.instanceId, this.generation);
  }
}

export function injectDashboardWidgetInitialReady(): DashboardWidgetInitialReadyRef | null {
  return inject(DASHBOARD_WIDGET_INITIAL_READY, { optional: true });
}
