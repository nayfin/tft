# crispr-forms-testing

Playwright helpers and field test factories for testing forms built with `@tft/crispr-forms`.

## Setup

### 1. Load the Angular JIT compiler
The lib re-exports `@angular/compiler` automatically when you import from it. You do NOT need a separate fixture file — just import directly:

```ts
import { testField, getMatFormField } from '@tft/crispr-forms-testing';
```

If you are NOT importing from this lib in a given file, add this at the top of your Playwright setup or fixture:
```ts
import '@angular/compiler';
```

### 2. Use `testField` to generate standard assertions from a config
```ts
import { test } from '@playwright/test';
import { testField } from '@tft/crispr-forms-testing';
import { myFormConfig } from './my-form.config';

test.describe('My Form', () => {
  test.beforeEach(async ({ page }) => page.goto('/my-form'));
  for (const field of myFormConfig.fields) {
    testField(field);
  }
});
```

## testId attribute pattern

Every crispr-forms field has `data-testid` set automatically. The value is the full control path:

| Context | testId value |
|---------|-------------|
| Top-level field `firstName` | `firstName` |
| In a subGroup `address` | `address.firstName` |
| In a formGroupList `contacts` at index 2 | `contacts[2].firstName` |
| Doubly-nested | `contacts[2].address.city` |

## Helper functions

### Locators
- `getMatFormField(page, testId)` — the root element with `data-testid` (usually `mat-form-field`, `mat-checkbox`, or `mat-slider`)
- `getInput(page, testId)` — `input` inside the field
- `getLabel(page, testId)` — `mat-label` inside the field
- `getHint(page, testId)` — `mat-hint` inside the field
- `getMatSelect(page, testId)` — `mat-select` inside a select field
- `getCheckbox(page, testId)` — `mat-checkbox` element
- `getRadioGroup(page, testId)` — the `mat-radio-group` of a radio field
- `getRadioOption(page, testId, optionLabel)` — the radio input of one option, by exact label (assert `toBeChecked()` on it)
- `getButtonGroup(page, testId)` — the `mat-button-toggle-group` of a button group field
- `getButtonGroupOption(page, testId, optionLabel)` — the `mat-button-toggle` of one option, by exact label (has `mat-button-toggle-checked` while selected; click or focus the `button` inside it)
- `getButtonGroupHint(page, testId)` — the hint under a button group (it has no `mat-hint`)
- `getColorPicker(page, testId)` — the `mat-form-field` of a color picker field (its trigger)
- `getColorPickerInput(page, testId)` — its read-only input, whose value is the color's label (or "Custom"); the hex is in `.crispr-color-picker-hex`
- `getColorPickerPanel(page, testId)` — the popover (`role="dialog"`, `data-testid` `<testId>-panel`), in the overlay and only present while open
- `getImageUpload(page, testId)` — the root of an image upload field, of either variant (`mat-form-field` or the inline container)
- `getImageUploadImage(page, testId)` — the `img` in the field's box: the selected or initial image, or the `placeholderImageUrl` while there is none (none for the dropzone)
- `getImageUploadAction(page, testId, action, config)` — an action over the image, `'edit' | 'remove' | 'undo' | 'fit' | 'crop' | 'retry'`, by its accessible name `<text> <label>`; `config` is the field's config or `{ label }` (the config's texts override the defaults). Hover the image (`getImageUploadImage(...).hover()`) before clicking one: they are revealed on hover. Which actions exist depends on the field's state
- `getAutocompleteInput(page, testId)` — the visible `role="textbox"` input in autocomplete (NOT the hidden formControlName anchor)
- `getError(page, testId, fieldType?)` — the `<p class="tft-control-error">` paragraph. `fieldType` defaults to `'input'`; pass the field's kebab-case type for other fields (e.g. `'select'`, `'autocomplete'`, `'autocomplete-chiplist'`, `'checkbox'`, `'datepicker'`, `'textarea'`, `'radio'`, `'button-group'`, `'color-picker'`, `'image-upload'`)

### Actions
- `touchInput(page, testId)` — click + Tab to blur
- `touchSelect(page, testId)` — open + Escape + Tab (Tab is required; Escape alone does not fire blur)
- `touchCheckbox(page, testId)` — click + click + Tab (leaves unchecked, triggers requiredTrue)
- `touchAutocomplete(page, testId)` — click visible input + Tab
- `touchDatepicker(page, testId)` — click input + Tab
- `openSelect(page, testId)` — clicks mat-select to open panel
- `selectRadioOption(page, testId, optionLabel)` — clicks the visible `mat-radio-button` with that label
- `selectButtonGroupOption(page, testId, optionLabel)` — clicks the option's button (in multiple mode a second click unselects it)
- `openColorPicker(page, testId)` — clicks the picker and waits for its popover
- `selectColorPickerSwatch(page, testId, colorLabel)` — picks a color of the list by exact label (opens the popover when closed; it closes on the pick)
- `selectImage(page, testId, file)` — sets the image field's hidden file input (a path or `{ name, mimeType, buffer }`)
- `waitForImageIdle(page, testId, timeout?)` — waits until no progress scrim is over the image; call it after `selectImage`
- `selectOption(page, testId, optionLabel)` — opens select and clicks the option
- `submitForm(page, nth?)` — programmatically clicks crispr-form's hidden submit button (index `nth`, defaults to 0)

