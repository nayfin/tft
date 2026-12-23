import {
  ControlType,
  CrisprControlConfig,
  FieldDescriptors,
  MatFieldProperties,
} from './crispr-field.config';
import { OptionsType, SelectOption } from './select-field.config';

/** A color of the list. `value` is its hex string, `#RRGGBB` (`RRGGBB` and lowercase are accepted and stored as `#RRGGBB`). */
export interface ColorOption extends SelectOption {
  value: string;
}

/** Which tabs the picker offers: both, only the color list, or only the color wheel. */
export type ColorPickerMode = 'both' | 'list' | 'wheel';

export interface ColorPickerFieldConfig
  extends Omit<CrisprControlConfig, 'placeholder'>,
    Omit<FieldDescriptors, 'label' | 'placeholder'>,
    MatFieldProperties {
  controlType: ControlType.COLOR_PICKER;
  /** The field's label, floated above the chosen color like a form field's. It is also the field's accessible name. */
  label?: string;
  /** Shown while no color is chosen */
  placeholder?: string;
  /**
   * What the popover offers: 'both' shows the "Color list" and "Color wheel" tabs, 'list' or 'wheel' shows only
   * that panel, without tabs.
   * @default 'both'
   */
  mode?: ColorPickerMode;
  /**
   * The colors of the list, as many as you like: the list gains a row for every four colors and scrolls when it
   * grows taller than `listMaxHeight`. An array, promise, observable or a function of the form group returning one,
   * like the options of a select. When left out, a palette of twelve Material colors is used (`DEFAULT_COLOR_PALETTE`).
   * The field shows the label of the color its value matches (ignoring case) and "Custom" for any other value.
   */
  colors?: OptionsType<ColorOption>;
  /**
   * The height the list grows to before it scrolls. Any CSS length.
   * @default '320px'
   */
  listMaxHeight?: string;
}

/** The list's colors when the config gives none. */
export const DEFAULT_COLOR_PALETTE: readonly ColorOption[] = [
  { label: 'Red', value: '#C62828' },
  { label: 'Orange', value: '#EF6C00' },
  { label: 'Amber', value: '#FFB300' },
  { label: 'Green', value: '#2E7D32' },
  { label: 'Teal', value: '#00796B' },
  { label: 'Blue', value: '#1565C0' },
  { label: 'Indigo', value: '#3949AB' },
  { label: 'Purple', value: '#6A1B9A' },
  { label: 'Pink', value: '#D81B60' },
  { label: 'Brown', value: '#6D4C41' },
  { label: 'Grey', value: '#757575' },
  { label: 'Black', value: '#212121' },
];

/** The default of `listMaxHeight` */
export const DEFAULT_COLOR_LIST_MAX_HEIGHT = '320px';
