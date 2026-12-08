import { Pipe, PipeTransform } from '@angular/core';
import {
  ControlGroupValue,
  AnyFieldConfig,
  ControlType,
  isControlConfig,
} from '../utils';

@Pipe({ name: 'initialControlValue' })
export class InitialControlValuePipe implements PipeTransform {
  transform(
    initialFormValue: ControlGroupValue | null | undefined,
    fieldConfig: AnyFieldConfig
  ): unknown {
    // ?? not ||, so a falsy value (false, 0, '') reaches the field instead of turning into null
    const value =
      initialFormValue && isControlConfig(fieldConfig)
        ? initialFormValue[fieldConfig.controlName]
        : undefined;
    // null clears a chiplist, so it has to stay distinct from a value that was not given. Other fields get null for both.
    return fieldConfig.controlType === ControlType.AUTOCOMPLETE_CHIPLIST
      ? value
      : value ?? null;
  }
}
