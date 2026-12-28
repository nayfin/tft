import {
  AnyFieldConfig,
  ControlType,
  ControlValue,
  FormGroupListConfig,
  SelectOption,
  SubGroupConfig,
} from '../models';
import { isControlConfig } from './isControlConfig';

/**
 * Converts the value a field is loaded with to the value its control holds. They differ only for an autocomplete
 * and a chiplist, which are loaded with options (they show their labels and images) and report the options' values, so
 * this also converts those nested in sub groups and group lists. The loaded value is not modified.
 *
 * The config decides what is an option. An option's value can be any object, so the entries can't be told apart
 * by their shape.
 */
export function toControlValue(
  fieldConfig: AnyFieldConfig,
  value: ControlValue
): ControlValue {
  switch (fieldConfig.controlType) {
    case ControlType.AUTOCOMPLETE:
      return value ? (value as SelectOption).value || '' : value;
    case ControlType.AUTOCOMPLETE_CHIPLIST:
      return Array.isArray(value)
        ? value.map((option: SelectOption) => option.value)
        : value;
    case ControlType.SUB_GROUP:
      return toGroupValue((fieldConfig as SubGroupConfig).fields, value);
    case ControlType.GROUP_LIST: {
      const { itemConfig } = fieldConfig as FormGroupListConfig;
      return Array.isArray(value)
        ? value.map((item) => toGroupValue(itemConfig.fields, item))
        : value;
    }
    default:
      return value;
  }
}

/** `toControlValue` for each field of a group. */
export function toGroupValue(
  fields: AnyFieldConfig[] | undefined,
  value: ControlValue
): ControlValue {
  if (!value || typeof value !== 'object') return value;
  const groupValue = { ...value };
  (fields ?? []).forEach((field) => {
    if (!isControlConfig(field) || !(field.controlName in value)) return;
    const { controlName } = field;
    if (
      field.controlType === ControlType.AUTOCOMPLETE_CHIPLIST &&
      value[controlName] === undefined
    ) {
      // patching a group with an undefined entry would set the control to undefined
      delete groupValue[controlName];
    } else {
      // from the loaded value, so fields that share a controlName don't convert it twice
      groupValue[controlName] = toControlValue(
        field as AnyFieldConfig,
        value[controlName]
      );
    }
  });
  return groupValue;
}
