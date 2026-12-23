import { Validators } from '@angular/forms';
import { ColorOption, ControlType, FormConfig } from '@tft/crispr-forms/utils';

/** Material's 500 colors plus black and white: more than fit in the list's height, so it scrolls */
export const manyColors: ColorOption[] = [
  { label: 'Red', value: '#F44336' },
  { label: 'Pink', value: '#E91E63' },
  { label: 'Purple', value: '#9C27B0' },
  { label: 'Deep purple', value: '#673AB7' },
  { label: 'Indigo', value: '#3F51B5' },
  { label: 'Blue', value: '#2196F3' },
  { label: 'Light blue', value: '#03A9F4' },
  { label: 'Cyan', value: '#00BCD4' },
  { label: 'Teal', value: '#009688' },
  { label: 'Green', value: '#4CAF50' },
  { label: 'Light green', value: '#8BC34A' },
  { label: 'Lime', value: '#CDDC39' },
  { label: 'Yellow', value: '#FFEB3B' },
  { label: 'Amber', value: '#FFC107' },
  { label: 'Orange', value: '#FF9800' },
  { label: 'Deep orange', value: '#FF5722' },
  { label: 'Brown', value: '#795548' },
  { label: 'Grey', value: '#9E9E9E' },
  { label: 'Blue grey', value: '#607D8B' },
  { label: 'Black', value: '#000000' },
  { label: 'White', value: '#FFFFFF' },
];

/**
 * A color picker field holds a `#RRGGBB` string. `mode` picks what the popover offers: 'both' (the default) shows
 * "Color list" and "Color wheel" tabs, 'list' or 'wheel' shows only that panel. `colors` is the list, as many as you
 * like (an array, promise, observable or function, like select options): it gains a row for every four colors and
 * scrolls past `listMaxHeight`. Leave it out for a default palette of twelve Material colors. The field shows the
 * label of the color its value matches, or "Custom". `appearance` follows the form field appearances.
 */
export const colorPickerFormConfig: FormConfig = {
  fields: [
    {
      controlType: ControlType.COLOR_PICKER,
      controlName: 'brandColor',
      label: 'Brand color',
      hint: 'Pick from the list or the wheel',
    },
    {
      controlType: ControlType.COLOR_PICKER,
      controlName: 'tagColor',
      label: 'Tag color',
      hint: 'A list of 21 colors, which scrolls',
      mode: 'list',
      colors: manyColors,
      listMaxHeight: '240px',
    },
    {
      controlType: ControlType.COLOR_PICKER,
      controlName: 'accentColor',
      label: 'Accent color',
      hint: 'Only the color wheel',
      mode: 'wheel',
    },
    {
      controlType: ControlType.COLOR_PICKER,
      controlName: 'outlineColor',
      label: 'Outlined color',
      appearance: 'outline',
      mode: 'list',
      colors: [
        { label: 'Sky', value: '#87CEEB' },
        { label: 'Mint', value: '#98FF98' },
        { label: 'Peach', value: '#FFDAB9' },
        { label: 'Lilac', value: '#C8A2C8' },
      ],
    },
    {
      controlType: ControlType.COLOR_PICKER,
      controlName: 'requiredColor',
      label: 'Required color',
      validators: [Validators.required],
    },
    {
      controlType: ControlType.BUTTON,
      label: 'Submit',
    },
  ],
};

/** The popover follows the form's `density`: its form field, buttons, slider and tabs are as compact as the form's */
export const colorPickerDenseFormConfig: FormConfig = {
  density: -3,
  fields: [
    {
      controlType: ControlType.COLOR_PICKER,
      controlName: 'denseColor',
      label: 'Compact color',
      hint: 'The form has density -3, and so does the popover',
    },
  ],
};
