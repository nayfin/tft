import { FieldDescriptors, MatFieldProperties, CrisprControlConfig, ControlType } from './crispr-field.config';

export interface TextareaFieldConfig extends CrisprControlConfig,
  FieldDescriptors,
  MatFieldProperties {
  controlType: ControlType.TEXTAREA;
  rows?: number;
  /** How long typing has to pause, in ms, before the value is emitted. Overrides the form's; 0 turns it off. */
  debounceTime?: number;
}
