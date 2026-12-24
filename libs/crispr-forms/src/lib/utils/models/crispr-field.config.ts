import { FormGroup, ValidatorFn } from '@angular/forms';
import { Observable } from 'rxjs';
import { TooltipPosition } from '@angular/material/tooltip';
import { MatFormFieldAppearance } from '@angular/material/form-field';

import { ErrorDictionary } from '@tft/form-validation-handler';

import type {
  SelectFieldConfig,
  HeadingConfig,
  ButtonConfig,
  ButtonGroupFieldConfig,
  ColorPickerFieldConfig,
  DatepickerFieldConfig,
  InputFieldConfig,
  CheckboxFieldConfig,
  TextareaFieldConfig,
  AutocompleteFieldConfig,
  FormGroupListConfig,
  AutocompleteChiplistFieldConfig,
  SliderFieldConfig,
  DividerConfig,
  SelectOption,
  RadioFieldConfig,
  ImageUploadFieldConfig,
  FileUploadFieldConfig,
  UnitConversionFieldConfig,
  MapFieldConfig,
  InvalidErrorsConfig,
} from '../models';

import { ThemePalette } from '@angular/material/core';

// export type ControlType = keyof typeof FIELD_COMPONENTS;
export enum ControlType {
  AUTOCOMPLETE = 'autocomplete',
  AUTOCOMPLETE_CHIPLIST = 'autocompleteChiplist',
  BUTTON = 'button',
  BUTTON_GROUP = 'buttonGroup',
  CHECKBOX = 'checkbox',
  COLOR_PICKER = 'colorPicker',
  CUSTOM = 'custom',
  DATEPICKER = 'datepicker',
  DIVIDER = 'divider',
  FILE_UPLOAD = 'fileUpload',
  GROUP_LIST = 'groupList',
  HEADING = 'heading',
  IMAGE_UPLOAD = 'imageUpload',
  INPUT = 'input',
  MAP = 'map',
  RADIO = 'radio',
  SELECT = 'select',
  SLIDER = 'slider',
  SUB_GROUP = 'subGroup',
  TEXTAREA = 'textarea',
  UNIT_CONVERSION = 'unitConversion',
}

/**
 * The base interface for all the fields in the form's config
 */
export interface CrisprFieldConfig {
  controlType?: ControlType;
  classes?: string[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- public config type; narrowing breaks consumers
  component?: any; // TODO: Define this better
  /**
   * An explicit test id, rendered as the field's `data-testid` attribute.
   * Overrides the id derived from `controlName` (a `testIdPrefix` from a parent group/list is still applied).
   * Useful for fields without a `controlName`, such as buttons.
   */
  testId?: string;
}

/**
 * A utility type that returns the keys of a type if one is passed otherwise return string type
 */
type RestrictedControlName<M> = M extends null ? string : keyof M;
/** When what the user enters reaches the control */
export type UpdateOn = 'change' | 'blur';

/**
 * The base interface for all control configs
 */
export interface CrisprControlConfig<M = null> extends CrisprFieldConfig {
  controlName: RestrictedControlName<M>;
  controlType: ControlType;
  validators?: ValidatorFn[];
  /**
   * When what the user enters reaches the control: on each change, or when the input is left (or the form
   * submitted). Overrides the form's `updateOn`. Angular's `updateOn` of the control.
   * Values the field sets itself, such as a picked option of an autocomplete, are not held back.
   * @default 'change'
   */
  updateOn?: UpdateOn;
  computeValue?: (group: FormGroup) => Observable<unknown>;
  disabledCallback?: (group: FormGroup) => Observable<boolean>;
  /**
   * Hide the control when disabled
   * @default false
   */
  hideDisabled?: boolean;
  heading?: HeadingConfig;
  hint?: string;
}

/**
 * Holds properties for control fields that describe field behavior to users
 */
export interface FieldDescriptors {
  label: string;
  info?: Info;
  fieldSuffix?: string;
  placeholder?: string;
}

export interface MatFieldProperties {
  appearance?: MatFormFieldAppearance;
  color?: ThemePalette;
}

export interface Info {
  content: string;
  tooltipPosition?: TooltipPosition;
  iconName?: string;
}

// TODO: having AnyFieldConfig as the default for C seems redundant and silly
// C is unconstrained, like FormConfig's, so `FormConfig<C>` can pass its C through without narrowing what consumers may use
export interface AbstractGroupConfig<C = AnyFieldConfig> {
  // this union is needed, it joins any custom config provided by users to our default config options
  fields?: (AnyFieldConfig | C)[];
}
export interface FormConfig<C = AnyFieldConfig> extends AbstractGroupConfig<C> {
  classes?: string[];
  errorDictionary?: ErrorDictionary;
  autoComplete?: string;
  /** @deprecated use autoComplete */
  autocomplete?: string;
  validators?: ValidatorFn[];
  /**
   * The `updateOn` of every field that does not set its own.
   * @default 'change'
   */
  updateOn?: UpdateOn;
  /**
   * How long typing has to pause, in ms, before an `INPUT`, `TEXTAREA` or `UNIT_CONVERSION` field emits the value.
   * The control has the value and is validated on every keystroke. Leaving the input and submitting emit at once.
   * A field's own `debounceTime` wins; `updateOn: 'blur'` wins over both.
   */
  debounceTime?: number;
  /**
   * Angular Material density scale applied to all form fields.
   * 0 = default size, -5 = most compact.
   */
  density?: 0 | -1 | -2 | -3 | -4 | -5;
  /**
   * Opt in to a snack bar that lists the invalid fields, with their error messages, when the user submits an invalid form.
   * `true` uses the defaults, an object adjusts them. Off by default. Only one snack bar is open at a time.
   */
  showInvalidErrors?: boolean | InvalidErrorsConfig;
}
/**
 * Configuration for SubGroup components
 */
export interface SubGroupConfig
  extends CrisprControlConfig,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- public config type; narrowing breaks consumers
    AbstractGroupConfig<any> {
  controlType: ControlType.SUB_GROUP;
}

export type AnyFieldConfig =
  | InputFieldConfig
  | SelectFieldConfig
  | RadioFieldConfig
  | ButtonGroupFieldConfig
  | ColorPickerFieldConfig
  | FormGroupListConfig
  | SubGroupConfig
  | AutocompleteFieldConfig
  | AutocompleteChiplistFieldConfig
  | TextareaFieldConfig
  | CheckboxFieldConfig
  | DatepickerFieldConfig
  | MapFieldConfig
  | SliderFieldConfig
  | FileUploadFieldConfig
  | ImageUploadFieldConfig
  | HeadingConfig
  | ButtonConfig
  | DividerConfig
  | UnitConversionFieldConfig;
// | CustomFieldConfig;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- public config type; narrowing breaks consumers
export type ControlValue<T = any> =
  | boolean
  | string
  | number
  | Date
  | SelectOption
  | SelectOption[]
  | ControlGroupValue
  | T;

export type ControlGroupValue = { [key: string]: ControlValue };
