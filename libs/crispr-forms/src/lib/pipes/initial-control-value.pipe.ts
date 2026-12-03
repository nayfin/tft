import { Pipe, PipeTransform } from '@angular/core';
import { ControlGroupValue, AnyFieldConfig, isControlConfig } from '../utils';

@Pipe({ name: 'initialControlValue' })
export class InitialControlValuePipe implements PipeTransform {
  transform(
    initialFormValue: ControlGroupValue | null | undefined,
    fieldConfig: AnyFieldConfig
  ): unknown {
    return initialFormValue && isControlConfig(fieldConfig)
      ? initialFormValue[fieldConfig.controlName] || null
      : null;
  }
}
