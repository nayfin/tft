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

/** A copy of the entry the form last loaded into the control, if any. */
export function getLoadedEntry(control: AbstractControl): unknown {
  return loadedEntries.get(control);
}

/** Whether the form has loaded the control, but not with this null: its entry was left out, which is no change. */
export function isOmitted(control: AbstractControl, entry: unknown): boolean {
  return (
    (entry === null || entry === undefined) &&
    loadedEntries.has(control) &&
    !isLoadedWith(control, entry)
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
    // the control of a repeated controlName is built from the last field
    const field = (fields ?? [])
      .filter(
        (config) => isControlConfig(config) && config.controlName === name
      )
      .at(-1);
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
  if (!isGiven || isLoadedWith(control, entry ?? null)) return [];
  const isFirst = !loadedEntries.has(control);
  const previous = loadedEntries.get(control);
  loadedEntries.set(control, copyValue(entry ?? null));

  if (field?.controlType === ControlType.GROUP_LIST && Array.isArray(entry)) {
    return writeItems(
      field as FormGroupListConfig,
      entry,
      control as FormArray<FormGroup>
    );
  }
  const toHeld = (loaded: unknown): unknown =>
    (field ? toControlValue(field, loaded) : loaded) ?? null;
  const held = toHeld(entry);
  // an option with a new label has the same value, which must not replace the one the user picked
  const isChanged = isFirst || !sameContent(toHeld(previous), held);
  if (!isChanged || sameContent(control.value, held)) return [];
  control.patchValue(held, { emitEvent: false });
  return [control];
}

/**
 * Loads the entries into the items by position, after making room for them: items that were loaded and are no longer
 * in `entries` are removed, and new items are added. Items the user added stay until `entries` has one for them.
 */
function writeItems(
  { itemConfig }: FormGroupListConfig,
  entries: ControlValue[],
  array: FormArray<FormGroup>
): AbstractControl[] {
  const loaded = array.controls.filter((item) => loadedEntries.has(item));
  const removed = pickLast(loaded, loaded.length - entries.length, (item) =>
    entries.some((entry) => isLoadedWith(item, entry))
  );
  removed.forEach((item) =>
    array.removeAt(array.controls.indexOf(item), { emitEvent: false })
  );
  const added = pickLast(
    entries.map((_entry, i) => i),
    entries.length - array.length,
    (i) => array.controls.some((item) => isLoadedWith(item, entries[i]))
  );
  added
    .sort((a, b) => a - b)
    .forEach((i) =>
      array.insert(
        i,
        createControlForType(itemConfig, entries[i]) as FormGroup,
        {
          emitEvent: false,
        }
      )
    );
  // new items already hold their entries, so for them this only remembers those
  const written = entries.flatMap((entry, i) => {
    const item = array.at(i);
    loadedEntries.set(item, copyValue(entry));
    return writeEntries(itemConfig.fields, entry, item);
  });
  const isResized = removed.length > 0 || added.length > 0;
  // a written control also makes the list emit
  return isResized && !written.length ? [array] : written;
}

/**
 * The last `count` candidates that are not matched, so that the matched ones keep their item. Takes matched ones too
 * when there are not enough others, as with equal items.
 */
function pickLast<T>(
  candidates: T[],
  count: number,
  isMatched: (candidate: T) => boolean
): T[] {
  if (count <= 0) return [];
  return [
    ...candidates.filter(isMatched),
    ...candidates.filter((candidate) => !isMatched(candidate)),
  ].slice(-count);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object') return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Copies arrays, plain objects and Dates, so a later mutation of them is seen as a change. Keeps other objects.
 * `copies` holds the copies made so far, for a value that refers to itself.
 */
function copyValue(value: unknown, copies = new Map<unknown, unknown>()) {
  if (copies.has(value)) return copies.get(value);
  if (value instanceof Date) return new Date(value.getTime());
  if (Array.isArray(value)) {
    const copy: unknown[] = [];
    copies.set(value, copy);
    value.forEach((entry) => copy.push(copyValue(entry, copies)));
    return copy;
  }
  if (!isPlainObject(value)) return value;
  const copy: Record<string, unknown> = {};
  copies.set(value, copy);
  Object.keys(value).forEach((key) => {
    copy[key] = copyValue(value[key], copies);
  });
  return copy;
}

function hasIsEqual(
  value: unknown
): value is { isEqual(other: unknown): boolean } {
  return typeof (value as { isEqual?: unknown } | null)?.isEqual === 'function';
}

/**
 * Whether two values have the same content. Class instances are compared with their `isEqual` method, which Firestore's
 * types such as Timestamp have, or else by reference, such as a File. `compared` holds the pairs being compared, for
 * values that refer to themselves.
 */
export function sameContent(
  a: unknown,
  b: unknown,
  compared = new Map<unknown, unknown>()
): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (compared.get(a) === b) return true;
  compared.set(a, b);
  if (Array.isArray(a) && Array.isArray(b)) {
    return (
      a.length === b.length && a.every((v, i) => sameContent(v, b[i], compared))
    );
  }
  if (a instanceof Date && b instanceof Date) {
    return Object.is(a.getTime(), b.getTime());
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    return Object.keys({ ...a, ...b }).every((key) =>
      sameContent(a[key], b[key], compared)
    );
  }
  return (
    Object.getPrototypeOf(a) === Object.getPrototypeOf(b) &&
    hasIsEqual(a) &&
    a.isEqual(b)
  );
}
