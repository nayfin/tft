import { AbstractControl, FormArray, FormControl, FormGroup } from "@angular/forms";
import { AnyFieldConfig, ControlType, ControlValue, CrisprControlConfig, FormConfig, FormGroupListConfig, UpdateOn } from "../models";
import { buildFormGroupFromConfig } from "./";
import { toControlValue } from "./toControlValue";

/**
 * Analyze the config and build a form control to spec. Notice we don't use FormBuilder here
 * as we want to keep this function pure.
 * @param controlConfig the configuration object for the control to build
 * @param value an initial value to use if passed in (for a chiplist, its options; the control holds their values)
 * @param formUpdateOn the `updateOn` of the form or sub group around the control, used when the field sets none.
 * Left undefined, the control takes the one of its parent.
 */
 export function createControlForType(controlConfig: AnyFieldConfig, value: ControlValue = null, formUpdateOn?: UpdateOn): FormControl | FormGroup | FormArray {
  const updateOn = (controlConfig as CrisprControlConfig).updateOn ?? formUpdateOn;
  // build form control out based on the control type
  const control = controlConfig.controlType === ControlType.SUB_GROUP
    ? buildFormGroupFromConfig(controlConfig as FormConfig, value, new FormGroup({}, { updateOn }), updateOn)
    : controlConfig.controlType === ControlType.GROUP_LIST
    ? new FormArray(createItems(controlConfig as FormGroupListConfig, value), { validators: (controlConfig as FormGroupListConfig).validators, updateOn })
    : new FormControl(
      toControlValue(controlConfig, value) ?? null,
      { validators: (controlConfig as CrisprControlConfig).validators, updateOn }
    );

  return control;
}

/** The items of a group list, one for each entry it is loaded with */
function createItems({ itemConfig }: FormGroupListConfig, value: ControlValue): AbstractControl[] {
  return Array.isArray(value)
    ? value.map((item) => createControlForType(itemConfig, item))
    : [];
}
