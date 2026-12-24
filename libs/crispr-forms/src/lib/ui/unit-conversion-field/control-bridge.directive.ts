import { Directive, forwardRef, input } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/**
 * Binds a control to a field that shows it through other inputs. The host is an invisible element with
 * `[formControl]`, so the control reaches the field through Angular's own value accessor pipeline: values and the
 * disabled state set on the control arrive, and what the user enters follows the control's `updateOn`.
 * It is also the element the control's errors are shown for.
 */
@Directive({
  selector: '[crisprControlBridge]',
  standalone: true,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => ControlBridgeDirective),
      multi: true,
    },
  ],
})
export class ControlBridgeDirective implements ControlValueAccessor {
  /** The field's side of the bridge */
  readonly crisprControlBridge =
    input.required<Required<ControlValueAccessor>>();

  writeValue(value: unknown) {
    this.crisprControlBridge().writeValue(value);
  }

  registerOnChange(fn: (value: unknown) => void) {
    this.crisprControlBridge().registerOnChange(fn);
  }

  registerOnTouched(fn: () => void) {
    this.crisprControlBridge().registerOnTouched(fn);
  }

  setDisabledState(isDisabled: boolean) {
    this.crisprControlBridge().setDisabledState(isDisabled);
  }
}
