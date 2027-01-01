import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ClockService } from './clock.service';
import { pollWhile } from './poll-while';

describe('pollWhile', () => {
  it('polls through the shared clock only while it is wanted', () => {
    const stop = vi.fn();
    const poll = vi.fn(() => stop);
    TestBed.configureTestingModule({ providers: [{ provide: ClockService, useValue: { poll } }] });
    const active = signal(false);
    const tick = vi.fn();
    TestBed.runInInjectionContext(() => pollWhile(active, 2000, tick));
    TestBed.tick();
    expect(poll).not.toHaveBeenCalled();
    active.set(true);
    TestBed.tick();
    expect(poll).toHaveBeenCalledWith(tick, 2000);
    active.set(false);
    TestBed.tick();
    expect(stop).toHaveBeenCalledOnce();
  });
});
