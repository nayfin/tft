# crispr-forms

Config-driven Angular Material form builder. Provide a `FormConfig` object → get a fully rendered, validated form.

## Import
```ts
import { FormConfig, ControlType } from '@tft/crispr-forms';
```
Add `CrisprFormComponent` to your component's `imports` (standalone). `CrisprFormsModule` is deprecated and will be removed in the next major version.

## Template
```html
<crispr-form [config]="config" (submitted)="handleSubmit($event)"></crispr-form>
```

## Loading `[value]`
`[value]` is loaded by the form only (`src/lib/utils/load-value.ts`), when it is built and on each change. Each control remembers the entry it was last loaded with. It is written only when its entry changed since and differs from what it holds, and only written controls emit. So what the user is typing survives, and a fresh copy of the same `[value]` does not reset the form.
- Inside a form, fields must not write `[value]` to their control. A field's `setControlValue` override is for what the control can't hold, such as the labels of options.
- `toControlValue` converts an entry to what the control holds. A field type whose loaded value differs from its control's value needs a case there.
- `src/lib/form/form-value-emissions.spec.ts` pins what `valueChanges` emits for each field type.

## FormConfig shape
```ts
config: FormConfig = {
  autoComplete: 'off',
  validators: [],          // form-level validators
  updateOn: 'change',      // or 'blur', for every field without its own `updateOn`
  debounceTime: 400,       // ms, for INPUT, TEXTAREA and UNIT_CONVERSION; see `src/lib/debounce/`
  errorDictionary: {},     // override error messages
  classes: [],             // CSS classes on form element
  showInvalidErrors: true, // opt in: snack bar listing the invalid fields on an invalid submit (or an InvalidErrorsConfig)
  fields: [ ...fieldConfigs ]
};
```

## Invalid fields
List what is wrong with the form in one place:
- `showInvalidErrors?: boolean | InvalidErrorsConfig` on `FormConfig` (off by default). On an invalid submit (button or `triggerSubmit()`) it opens one `MatSnackBar` (`Fix N field(s) to continue`, a `label: message` list, a Dismiss button). `InvalidErrorsConfig`: `duration` (ms, default 8000, 0 = until dismissed), `maxErrors` (default 5, the rest show as "+N more"), `dismissLabel` (default `'Dismiss'`). A second invalid submit replaces it. It does not move focus.
- `invalidFields` signal on `<crispr-form>`: `InvalidField[]` (`{ path, label, message, errorKey, control }`), one per invalid field in config order, regardless of touched state.
- `invalidSubmit` output: emits the same array when submitted while invalid. `submitted` still fires for every submit.
- `getInvalidFields(config, group, errorDictionary?)` is the pure function behind them. A leaf is named by `label` (else `heading.label`, else `controlName`), groups and lists by `heading.label` (else `controlName`), joined inside-out (`Street in Address`, `Photo in Photos 2`; `itemLabelBuilder(i)` names list items when set). A group's own validator error is listed only when none of its fields are. Messages come from `errorDictionary` before the defaults (`getErrorMessage` from `@tft/form-validation-handler`).
- Processing state: `<crispr-form>` has a `processingState` signal (`'idle' | 'processing' | 'uploading' | 'failed'`, the aggregate of all `IMAGE_UPLOAD` fields incl. sub-groups and list items: `'processing'` if any field is processing, else `'uploading'` if any is uploading, else `'failed'` if any failed, else `'idle'`; a busy field outranks a failed one) and a `processingStateChange` output (changes only, not the initial `'idle'`). `getProcessingState(control)` is the pure function behind them. `IMAGE_UPLOAD` also has `compressionTimeoutMs` (default 30000, 0 disables; failure message "took too long", same `imageProcessingFailed` key), and its processing error comes before the config's validators. `upload` (see `ImageUploadFieldConfig`) uploads the processed file inside the same switchMap as the render and compression, so a new selection, clear, reset, fit toggle or destroy aborts it; while it runs the state is `'uploading'` (`imageUploading` error, also before the config's validators), and a failed upload is `'failed'` with the `imageProcessingFailed` key and a Retry action that re-runs only the upload.
- Code: `src/lib/utils/functions/getInvalidFields.ts`, `src/lib/form/form.component.ts`, `src/lib/form/invalid-fields-snack-bar/`.

