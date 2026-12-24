import {
  Directive,
  forwardRef,
  inject,
  Injector,
  input,
  output,
} from '@angular/core';
import {
  ControlValueAccessor,
  DefaultValueAccessor,
  FormControl,
  NG_VALUE_ACCESSOR,
  NgControl,
  NumberValueAccessor,
} from '@angular/forms';
import { ControlErrorsDirective } from '@tft/form-validation-handler';
import { injectPendingEmit, refreshErrorMessage } from './pending-emit';

/**
 * Debounces a text or number input bound with `formControlName`. It takes the place of the element's value accessor
 * and leaves the reading and writing of the element (number parsing, IME composition) to Angular's own.
 */
@Directive({
  selector: '[crisprDebouncedInput]',
  standalone: true,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => DebouncedInputDirective),
      multi: true,
    },
  ],
})
export class DebouncedInputDirective implements ControlValueAccessor {
  /** The field config's `debounceTime`; the form's applies when it is undefined */
  readonly crisprDebouncedInput = input<number | undefined>(undefined);
  /** Emits after each keystroke that is held back, as the control's events do not */
  readonly held = output<void>();

  /** For what depends on the control directive, which depends on this accessor and so can't be injected yet */
  private readonly injector = inject(Injector);
  private readonly accessor: ControlValueAccessor =
    inject(NumberValueAccessor, { self: true, optional: true }) ??
    inject(DefaultValueAccessor, { self: true });
  private readonly pending = injectPendingEmit(() =>
    this.crisprDebouncedInput()
  );

  writeValue(value: unknown) {
    // a value set by code takes the place of the one that was waiting
    this.pending.cancel();
    this.accessor.writeValue(value);
  }

  registerOnChange(fn: (value: unknown) => void) {
    this.accessor.registerOnChange((value: unknown) => {
      const control = this.injector.get(NgControl).control as FormControl;
      if (!this.pending.waitFor(control)) {
        fn(value);
        return;
      }
      this.pending.hold(control, value);
      refreshErrorMessage(
        this.injector.get(ControlErrorsDirective, null, { self: true })
      );
      this.held.emit();
    });
  }

  registerOnTouched(fn: () => void) {
    this.accessor.registerOnTouched(() => {
      this.pending.flush();
      fn();
    });
  }

  setDisabledState(isDisabled: boolean) {
    if (isDisabled) this.pending.cancel();
    this.accessor.setDisabledState?.(isDisabled);
  }
}
