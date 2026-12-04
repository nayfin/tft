import { Pipe, PipeTransform } from '@angular/core';
import { ControlGroupValue, AnyFieldConfig, isControlConfig } from '../utils';

@Pipe({ name: 'initialControlValue' })
export class InitialControlValuePipe implements PipeTransform {
  transform(
    initialFormValue: ControlGroupValue | null | undefined,
    fieldConfig: AnyFieldConfig
  ): unknown {
    // ?? not ||, so a falsy value (false, 0, '') reaches the field instead of turning into null
    return initialFormValue && isControlConfig(fieldConfig)
      ? initialFormValue[fieldConfig.controlName] ?? null
      : null;
  }
}
