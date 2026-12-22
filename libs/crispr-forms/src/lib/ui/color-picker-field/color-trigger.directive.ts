import { Directive, HostListener, input, forwardRef } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

/**
 * The value accessor of the color picker's trigger input. The input shows the color's name, not the control's value
 * (a hex string), so it never writes the value into the input and has nothing to report back: the popover sets
 * the control. It only reports the input as touched when focus leaves it, which is not while the popover is open
 * (focus is in the popover then, and the user is not done with the field).
 */
@Directive({
  selector: 'input[crisprColorTrigger]',
  standalone: true,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => ColorTriggerAccessorDirective),
      multi: true,
    },
  ],
})
export class ColorTriggerAccessorDirective implements ControlValueAccessor {
  /** Whether the popover is open */
  readonly popoverOpen = input(false, { alias: 'crisprColorTrigger' });

  private onTouched: () => void = () => undefined;

  @HostListener('blur')
  handleBlur() {
    if (!this.popoverOpen()) this.onTouched();
  }

  writeValue(): void {
    // the input shows the color's name, which the component binds
  }

  registerOnChange(): void {
    // the popover sets the control, the input never does
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
}
