import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { OffboardingApiService } from '../../../data-access/offboarding-api.service';
import { OffboardingChooseChecklistStepComponent } from './offboarding-choose-checklist-step.component';

describe('OffboardingChooseChecklistStepComponent', () => {
  let fixture: ComponentFixture<OffboardingChooseChecklistStepComponent>;
  let selectChecklistSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    selectChecklistSpy = vi.fn(() => of(undefined));
    await TestBed.configureTestingModule({
      imports: [OffboardingChooseChecklistStepComponent],
      providers: [{
        provide: OffboardingApiService,
        useValue: {
          getChecklistMatches: () => of([{ id: 'tpl-1', name: 'Standard Offboarding', matchLevel: 'company' }]),
          selectChecklist: selectChecklistSpy,
          getOffboarding: () => of(null)
        }
      }]
    }).compileComponents();
    fixture = TestBed.createComponent(OffboardingChooseChecklistStepComponent);
    fixture.componentRef.setInput('employeeId', 'emp-1');
    fixture.detectChanges();
  });

  it('lists matching templates and confirms the selected one', async () => {
    await fixture.whenStable();
    fixture.detectChanges();
    fixture.componentInstance.selectedId.set('tpl-1');
    await fixture.componentInstance.confirm();
    expect(selectChecklistSpy).toHaveBeenCalledWith('emp-1', 'tpl-1');
  });

  it('can continue without a checklist', async () => {
    await fixture.whenStable();
    fixture.detectChanges();
    const skip = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-testid="skip-checklist"] button');
    skip?.click();
    await fixture.whenStable();
    expect(selectChecklistSpy).toHaveBeenCalledWith('emp-1', null);
  });
});

describe('OffboardingChooseChecklistStepComponent with no matching template', () => {
  it('explains there is none and links to creating an offboarding template', async () => {
    await TestBed.configureTestingModule({
      imports: [OffboardingChooseChecklistStepComponent],
      providers: [
        provideRouter([]),
        {
          provide: OffboardingApiService,
          useValue: {
            getChecklistMatches: () => of([]),
            selectChecklist: vi.fn(() => of(undefined)),
            getOffboarding: () => of(null)
          }
        }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(OffboardingChooseChecklistStepComponent);
    fixture.componentRef.setInput('employeeId', 'emp-1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('No active offboarding checklist templates match');
    const link = host.querySelector<HTMLAnchorElement>('[data-testid="create-offboarding-template"]');
    expect(link).not.toBeNull();
    expect(link?.getAttribute('href')).toBe('/people/checklists?create=true');
    expect(host.querySelector('[data-testid="skip-checklist"]')).not.toBeNull();
  });
});
