import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { openFromLink } from './open-from-link';

const ready = signal(true);
const open = vi.fn();

@Component({ template: 'page' })
class PageComponent {
  constructor() {
    openFromLink({ param: 'create', ready, open });
  }
}

describe('openFromLink', () => {
  beforeEach(() => {
    ready.set(true);
    open.mockReset();
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'page', component: PageComponent }])],
    });
  });

  async function go(harness: RouterTestingHarness, url: string): Promise<string> {
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    return TestBed.inject(Router).url;
  }

  it('opens the form once and removes only its own parameter', async () => {
    const harness = await RouterTestingHarness.create();
    expect(await go(harness, '/page?search=a&create=true')).toBe('/page?search=a');
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('opens again from the same link while the page is showing', async () => {
    const harness = await RouterTestingHarness.create();
    await go(harness, '/page?create=true');
    await go(harness, '/page?create=true');
    expect(open).toHaveBeenCalledTimes(2);
  });

  it('waits for the page to load', async () => {
    ready.set(false);
    const harness = await RouterTestingHarness.create();
    await go(harness, '/page?create=true');
    expect(open).not.toHaveBeenCalled();
    ready.set(true);
    await harness.fixture.whenStable();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it('does nothing without the parameter', async () => {
    const harness = await RouterTestingHarness.create();
    await go(harness, '/page?create=no');
    expect(open).not.toHaveBeenCalled();
  });
});
