import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { WidgetStoreDrawerComponent } from './widget-store-drawer.component';

function render(phase: 'idle' | 'loading' | 'ready' | 'error') {
  const fixture = TestBed.createComponent(WidgetStoreDrawerComponent);
  fixture.componentRef.setInput('open', true);
  fixture.componentRef.setInput('phase', phase);
  fixture.detectChanges();
  return fixture;
}

describe('WidgetStoreDrawerComponent', () => {
  it('shows a bounded loading state while the deferred catalog is pending', () => {
    const fixture = render('loading');
    const loading = fixture.nativeElement.querySelector('[data-testid="widget-store-loading"]');
    expect(loading).not.toBeNull();
    expect(loading.getAttribute('role')).toBe('status');
  });

  it('shows an error state and emits retry', () => {
    const fixture = render('error');
    const retry = vi.fn();
    fixture.componentInstance.retry.subscribe(retry);

    fixture.nativeElement.querySelector('[data-testid="widget-store-retry"]').click();

    expect(retry).toHaveBeenCalledTimes(1);
  });
});