## ControlType enum
`INPUT`, `SELECT`, `TEXTAREA`, `CHECKBOX`, `RADIO`, `AUTOCOMPLETE`, `AUTOCOMPLETE_CHIPLIST`,
`DATEPICKER`, `SLIDER`, `BUTTON`, `BUTTON_GROUP`, `COLOR_PICKER`, `HEADING`, `DIVIDER`, `FILE_UPLOAD`, `IMAGE_UPLOAD`,
`MAP`, `UNIT_CONVERSION`, `GROUP_LIST`, `SUB_GROUP`, `CUSTOM`

## Common field config properties (on all control fields)
```ts
{
  controlType: ControlType.INPUT,
  controlName: 'myField',       // key in FormGroup value
  label: 'My Field',
  validators: [Validators.required],
  hint: 'helper text',
  placeholder: 'type here...',
  info: { content: 'tooltip text', tooltipPosition: 'above', iconName: 'info' },
  heading: { label: 'Section Title', typographyClass: 'mat-h2' },
  fieldSuffix: 'kg',
  appearance: 'outline',        // MatFormFieldAppearance
  color: 'primary',             // 'primary' | 'accent' | 'warn'
  classes: ['my-class'],
  hideDisabled: false,          // hide instead of grey-out when disabled
}
```

## Field-specific configs

### INPUT
```ts
{
  controlType: ControlType.INPUT,
  controlName: 'name',
  label: 'Name',
  inputType: 'text' | 'number' | 'email' | 'password' | 'tel' | 'date',
  min: 0, max: 100,             // for number inputs
  valueAsNumber: true,          // only with inputType 'number': control value is a number (empty -> null). Default false = string; maxLength/pattern not applied in this mode
  autoComplete: 'off',
  autoCapitalize: 'off',
  spellcheck: true,
}
```

### SELECT
```ts
{
  controlType: ControlType.SELECT,
  controlName: 'role',
  label: 'Role',
  options: [
    { label: 'Admin', value: 'admin' },
    { label: 'User', value: 'user' },
  ],
}
```

### BUTTON (submit)
```ts
{
  controlType: ControlType.BUTTON,
  label: 'SUBMIT',
  buttonType: 'raised' | 'stroked' | 'flat' | 'icon' | 'fab' | 'mini-fab',
}
```

### TEXTAREA
```ts
{ controlType: ControlType.TEXTAREA, controlName: 'bio', label: 'Bio' }
```

### CHECKBOX
```ts
{ controlType: ControlType.CHECKBOX, controlName: 'agree', label: 'I agree' }
```

### BUTTON_GROUP
```ts
{
  controlType: ControlType.BUTTON_GROUP,
  controlName: 'sunExposure',
  label: 'Sun exposure',      // visible label and accessible name; falls back to heading.label, like radio
  multiple: false,            // true: the value is an array of option values, in the order picked
  appearance: 'fill',         // MatFormFieldAppearance: 'fill' (tonal surface) or 'outline' (tiles). Unset: MAT_FORM_FIELD_DEFAULT_OPTIONS, then 'fill' (injectFormFieldAppearance). Does not follow `multiple`
  columns: 2,                 // grid of N columns; omit for one row of equal-width buttons
  hideSelectionIndicator: false, // multiple mode shows a check / empty circle per button unless true
  hint: 'Pick one',           // shown under the buttons; stays when the error shows below it
  options: [{ label: 'Full Sun', value: 'fullSun', icon: 'sunny', badge: 'Best', disabled: false }],
}
```
Built on `MatButtonToggleGroup`, restyled with `mat.button-toggle-overrides` tokens and plain CSS. The label and hint read Material's form-field tokens (floated label at 0.75 scale, subscript text) and are indented 16px, so they match the form fields. `options` is `OptionsType<ButtonGroupOption>`; a function of the group returning an observable can rebuild options (e.g. badges that follow the selection), and buttons are tracked by `value` so they keep their state. Code: `src/lib/ui/button-group-field/`.

