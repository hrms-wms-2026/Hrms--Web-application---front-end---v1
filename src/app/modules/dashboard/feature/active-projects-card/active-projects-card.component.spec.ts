import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProjectApiService } from '../../../work/data-access/project-api.service';
import { PagedResultDto, ProjectListItemDto } from '../../../work/models/dto/project.dto';
import { fakeWidgetData } from '../../widgets/widget-data.testing';
import { widgetShadeFor } from '../../../../shared/utils/widget-palette';
import { ActiveProjectsCardComponent } from './active-projects-card.component';

function project(id: string, overrides: Partial<ProjectListItemDto> = {}): ProjectListItemDto {
  return {
    id,
    name: `Project ${id}`,
    color: null,
    isActive: true,
    isAchieved: false,
    allocatedHours: 10,
    completedHours: 5,
    ...overrides
  } as ProjectListItemDto;
}

function page(items: ProjectListItemDto[]): PagedResultDto<ProjectListItemDto> {
  return { items, pageNumber: 1, pageSize: 100, totalCount: items.length, totalPages: 1, hasNext: false, hasPrevious: false };
}

const getLogoUrl = (id: string, fileId: string): string => `/api/v1/projects/${id}/logo?v=${fileId}`;

describe('ActiveProjectsCardComponent', () => {
  afterEach(() => TestBed.resetTestingModule());

  async function setup(listMine: ReturnType<typeof vi.fn>): Promise<ComponentFixture<ActiveProjectsCardComponent>> {
    await TestBed.configureTestingModule({
      imports: [ActiveProjectsCardComponent],
      providers: [provideRouter([]), { provide: ProjectApiService, useValue: { listMine, getLogoUrl } }]
    }).compileComponents();
    const fixture = TestBed.createComponent(ActiveProjectsCardComponent);
    fixture.detectChanges();
    return fixture;
  }

  const q = (fixture: ComponentFixture<unknown>, id: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`);
  const all = (fixture: ComponentFixture<unknown>, id: string): HTMLElement[] =>
    Array.from((fixture.nativeElement as HTMLElement).querySelectorAll(`[data-testid="${id}"]`));

  it('the hover refresh button reloads the projects and keeps the list on screen', async () => {
    const listMine = vi.fn(() => of(page([project('a', { isActive: true })])));
    const fixture = await setup(listMine);
    const el: HTMLElement = fixture.nativeElement;
    const refresh = el.querySelector('[data-testid="popout-refresh"]') as HTMLButtonElement;
    expect(el.querySelector('[data-testid="popout-expand"]')).toBeNull();
    expect(el.querySelector('[data-testid="popout-close"]')).toBeNull();
    refresh.click();
    fixture.detectChanges();
    expect(listMine).toHaveBeenCalledTimes(2);
    expect(el.querySelector('[data-testid="refreshed-label"]')).toBeNull();
  });

  it('colours each initial swatch by a theme shade picked from its id, never its stored colour', async () => {
    const listMine = vi.fn(() => of(page([project('p-1', { color: '#ff0000' }), project('p-2', { color: '#00ff00' }), project('p-3')])));
    const fixture = await setup(listMine);
    const swatches = () => all(fixture, 'active-projects-swatch').map((s) => s.style.backgroundColor);
    expect(swatches()).toEqual([widgetShadeFor('p-1'), widgetShadeFor('p-2'), widgetShadeFor('p-3')]);
    // The same project keeps its shade when the list reloads in another order.
    listMine.mockReturnValue(of(page([project('p-3', { myOpenHours: 5 }), project('p-1', { color: '#ff0000' })])));
    (fixture.nativeElement.querySelector('[data-testid="popout-refresh"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(swatches()).toEqual([widgetShadeFor('p-3'), widgetShadeFor('p-1')]);
  });

  it("shows the project's logo, else its picked icon or emoji, else its initial - like the Work page", async () => {
    const fixture = await setup(
      vi.fn().mockReturnValue(
        of(
          page([
            project('logo', { name: 'A logo', logoFileId: 'f-1', icon: 'lucide:rocket' }),
            project('icon', { name: 'B icon', icon: 'lucide:rocket' }),
            project('emoji', { name: 'C emoji', icon: 'emoji:🏢' }),
            project('plain', { name: 'Plain' }) // ties on hours sort by name
          ])
        )
      )
    );
    const items = all(fixture, 'active-projects-item');
    const logo = items[0].querySelector('[data-testid="active-projects-logo"]') as HTMLImageElement;
    expect(logo.getAttribute('src')).toBe('/api/v1/projects/logo/logo?v=f-1');
    expect(items[0].querySelector('[data-testid="active-projects-icon"]')).toBeNull();
    expect(items[1].querySelector('[data-testid="active-projects-icon"]')).not.toBeNull();
    expect(items[2].querySelector('[data-testid="active-projects-icon"]')?.textContent).toContain('🏢');
    const swatch = items[3].querySelector('[data-testid="active-projects-swatch"]');
    expect(swatch?.textContent?.trim()).toBe('P');
    expect(all(fixture, 'active-projects-swatch').length).toBe(1);
  });

  it('falls back to the icon, then the initial, when the logo fails to load', async () => {
    const fixture = await setup(
      vi.fn().mockReturnValue(
        of(page([project('a', { name: 'Alpha', logoFileId: 'f-1', icon: 'emoji:🚀' }), project('b', { name: 'Beta', logoFileId: 'f-2' })]))
      )
    );
    for (const img of all(fixture, 'active-projects-logo')) img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(q(fixture, 'active-projects-logo')).toBeNull();
    const items = all(fixture, 'active-projects-item');
    expect(items[0].querySelector('[data-testid="active-projects-icon"]')).not.toBeNull();
    expect(items[1].querySelector('[data-testid="active-projects-swatch"]')?.textContent?.trim()).toBe('B');
  });

  it('lists only active, not-achieved projects, previews the first four and links the rest to Work', async () => {
    const listMine = vi
      .fn()
      .mockReturnValue(
        of(page([project('1'), project('2', { isAchieved: true }), project('3', { isActive: false }), project('4'), project('5'), project('6'), project('7')]))
      );
    const fixture = await setup(listMine);
    expect(listMine).toHaveBeenCalledWith(1, 100);
    expect(all(fixture, 'active-projects-item').length).toBe(4);
    const more = q(fixture, 'active-projects-more');
    expect(more?.textContent?.trim()).toBe('+1 more');
    expect(more?.getAttribute('href')).toBe('/work');
  });

  it('shows the done share of my own task hours as a bar and a percentage - not the project budget', async () => {
    const fixture = await setup(
      vi.fn().mockReturnValue(
        of(page([project('1', { name: 'Portal Revamp', allocatedHours: 200, completedHours: 120, myAllocatedHours: 20, myOpenHours: 8, myOpenTaskCount: 3 })]))
      )
    );
    expect(q(fixture, 'active-projects-percent')?.getAttribute('data-percent')).toBe('60');
    expect(q(fixture, 'active-projects-percent-text')?.textContent?.trim()).toBe('60%');
    expect(q(fixture, 'active-projects-item')?.getAttribute('title')).toBe('Portal Revamp: 60% of your 20h of tasks done');
    expect(q(fixture, 'active-projects-item')?.getAttribute('href')).toBe('/work/1');
  });

  it('orders projects by my open task hours, then my allocated hours, with no-task projects last', async () => {
    const fixture = await setup(
      vi.fn().mockReturnValue(
        of(
          page([
            project('office', { name: 'Office' }),
            project('small', { name: 'Small', myAllocatedHours: 4, myOpenHours: 2, myOpenTaskCount: 1 }),
            project('big', { name: 'Big', myAllocatedHours: 30, myOpenHours: 18, myOpenTaskCount: 5 }),
            project('done', { name: 'Done', myAllocatedHours: 40, myOpenHours: 0, myOpenTaskCount: 0 })
          ])
        )
      )
    );
    const names = all(fixture, 'active-projects-item').map((el) => el.querySelector('span.truncate')?.textContent?.trim());
    expect(names).toEqual(['Big', 'Small', 'Done', 'Office']);
    expect(all(fixture, 'active-projects-percent-text').map((el) => el.textContent?.trim())).toEqual(['40%', '50%', '100%', '0%']);
  });

  it('shows 0% rather than NaN when I have no tasks anywhere', async () => {
    const fixture = await setup(vi.fn().mockReturnValue(of(page([project('1')]))));
    expect(q(fixture, 'active-projects-percent')?.getAttribute('data-percent')).toBe('0');
    expect(q(fixture, 'active-projects-percent-text')?.textContent?.trim()).toBe('0%');
    expect(q(fixture, 'active-projects-item')?.getAttribute('title')).toBe('Project 1: no tasks assigned to you');
    expect(fixture.nativeElement.textContent).not.toContain('NaN');
  });

  it('shows an empty state with no active projects', async () => {
    const fixture = await setup(vi.fn().mockReturnValue(of(page([project('1', { isAchieved: true })]))));
    expect(all(fixture, 'active-projects-item').length).toBe(0);
    expect(q(fixture, 'active-projects-empty')).not.toBeNull();
  });

  it('shows an error with retry when the request fails', async () => {
    const listMine = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('boom')))
      .mockReturnValue(of(page([project('1')])));
    const fixture = await setup(listMine);
    const error = q(fixture, 'active-projects-error');
    expect(error).not.toBeNull();
    error?.querySelector('button')?.click();
    fixture.detectChanges();
    expect(all(fixture, 'active-projects-item').length).toBe(1);
  });
  describe('inside a dashboard frame', () => {
    async function setupInFrame(widget: ReturnType<typeof fakeWidgetData>, listMine: ReturnType<typeof vi.fn>) {
      await TestBed.configureTestingModule({
        imports: [ActiveProjectsCardComponent],
        providers: [provideRouter([]), { provide: ProjectApiService, useValue: { listMine, getLogoUrl } }, widget.provider]
      }).compileComponents();
      const fixture = TestBed.createComponent(ActiveProjectsCardComponent);
      fixture.detectChanges();
      return fixture;
    }

    it('uses_bootstrap_payload_without_calling_its_api', async () => {
      const listMine = vi.fn().mockReturnValue(of(page([])));
      const widget = fakeWidgetData(
        'success',
        page([project('1'), project('2', { isAchieved: true }), project('3'), project('4'), project('5'), project('6')])
      );
      const fixture = await setupInFrame(widget, listMine);

      expect(listMine).not.toHaveBeenCalled();
      expect(widget.refresh).not.toHaveBeenCalled();
      expect(all(fixture, 'active-projects-item').length).toBe(4);
      expect(q(fixture, 'active-projects-more')?.textContent?.trim()).toBe('+1 more');
    });

    it('falls_back_to_own_api_outside_dashboard', async () => {
      const listMine = vi.fn().mockReturnValue(of(page([project('1')])));
      const fixture = await setup(listMine);
      expect(listMine).toHaveBeenCalledWith(1, 100);
      expect(all(fixture, 'active-projects-item').length).toBe(1);
    });

    it('falls back to its own api, with its own error and retry, when the bootstrap state is an error', async () => {
      const listMine = vi
        .fn()
        .mockReturnValueOnce(throwError(() => new Error('boom')))
        .mockReturnValue(of(page([project('1'), project('2')])));
      const fixture = await setupInFrame(fakeWidgetData('error'), listMine);
      expect(listMine).toHaveBeenCalledWith(1, 100);
      const error = q(fixture, 'active-projects-error');
      expect(error).not.toBeNull();
      error?.querySelector('button')?.click();
      fixture.detectChanges();
      expect(all(fixture, 'active-projects-item').length).toBe(2);
    });
  });
});
