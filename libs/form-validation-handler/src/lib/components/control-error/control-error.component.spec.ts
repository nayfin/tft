import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ControlErrorComponent } from './control-error.component';

describe('ControlErrorComponent', () => {
  let component: ControlErrorComponent;
  let fixture: ComponentFixture<ControlErrorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ControlErrorComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ControlErrorComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should be hidden until there is a message', () => {
    expect(component.hide()).toBe(true);

    fixture.componentRef.setInput('text', 'Required');

    expect(component.hide()).toBe(false);
  });

  it('should render the message in a paragraph', async () => {
    fixture.componentRef.setInput('text', 'Required');
    await fixture.whenStable();

    const paragraph: HTMLElement | null = fixture.nativeElement.querySelector(
      'p.tft-control-error'
    );
    expect(paragraph?.textContent).toBe('Required');
  });

  it('should hide again when the message is cleared', () => {
    fixture.componentRef.setInput('text', 'Required');
    fixture.componentRef.setInput('text', null);

    expect(component.hide()).toBe(true);
  });

  describe('live region', () => {
    it('should be a polite live region, so a screen reader announces a message without being interrupted', () => {
      const host: HTMLElement = fixture.nativeElement;

      expect(host.getAttribute('aria-live')).toBe('polite');
      expect(host.getAttribute('role')).toBeNull();
    });

    it('should announce the whole message when it changes, not only the part that changed', () => {
      const host: HTMLElement = fixture.nativeElement;

      expect(host.getAttribute('aria-atomic')).toBe('true');
    });

    it('should take its empty host out of the layout while there is no message, and put it back when there is one', async () => {
      const host: HTMLElement = fixture.nativeElement;
      expect(host.classList).toContain('tft-control-error-empty');

      fixture.componentRef.setInput('text', 'Required');
      await fixture.whenStable();
      expect(host.classList).not.toContain('tft-control-error-empty');

      fixture.componentRef.setInput('text', null);
      await fixture.whenStable();
      expect(host.classList).toContain('tft-control-error-empty');
    });

    it('should show nothing in its host while there is no message', () => {
      const host: HTMLElement = fixture.nativeElement;

      expect(host.textContent?.trim()).toBe('');
      expect(host.querySelector('p')).toBeNull();
    });
  });
});
