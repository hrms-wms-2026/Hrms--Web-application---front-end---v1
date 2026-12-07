import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PhoneInputComponent } from './phone-input.component';

describe('PhoneInputComponent', () => {
  let fixture: ComponentFixture<PhoneInputComponent>;
  let emitted: string[];

  function setup(value: string, defaultCountry = 'LK') {
    fixture = TestBed.createComponent(PhoneInputComponent);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('defaultCountry', defaultCountry);
    emitted = [];
    fixture.componentInstance.valueChange.subscribe((v) => emitted.push(v));
    fixture.detectChanges();
  }

  const field = () => fixture.nativeElement.querySelector('input') as HTMLInputElement;
  const select = () => fixture.nativeElement.querySelector('select') as HTMLSelectElement;
  const code = () =>
    (fixture.nativeElement.querySelector('.phone-cc__text') as HTMLElement).textContent?.trim();

  function type(text: string) {
    field().value = text;
    field().dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('starts on the default country with its calling code', () => {
    setup('');
    expect(code()).toBe('LK +94');
    setup('', 'IN');
    expect(code()).toBe('IN +91');
  });

  it('shows a stored number without its calling code', () => {
    setup('+919876543210');
    expect(code()).toBe('IN +91');
    expect(field().value).toBe('9876543210');
  });

  it('drops the leading 0 and letters, stops at the country length, and emits E.164', () => {
    setup('');
    type('0771234567');
    expect(field().value).toBe('771234567');
    expect(emitted.at(-1)).toBe('+94771234567');
    type('77123456789');
    expect(field().value).toBe('771234567');
    type('77a1');
    expect(field().value).toBe('771');
  });

  it('switches the calling code when another country is picked, keeping the digits', () => {
    setup('+94771234567');
    select().value = 'IN';
    select().dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(code()).toBe('IN +91');
    expect(emitted.at(-1)).toBe('+91771234567');
  });

  it('takes the country from a pasted international number', () => {
    setup('');
    type('+91 98765 43210');
    expect(code()).toBe('IN +91');
    expect(emitted.at(-1)).toBe('+919876543210');
  });

  it('keeps the picked country when the number is cleared', () => {
    setup('+919876543210');
    type('');
    fixture.componentRef.setInput('value', '');
    fixture.detectChanges();
    expect(code()).toBe('IN +91');
    expect(emitted.at(-1)).toBe('');
  });
});
