import type { MatFormFieldAppearance } from '@angular/material/form-field';
import {
  ControlType,
  CrisprControlConfig,
  FieldDescriptors,
} from './crispr-field.config';
import { OptionsType, SelectOption } from './select-field.config';

export interface ButtonGroupOption extends SelectOption {
  /** Material icon name shown before the label */
  icon?: string;
  /** Short text at the end of the button, e.g. "Primary" */
  badge?: string;
  disabled?: boolean;
}

export interface ButtonGroupFieldConfig
  extends Omit<CrisprControlConfig, 'placeholder'>,
    Omit<FieldDescriptors, 'label' | 'placeholder' | 'fieldSuffix'> {
  controlType: ControlType.BUTTON_GROUP;
  /**
   * The visible label of the button group. It is also the group's accessible name.
   * When it is omitted, the group is named by `heading.label` if there is one, like radio.
   */
  label?: string;
  options: OptionsType<ButtonGroupOption>;
  /**
   * The value is an array of option values when true.
   * @default false
   */
  multiple?: boolean;
  /**
   * Uses the form field appearance names, so a button group can match the form fields next to it:
   * 'fill' is one tonal surface whose selected button becomes a pill, 'outline' is separate outlined tiles.
   * When left out it follows the app's `MAT_FORM_FIELD_DEFAULT_OPTIONS`, then 'fill', like the form fields.
   */
  appearance?: MatFormFieldAppearance;
  /**
   * Lays the buttons out in a grid with this many columns.
   * When left out, all buttons sit in one row at equal widths.
   */
  columns?: number;
  /**
   * Hide the check indicator shown in multiple mode.
   * @default false
   */
  hideSelectionIndicator?: boolean;
}
