import { signal } from '@angular/core';
import { describe, expect, it } from 'vitest';
import {
  quickActionCountForPermissions,
  quickActionsNaturalSize,
} from './quick-actions-footprint';

describe('quick-actions footprint', () => {
  it('uses the sidebar permission rule to choose two or three actions reactively', () => {
    const allowed = signal(false);
    const permissions = {
      hasAnyModule: () => allowed(),
      hasAnyPermission: () => allowed(),
    };

    expect(quickActionCountForPermissions(permissions)).toBe(2);
    allowed.set(true);
    expect(quickActionCountForPermissions(permissions)).toBe(3);
  });

  it('returns deterministic one-row sizes for two and three actions', () => {
    expect(quickActionsNaturalSize(2)).toMatchObject({ width: 274, height: 88 });
    expect(quickActionsNaturalSize(3)).toMatchObject({ width: 402, height: 88 });
  });
});
