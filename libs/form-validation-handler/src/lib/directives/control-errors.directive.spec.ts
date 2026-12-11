import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ErrorDictionary } from '../form-errors';
import { ControlErrorContainerDirective } from './control-error-container.directive';
import { ControlErrorsFormDirective } from './control-errors-form.directive';
import { ControlErrorsDirective } from './control-errors.directive';

@Component({
  imports: [
    ReactiveFormsModule,
    ControlErrorsFormDirective,
    ControlErrorsDirective,
    ControlErrorContainerDirective,
  ],
  template: `
    <form [errorDictionary]="dictionary()">
      <div controlErrorContainer>
        @if (showInput()) {
        <input [formControl]="control" />
        }
      </div>
    </form>
  `,
})
class TestHostComponent {
  readonly dictionary = signal<ErrorDictionary | undefined>(undefined);
  readonly showInput = signal(true);
  readonly control = new FormControl('', Validators.required);
}

describe('ControlErrorsDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let host: TestHostComponent;
  let directive: ControlErrorsDirective;

  function errorText(): string | undefined {
    return fixture.nativeElement
      .querySelector('p.tft-control-error')
      ?.textContent?.trim();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    host = fixture.componentInstance;
    await fixture.whenStable();
    directive = fixture.debugElement
      .query((el) => el.name === 'input')
      .injector.get(ControlErrorsDirective);
  });

  async function showError() {
    host.control.markAsTouched();
    host.control.updateValueAndValidity();
    await fixture.whenStable();
  }

  it('should use the default message when the form has no dictionary', async () => {
    await showError();

    expect(errorText()).toBe('This field is required');
  });

  it('should use the form dictionary', async () => {
    host.dictionary.set({ required: () => 'Fill me in' });
    await fixture.whenStable();

    await showError();

    expect(errorText()).toBe('Fill me in');
  });

  it('should use a dictionary that changes after the directive was created', async () => {
    host.dictionary.set({ required: () => 'First message' });
    await fixture.whenStable();
    await showError();
    expect(errorText()).toBe('First message');

    host.dictionary.set({ required: () => 'Second message' });
    await fixture.whenStable();
    host.control.updateValueAndValidity();
    await fixture.whenStable();

    expect(errorText()).toBe('Second message');
  });

  it('should keep the default messages the dictionary does not override', async () => {
    host.dictionary.set({ other: () => 'Other' });
    await fixture.whenStable();

    await showError();

    expect(errorText()).toBe('This field is required');
  });

  it('should let consumers replace the errors', async () => {
    directive.errors = { required: () => 'Assigned' };

    await showError();

    expect(errorText()).toBe('Assigned');
  });

  describe('live region', () => {
    function errorHosts(): HTMLElement[] {
      return Array.from(
        fixture.nativeElement.querySelectorAll('tft-control-error')
      );
    }

    it('should put an empty, polite live region in the page when it attaches, before there is any error', () => {
      const hosts = errorHosts();

      expect(hosts).toHaveLength(1);
      expect(hosts[0].getAttribute('aria-live')).toBe('polite');
      expect(hosts[0].textContent?.trim()).toBe('');
      expect(hosts[0].querySelector('p')).toBeNull();
    });

    it('should mark the region as out of the layout while it is empty, and not while it has a message', async () => {
      const [region] = errorHosts();
      expect(region.classList).toContain('tft-control-error-empty');

      await showError();
      expect(region.classList).not.toContain('tft-control-error-empty');

      host.control.setValue('filled');
      await fixture.whenStable();
      expect(region.classList).toContain('tft-control-error-empty');
    });

    it('should fill the region it already had when an error arrives, instead of adding a new one', async () => {
      const [before] = errorHosts();

      await showError();

      const hosts = errorHosts();
      expect(hosts).toHaveLength(1);
      expect(hosts[0]).toBe(before);
      expect(hosts[0].textContent?.trim()).toBe('This field is required');
    });

    it('should empty the region, and keep it, when the error is cleared', async () => {
      const [before] = errorHosts();
      await showError();

      host.control.setValue('filled');
      await fixture.whenStable();

      const hosts = errorHosts();
      expect(hosts).toHaveLength(1);
      expect(hosts[0]).toBe(before);
      expect(hosts[0].textContent?.trim()).toBe('');
      expect(hosts[0].querySelector('p')).toBeNull();
    });

    it('should keep the same region while the message changes', async () => {
      host.dictionary.set({ required: () => 'First message' });
      await fixture.whenStable();
      await showError();
      const [before] = errorHosts();

      host.dictionary.set({ required: () => 'Second message' });
      await fixture.whenStable();
      host.control.updateValueAndValidity();
      await fixture.whenStable();

      expect(errorHosts()).toEqual([before]);
      expect(before.textContent?.trim()).toBe('Second message');
    });

    it('should take its region out of a shared container when the control is removed', async () => {
      expect(errorHosts()).toHaveLength(1);

      host.showInput.set(false);
      await fixture.whenStable();

      expect(errorHosts()).toHaveLength(0);
    });
  });
});
