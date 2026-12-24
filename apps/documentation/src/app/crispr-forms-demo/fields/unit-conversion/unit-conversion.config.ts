import { Validators } from '@angular/forms';
import { ControlType, FormConfig } from '@tft/crispr-forms/utils';
import qty from 'js-quantities';

export const unitConversionFormConfig: FormConfig = {
  autoComplete: 'off',
  fields: [
    {
      controlType: ControlType.UNIT_CONVERSION,
      label: 'Length (with unit selection)',
      controlName: 'withUnitSelection',
      showUnitSelect: true,
      initialDisplayUnit: 'ft',
      validators: [Validators.required],
      selectableUnits: () => [
        { value: 'in', label: 'inch' },
        { value: 'ft', label: 'feet' },
        { value: 'yd', label: 'yard' },
      ],
      initialDisplayValueConversion: (value, displayedUnit) =>
        value == null ? null : qty(`${value} m`).to(displayedUnit).scalar,
      storedValueConversion: (value, displayedUnit) =>
        value == null || value === ''
          ? null
          : qty(`${value} ${displayedUnit}`).to('m').scalar,
    },
    {
      controlType: ControlType.UNIT_CONVERSION,
      label: 'Length (feet, stored as meters)',
      controlName: 'withoutUnitSelection',
      showUnitSelect: false,
      fieldSuffix: 'feet',
      // limits are in the stored unit: 1 to 100 feet, in meters
      min: 0.3048,
      max: 30.48,
      validators: [Validators.required],
      // a missing value stays missing: 0 would be below the minimum
      initialDisplayValueConversion: (value) =>
        value == null ? null : qty(`${value} m`).to('ft').scalar,
      storedValueConversion: (value) =>
        value == null || value === ''
          ? null
          : qty(`${value} ft`).to('m').scalar,
    },
    {
      controlType: ControlType.BUTTON,
      label: 'Submit',
    },
  ],
};
