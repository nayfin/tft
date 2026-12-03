import { computed, inject, Signal } from '@angular/core';
import {
  MAT_FORM_FIELD_DEFAULT_OPTIONS,
  MatFormFieldAppearance,
} from '@angular/material/form-field';

/** MatFormField's own default appearance, which it uses when neither the input nor the app's defaults set one */
const MAT_FORM_FIELD_DEFAULT_APPEARANCE: MatFormFieldAppearance = 'fill';

/**
 * Resolves a field's configured appearance the way MatFormField resolves its `appearance` input:
 * an unset one falls back to the app's `MAT_FORM_FIELD_DEFAULT_OPTIONS`, then to `fill`.
 * Binding the result instead of a possibly undefined appearance keeps the form field typed without overriding an app's defaults.
 * Call it in an injection context (a field initializer).
 */
export function injectFormFieldAppearance(
  appearance: () => MatFormFieldAppearance | undefined
): Signal<MatFormFieldAppearance> {
  const defaults = inject(MAT_FORM_FIELD_DEFAULT_OPTIONS, { optional: true });
  return computed(
    () =>
      appearance() || defaults?.appearance || MAT_FORM_FIELD_DEFAULT_APPEARANCE
  );
}
