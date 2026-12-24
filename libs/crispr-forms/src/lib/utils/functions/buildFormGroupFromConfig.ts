import { FormGroup } from '@angular/forms';
import { AnyFieldConfig, ControlValue, FormConfig, UpdateOn } from '../models';
import { createControlForType } from './createControlForType';
import { isControlConfig } from './isControlConfig';

/**
 * builds out form group based on config
 * @param config a configuration for a form group
 * @param value an object of initial values to pass in
 * @param group the form group to modify and build out
 * @param updateOn the `updateOn` of the form around this group, used when the config sets none
 */
export function buildFormGroupFromConfig(
  config: FormConfig,
  value: ControlValue = null,
  group: FormGroup = new FormGroup({}),
  updateOn?: UpdateOn
) {
  (config.fields ?? []).forEach((controlConfig: AnyFieldConfig) => {
    if (isControlConfig(controlConfig)) {
      // then add a control to the group using the controlName from configuration
      const { controlName } = controlConfig;
      if (group.get(controlName)) {
        group.removeControl(controlName);
      }
      // if there's a value object and it has a non-null/undefined value for this field use it.
      // Otherwise, default to null
      const controlValue = (value && value[controlName]) ?? null;
      const control = createControlForType(
        controlConfig,
        controlValue,
        config.updateOn ?? updateOn
      );
      group.addControl(controlName, control);
    }
  });
  // setValidators treats undefined as null
  group.setValidators(config.validators ?? null);
  return group;
}
