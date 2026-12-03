/**
 * Helpers for the crispr-forms specs. Like `test-setup.ts`, this file is excluded from the library build
 * (tsconfig.lib.json); the specs import it directly.
 *
 * Each one throws, failing the test with a message, where the code it replaces would have read a property of
 * `null` and failed with a TypeError.
 */
import { AbstractControl } from '@angular/forms';

/** Returns the value, or throws when it is null or undefined */
export function present<T>(
  value: T | null | undefined,
  description: string
): T {
  if (value === null || value === undefined) {
    throw new Error(`Expected ${description}, got ${value}`);
  }
  return value;
}

/** The control at `path` under `control` (as `control.get(path)` finds it), or throws when there is none */
export function getControl(
  control: AbstractControl,
  path: string | (string | number)[]
): AbstractControl {
  return present(control.get(path), `a control at "${path}"`);
}

/** The first element under `root` that matches `selector`, or throws when there is none */
export function query<E extends Element = HTMLElement>(
  root: ParentNode,
  selector: string
): E {
  return present(
    root.querySelector<E>(selector),
    `an element matching "${selector}"`
  );
}
