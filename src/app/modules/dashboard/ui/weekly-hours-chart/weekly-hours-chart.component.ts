import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { WIDGET } from '../../../../shared/utils/widget-palette';
import {
  barDayTitle,
  barHours,
  barWeekday,
} from '../../../../shared/ui/charts/dashboard-bar-chart/bar-chart-dates.util';
import {
  DashboardBar,
  DashboardBarChartComponent,
} from '../../../../shared/ui/charts/dashboard-bar-chart/dashboard-bar-chart.component';
import { WeeklyHoursPlan } from '../../utils/weekly-hours-columns.util';

/**
 * "Weekly worked hours" (My weekly progress card), drawn by the shared dashboard bar chart: one grey full-height track
 * per working day with the worked hours filled from the bottom and labelled over the bar. The axis top is the legal
 * entity's full day (work hours less the break), with dashed lines at it, half of it and 0. Today's label is bold.
 */
@Component({
  selector: 'app-weekly-hours-chart',
  standalone: true,
  imports: [DashboardBarChartComponent],
  template: `
    <app-dashboard-bar-chart
      class="min-h-0 flex-1"
      data-testid="weekly-hours-chart"
      axisSuffix="h"
      emptyText=""
      [gridlines]="true"
      [axisMax]="axisMax()"
      [bars]="bars()"
      [ariaLabel]="summary()"
    />
  `,
  host: { class: 'flex min-h-0 flex-col' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WeeklyHoursChartComponent {
  readonly plan = input.required<WeeklyHoursPlan>();

  protected readonly axisMax = computed(() => this.plan().dailyMinutes / 60);

  protected readonly bars = computed<DashboardBar[]>(() => {
    const daily = barHours(this.plan().dailyMinutes);
    return this.plan().columns.map((c) => {
      const worked = barHours(c.workedMinutes);
      const offDay = c.workingDay ? '' : ' (non-working day)';
      return {
        key: c.date,
        label: barWeekday(c.date),
        title: barDayTitle(c.date),
        valueText: `${worked} worked`,
        valueLabel: c.workedMinutes > 0 ? worked : undefined,
        highlight: c.isToday,
        segments: [{ key: 'worked', value: c.workedMinutes / 60, color: WIDGET.shade1 }],
        tooltip: `${barDayTitle(c.date)}${offDay}: ${worked} worked of ${daily}`,
      };
    });
  });

  protected readonly summary = computed(() => {
    const parts = this.plan().columns.map(
      (c) => `${barWeekday(c.date)} ${barHours(c.workedMinutes)}`,
    );
    return `Hours worked per day out of ${barHours(this.plan().dailyMinutes)}: ${parts.join(', ')}`;
  });
}