### COLOR_PICKER
```ts
{
  controlType: ControlType.COLOR_PICKER,
  controlName: 'brand',
  label: 'Brand color',
  mode: 'both',               // 'both' (default: "Color list" and "Color wheel" tabs), 'list' or 'wheel' (that panel only, no tabs)
  colors: [{ label: 'Sky', value: '#87CEEB' }], // OptionsType<ColorOption>: array, promise, observable or function of the group. Any number: a row per 4, scrolls past listMaxHeight. Omitted: 12 Material colors (DEFAULT_COLOR_PALETTE)
  listMaxHeight: '320px',     // the height the list grows to before it scrolls (default '320px')
  appearance: 'outline',      // MatFormFieldAppearance, via injectFormFieldAppearance like the other form fields
  hint: 'Shown on the calendar',
}
```
The value is a `#RRGGBB` string (uppercase; `RRGGBB` and lowercase are accepted and stored normalized). No other formats, no alpha. The trigger is a real `mat-form-field` with a read-only combobox input (`ColorTriggerAccessorDirective` keeps the hex out of the input, which shows the color's name, or "Custom") and a CDK overlay dialog with `cdkTrapFocus` (focus returns to the input on close). Picking a list color commits and closes; the wheel commits on OK and Cancel / Escape / a click outside discard. The HSV and hex math is in `src/lib/utils/functions/color.ts`. Chrome colors are `--mat-sys-*` tokens with M3 fallbacks, like the button group. jsdom has no layout, so specs stub `getClientRects` for the focus trap. Code: `src/lib/ui/color-picker-field/`.

### DATEPICKER
```ts
{
  controlType: ControlType.DATEPICKER,
  controlName: 'dob',
  label: 'Date of Birth',
  clearable: true,                    // opt-in small text button (no icon) next to the toggle; shown while the control has a value and is enabled. Default false
  clearButtonLabel: 'Remove date',    // the clear button's visible text. Default 'Clear'
}
```
Clicking the clear button sets the value to `null` and marks the control dirty and touched (so `required` shows its error).
Requires: `date-fns`, `@angular/material-date-fns-adapter`, and `MAT_DATE_LOCALE` provider in your application providers.

### UNIT_CONVERSION
```ts
{
  controlType: ControlType.UNIT_CONVERSION,
  controlName: 'length',
  label: 'Length',
  showUnitSelect: true,               // false: one fixed unit, shown with fieldSuffix
  initialDisplayUnit: 'ft',           // required with showUnitSelect: true
  selectableUnits: () => [{ value: 'ft', label: 'feet' }, { value: 'in', label: 'inch' }],
  // stored value -> number shown in the input. Receives the stored value unchanged (0 stays 0, missing is null).
  initialDisplayValueConversion: (stored, unit) => (stored == null ? null : toDisplay(stored, unit)),
  // number typed in the input -> value stored on the control. Runs on every change by the user, not on load.
  storedValueConversion: (display, unit) => (display === '' || display == null ? null : toStored(display, unit)),
}
```
The user types in the display unit and the control holds the converted stored value. Both conversions may return `null`: return `null` for an empty input when `null` (no measurement) and `0` mean different things.
Loading never writes the control: it keeps exactly the loaded value (or `null`, so a `required` field starts invalid) until the user edits the number or picks a unit. On load it is validated and emitted unchanged, like other fields.
`validators`, `min` and `max` are on the control, so they check the **stored** value (`min` / `max` are in the stored unit). Their messages show under the field with the usual touched rules; a `min` / `max` error's numbers are converted to the selected unit.
The visible inputs follow the control (value and disabled state) through an invisible bridge element (`control-bridge.directive.ts`).

### HEADING / DIVIDER
```ts
{ controlType: ControlType.HEADING, label: 'Section Title', typographyClass: 'mat-h2' }
{ controlType: ControlType.DIVIDER }
```

### SUB_GROUP
Nests a sub-FormGroup within the form:
```ts
{
  controlType: ControlType.SUB_GROUP,
  controlName: 'address',
  fields: [ ...nestedFieldConfigs ]
}
```

## Advanced: computeValue (derived fields)
Reactively compute a field's value from other fields using RxJS:
```ts
{
  controlType: ControlType.INPUT,
  controlName: 'product',
  label: 'Product (A × B)',
  computeValue: (group: FormGroup) =>
    combineLatest([
      group.get('factorA').valueChanges,
      group.get('factorB').valueChanges,
    ]).pipe(map(([a, b]) => a * b))
}
```

## Advanced: disabledCallback (reactive disable/hide)
```ts
{
  controlType: ControlType.INPUT,
  controlName: 'myField',
  label: 'Conditionally Disabled',
  hideDisabled: true,   // hide instead of just disable
  disabledCallback: (group: FormGroup) =>
    group.get('enabler').valueChanges.pipe(map(val => val !== 'enable'))
}
```
For multiple triggers, use `combineLatest` in the callback.

## Adding a custom field type
1. `npx nx g @nx/angular:component libs/crispr-forms/src/lib/ui/<name>/<name>`
2. Create `libs/crispr-forms/src/lib/utils/models/<name>.config.ts` extending `CrisprControlConfig`
3. Add to `ControlType` enum and `AnyFieldConfig` union in `crispr-field.config.ts`
4. Map in `libs/crispr-forms/src/lib/field-component-map.const.ts`, lazily via `import()`
5. Export the component from `src/lib/ui/public-api.ts` as a type only (`export type { ... }`). Field components must not be value exports of the entry point, or Rollup inlines the lazy chunks and the optional packages (`@angular/google-maps`, `browser-image-compression`, `@angular/material-date-fns-adapter`) end up in the main bundle. The `no-restricted-syntax` override in `libs/crispr-forms/.eslintrc.json` guards this: add the new field folder to its list
6. Give every `<button>` in the new field's template an explicit `type` (see "Buttons in templates")

## Buttons in templates
Every `<button>` in the library's templates, inline templates included, must set `type` explicitly. A button without a `type` is a submit button, so inside `<crispr-form>` a click submits the whole form: `submitted` and `invalidSubmit` fire, the invalid-fields snack bar opens, every field shows its errors, and an app that feeds the submitted value back into the form can lose text typed right afterwards.
- Use `type="button"` for anything that must not submit: edit, delete, add, clear, select, toggles and menu triggers.
- Use `type="submit"` only when the button is meant to submit, as the `BUTTON` field's submit type and the form's hidden submit trigger do.
- `src/lib/button-types.spec.ts` scans every template under `libs/crispr-forms/src` and fails with `file:line` for any button without a `type`, `[type]` or `[attr.type]`. If it fails, fix the template, do not weaken the scanner.

## Type strictness
The library, spec (`crispr-forms:typecheck`) and `crispr-forms-testing` builds use `strict`, `noImplicitOverride`, `noImplicitReturns` and `noFallthroughCasesInSwitch`. Lint fails on `@typescript-eslint/no-explicit-any`, `no-non-null-assertion` and `no-unused-vars`.
- No `!`, `prop!:`, `as any`, `$any()` or `@ts-ignore`/`@ts-expect-error`. Fix the type, guard, initialize, use `input.required`/`viewChild.required`, or `takeUntilDestroyed` instead of a stored subscription.
- Guards: at init or config time (a missing control, an unknown `controlType`), throw a named error where the old code would have thrown a TypeError. In event handlers (clicks, keys, async callbacks) where the field simply has nothing to act on, a no-op guard is fine.
- An optional config property bound to a Material input resolves `undefined` the way the Material component does (e.g. `injectFormFieldAppearance` in `src/lib/ui/form-field-appearance.ts`), never with a hardcoded fallback that changes behaviour. Where a Material input can't take `undefined`, bind conditionally (see `pattern` in the input field's template).
- Public config model types (`src/lib/utils/models/`) must not get stricter for consumers. Where they keep `any`, it sits behind `// eslint-disable-next-line @typescript-eslint/no-explicit-any -- public config type; narrowing breaks consumers`.
- Specs use `src/test-helpers.ts` (`present`, `getControl`, `query`) to narrow nullable values; it is excluded from the library build.

## Export skill
`libs/crispr-forms/export-skill/` contains the published skill docs:
- `SKILL.md` — feature narrative, usage examples, guidelines
- `models.md` — TypeScript interfaces for all field configs

**Whenever a new feature or field config property is added to this library, update both files** to reflect the change: add or extend the relevant interface in `models.md` and add a usage example / explanation in `SKILL.md`.

## Key files
- `libs/crispr-forms/src/lib/utils/models/crispr-field.config.ts` — FormConfig, ControlType, base interfaces
- `libs/crispr-forms/src/lib/utils/models/` — per-field config interfaces
- `libs/crispr-forms/src/lib/ui/` — individual field components
- `libs/crispr-forms/src/lib/field-component-map.const.ts` — ControlType → component mapping
- `apps/documentation/src/app/crispr-forms-demo/fields/` — field usage examples
- `apps/documentation/src/app/crispr-forms-demo/features/` — advanced feature examples (computed, disabled, validators)
