/**
 * Loads `[value]` of `<crispr-form>` into the form's controls. Each control remembers the entry it was last loaded
 * with, so loading is idempotent: an entry a control already got is not written again, whoever passes it. That keeps
 * what the user has done since, including text they are still typing. Not part of the public API.
 */
import { AbstractControl, FormArray, FormGroup } from '@angular/forms';
import {
  AnyFieldConfig,
  ControlType,
  ControlValue,
  FormGroupListConfig,
  SubGroupConfig,
} from './models';
import { createControlForType } from './functions/createControlForType';
import { isControlConfig } from './functions/isControlConfig';
import { toControlValue } from './functions/toControlValue';

/** A copy of the entry each control was last loaded with */
const loadedEntries = new WeakMap<AbstractControl, unknown>();

/** Whether the form has loaded this entry into the control. The control may have changed since. */
export function isLoadedWith(
  control: AbstractControl,
  entry: unknown
): boolean {
  return (
    loadedEntries.has(control) && sameContent(loadedEntries.get(control), entry)
  );
}

/**
 * Loads the entries of `value` into the group's controls. Every control has its new value before the first one emits,
 * so no `valueChanges` reports a mix of old and new.
 */
export function loadValue(
  fields: AnyFieldConfig[] | undefined,
  value: ControlValue,
  group: FormGroup
) {
  writeEntries(fields, value, group).forEach((control) =>
    control.updateValueAndValidity()
  );
}

/** Writes what is new without events, and returns the controls that changed. An omitted entry is left alone. */
function writeEntries(
  fields: AnyFieldConfig[] | undefined,
  value: ControlValue,
  group: FormGroup
): AbstractControl[] {
  if (!value || typeof value !== 'object') return [];
  return Object.keys(value).flatMap((name) => {
    const control = group.controls[name];
    if (!control) return [];
    const field = (fields ?? []).find(
      (config) => isControlConfig(config) && config.controlName === name
    );
    return writeEntry(field, value[name], control);
  });
}

function writeEntry(
  field: AnyFieldConfig | undefined,
  entry: ControlValue,
  control: AbstractControl
): AbstractControl[] {
  // as in Angular's patchValue, null does not clear a group or an array
  const isContainer =
    control instanceof FormGroup || control instanceof FormArray;
  if (isContainer && (entry === null || entry === undefined)) return [];
  if (field?.controlType === ControlType.SUB_GROUP) {
    return writeEntries(
      (field as SubGroupConfig).fields,
      entry,
      control as FormGroup
    );
  }
  // a chiplist tells a value that was not given from null, which clears it
  const isGiven =
    entry !== undefined ||
    field?.controlType !== ControlType.AUTOCOMPLETE_CHIPLIST;
  if (!isGiven || isLoadedWith(control, entry)) return [];
  loadedEntries.set(control, copyValue(entry));

  if (field?.controlType === ControlType.GROUP_LIST && Array.isArray(entry)) {
    return writeItems(
      field as FormGroupListConfig,
      entry,
      control as FormArray<FormGroup>
    );
  }
  const held = field ? toControlValue(field, entry) : entry;
  if (sameContent(control.value, held)) return [];
  control.patchValue(held, { emitEvent: false });
  return [control];
}

/** Loads the items in place, or builds new ones when their number changed. */
function writeItems(
  { itemConfig }: FormGroupListConfig,
  entries: ControlValue[],
  array: FormArray<FormGroup>
): AbstractControl[] {
  const isResized = entries.length !== array.length;
  if (isResized) {
    array.clear({ emitEvent: false });
    entries.forEach((entry) =>
      array.push(createControlForType(itemConfig, entry) as FormGroup, {
        emitEvent: false,
      })
    );
  }
  // new items already hold their entries, so for them this only remembers those
  const written = entries.flatMap((entry, i) =>
    writeEntries(itemConfig.fields, entry, array.at(i))
  );
  return isResized ? [array] : written;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Copies arrays, plain objects and Dates, so a later mutation of them is seen as a change. Keeps other objects. */
function copyValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(copyValue);
  if (value instanceof Date) return new Date(value.getTime());
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, copyValue(entry)])
  );
}

/** Whether two values have the same content. Class instances other than Date, such as a File, compare by reference. */
export function sameContent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => sameContent(v, b[i]));
  }
  if (a instanceof Date && b instanceof Date) {
    return Object.is(a.getTime(), b.getTime());
  }
  return (
    isPlainObject(a) &&
    isPlainObject(b) &&
    Object.keys({ ...a, ...b }).every((key) => sameContent(a[key], b[key]))
  );
}
