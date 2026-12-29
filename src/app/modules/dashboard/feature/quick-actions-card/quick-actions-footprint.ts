import { canAccessNavItem } from '../../../../layouts/main-layout/nav/nav-access';
import type { NavAccessChecker } from '../../../../layouts/main-layout/nav/nav-access';
import { NAV_ITEMS } from '../../../../layouts/main-layout/nav/nav-items.config';
import type { PinnedSize } from '../../ui/dashboard-grid/dashboard-grid.component';

export const QUICK_ACTIONS_METRICS = {
  tileMinWidth: 120,
  tileHeight: 44,
  gap: 8,
  horizontalChrome: 26,
  verticalChrome: 44,
} as const;

export function canRequestTimeOff(permissions: NavAccessChecker): boolean {
  const item = NAV_ITEMS.find((nav) => nav.id === 'time-off');
  return item !== undefined && canAccessNavItem(item, permissions);
}

export function quickActionCountForPermissions(permissions: NavAccessChecker): 2 | 3 {
  return canRequestTimeOff(permissions) ? 3 : 2;
}

export function quickActionsNaturalSize(actionCount: 2 | 3): PinnedSize {
  const metrics = QUICK_ACTIONS_METRICS;
  return {
    width:
      metrics.horizontalChrome +
      actionCount * metrics.tileMinWidth +
      (actionCount - 1) * metrics.gap,
    height: metrics.verticalChrome + metrics.tileHeight,
    wrap: {
      itemCount: actionCount,
      itemMinWidth: metrics.tileMinWidth,
      itemHeight: metrics.tileHeight,
      horizontalChrome: metrics.horizontalChrome,
      verticalChrome: metrics.verticalChrome,
      gap: metrics.gap,
    },
  };
}
