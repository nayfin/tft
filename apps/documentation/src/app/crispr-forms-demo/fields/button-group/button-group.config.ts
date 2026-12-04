import { Validators } from '@angular/forms';
import { map, startWith } from 'rxjs/operators';
import {
  ButtonGroupOption,
  ControlType,
  FormConfig,
  OptionsCallback,
} from '@tft/crispr-forms/utils';

export const soilOptions: ButtonGroupOption[] = [
  { label: 'Loamy', value: 'loamy' },
  { label: 'Sandy', value: 'sandy' },
  { label: 'Clay', value: 'clay' },
  { label: 'Silty', value: 'silty' },
];

/**
 * Badges that follow the selection: the first soil picked is "Primary", any picked after it "Mix".
 * A multiple button group's value lists the values in the order they were picked, so the options are rebuilt
 * from the control's value each time it changes. The buttons are tracked by value, so they keep their state.
 */
const soilOptionsWithBadges: OptionsCallback<ButtonGroupOption> = (group) => {
  const control = group?.get('soilTypes');
  if (!control) return soilOptions;
  return control.valueChanges.pipe(
    startWith(control.value),
    map((picked: string[] | null) =>
      soilOptions.map((option) => {
        const position = picked?.indexOf(option.value) ?? -1;
        if (position === -1) return option;
        return { ...option, badge: position === 0 ? 'Primary' : 'Mix' };
      })
    )
  );
};

/**
 * A button group is a row (or, with `columns`, a grid) of buttons for picking one option, or several with
 * `multiple: true`. `appearance` takes the form field names: 'fill' (one tonal surface) or 'outline' (separate tiles),
 * and like a form field defaults to the app's MAT_FORM_FIELD_DEFAULT_OPTIONS, then 'fill'.
 * Options take an optional `icon`, `badge` and `disabled`, and, like select and radio, can be an array, an
 * observable, a promise or a function returning one of them.
 */
export const buttonGroupFormConfig: FormConfig = {
  fields: [
    {
      controlType: ControlType.BUTTON_GROUP,
      controlName: 'sunExposure',
      label: 'Sun exposure',
      columns: 2,
      options: [
        { label: 'Full Sun', value: 'fullSun', icon: 'sunny' },
        {
          label: 'Partial Sun',
          value: 'partialSun',
          icon: 'wb_cloudy',
        },
        { label: 'Dappled', value: 'dappled', icon: 'filter_drama' },
        { label: 'Full Shade', value: 'fullShade', icon: 'cloud' },
      ],
    },
    {
      controlType: ControlType.BUTTON_GROUP,
      controlName: 'soilTypes',
      label: 'Soil types',
      hint: 'Pick one or more. The first one you pick is the primary soil.',
      multiple: true,
      appearance: 'outline',
      columns: 2,
      validators: [Validators.required],
      options: soilOptionsWithBadges,
    },
    {
      controlType: ControlType.BUTTON_GROUP,
      controlName: 'watering',
      label: 'Watering',
      validators: [Validators.required],
      options: [
        { label: 'Low', value: 'low' },
        { label: 'Medium', value: 'medium' },
        { label: 'High', value: 'high', disabled: true },
      ],
    },
    {
      controlType: ControlType.BUTTON,
      label: 'Submit',
    },
  ],
};