## Known quirks

### Autocomplete and chiplist: use submitForm() to trigger errors
Both fields use a hidden `display:none` `[formControlName]` anchor for validation. The visible input has no validators. Blurring the visible input does NOT touch the hidden control. Use `submitForm()` instead — it fires `ControlErrorsFormDirective.submit$` which forces all controls to display errors regardless of touched state.

### submitForm() must use page.evaluate
The hidden submit button is `display:none`, so Playwright pointer events can't reach it. `submitForm()` calls `document.querySelector('[data-testid="submit-trigger"]').click()` via `page.evaluate`.

### touchSelect() requires Tab after Escape
Pressing Escape dismisses the mat-select panel but leaves the trigger element focused. `ControlErrorsDirective` listens for `blur` events. Without the Tab press, no blur fires and the error never appears.

### getError() targets the inner <p>, not the host element
`tft-control-error` host elements are always in the DOM (even when empty). Autocomplete/chiplist render two of them (one per internal input). Targeting `p.tft-control-error` (the inner paragraph, only present when there is error text) avoids Playwright strict-mode failures.

### Slider: plain <label>, not mat-label
Slider is not inside a `mat-form-field`, so it uses a plain `<label>`. `getLabel()` (which queries `mat-label`) won't work — query `.locator('label')` on the slider host instead.

### Slider: min/max are native HTML attributes
Read `min`/`max` from `input[matSliderThumb]` native HTML attributes, not `aria-valuemin`/`aria-valuemax`.

### Radio: required tests skip a preselected radio
A radio can't be unselected through the UI, so `testRadioField` skips its required tests when an option is already checked (an initial value). Options that are an observable, promise or function are not checked by the factory (like select).

### Button group: required tests skip a preselected group
`testButtonGroupField` skips its required tests when an option is already selected (an initial value). Options that are an observable, promise or function are not checked by the factory (like select and radio).

### Unit conversion: required errors are not testable
The `displayValueControl` (visible input) is separate from the `[formControlName]` that holds validators. Validation errors are never wired to the visible input, so required error tests are not possible for this field type.

## Field test factories

Each factory registers Playwright `test()` calls conditioned on the config:

| Factory | Config type | Tests generated |
|---------|-------------|-----------------|
| `testInputField` | `InputFieldConfig` | label, input type, placeholder, hint, required, min, max, maxLength |
| `testTextareaField` | `TextareaFieldConfig` | label, hint, required |
| `testCheckboxField` | `CheckboxFieldConfig` | label, requiredTrue error |
| `testSelectField` | `SelectFieldConfig` | label, hint, options count, select option, required |
| `testDatepickerField` | `DatepickerFieldConfig` | label, hint, toggle button, required |
| `testSliderField` | `SliderFieldConfig` | renders, label, min, max |
| `testAutocompleteField` | `AutocompleteFieldConfig` | label, hint, dropdown, select option, required (via submitForm) |
| `testAutocompleteChiplistField` | `AutocompleteChiplistFieldConfig` | label, hint, type+see options, add chip, remove chip, minArrayLength error |
| `testFileUploadField` | `FileUploadFieldConfig` | label, drop zone text, select button |
| `testUnitConversionField` | `UnitConversionFieldConfig` | label, number input, unit select |
| `testRadioField` | `RadioFieldConfig` | group renders, label + accessible name, heading (+ accessible name when no label), static options render + select option, required (via `submitForm`, error under the group: `getError(page, id, 'radio')`) |
| `testButtonGroupField` | `ButtonGroupFieldConfig` | group renders, label + accessible name, heading (+ accessible name when no label), hint + accessible description, static options render, disabled options can't be selected, select (single) or add/remove (multiple), required (via `submitForm`, `getError(page, id, 'button-group')`) |
| `testColorPickerField` | `ColorPickerFieldConfig` | renders, opens a dialog that Escape closes, label + accessible name, hint, the tabs the `mode` shows, static colors render and picking one shows its label and hex, required (via `submitForm`, `getError(page, id, 'color-picker')`) |
| `testImageUploadField` | `ImageUploadFieldConfig` | label (field variant; inline with `showLabel`; none without it) and action names, selecting an image shows it, remove clears it (placeholder returns), required error after a remove, `aspectRatio` of the image box. Selects a generated PNG, so the config's validators must accept one |
| `testField` | `AnyFieldConfig` | dispatches to the correct factory above; skips non-control fields |
