import { Page, Locator, expect } from '@playwright/test';
import type { ImageUploadFieldConfig } from '@tft/crispr-forms';

/**
 * Returns the locator for a field's root element (the element with `data-testid`).
 * For most fields this is a `mat-form-field`; for checkbox/slider it is the control element.
 *
 * For nested fields, pass the full hierarchical testId path:
 * - subGroup child: `'address.city'`
 * - formGroupList item child: `'contacts[0].email'`
 */
export function getMatFormField(page: Page, testId: string): Locator {
  return page.locator(`[data-testid="${testId}"]`);
}

/**
 * Returns the `<input>` inside a field. Works for INPUT, DATEPICKER, and other fields
 * that render a single native input.
 */
export function getInput(page: Page, testId: string): Locator {
  return getMatFormField(page, testId).locator('input');
}

/**
 * Returns the validation error paragraph for a field.
 *
 * Targets the inner `<p class="tft-control-error">` rather than the host element to
 * avoid Playwright strict-mode failures on fields like autocomplete/chiplist that
 * render two `tft-control-error` host elements (one for each internal input).
 *
 * @param fieldType - The kebab-case field type used in the component selector,
 *   e.g. `'input'`, `'select'`, `'autocomplete'`, `'autocomplete-chiplist'`,
 *   `'checkbox'`, `'datepicker'`, `'textarea'`, `'slider'`. Defaults to `'input'`.
 */
export function getError(page: Page, testId: string, fieldType = 'input'): Locator {
  return page.locator(`crispr-${fieldType}-field:has([data-testid="${testId}"]) p.tft-control-error`);
}

/**
 * Returns the `<mat-label>` element inside a field's form field.
 */
export function getLabel(page: Page, testId: string): Locator {
  return getMatFormField(page, testId).locator('mat-label');
}

/**
 * Returns the `<mat-hint>` element inside a field's form field.
 */
export function getHint(page: Page, testId: string): Locator {
  return getMatFormField(page, testId).locator('mat-hint');
}

/**
 * Clicks an input and presses Tab to trigger a real blur event.
 * Angular's touched state is driven by blur, not just focus-out.
 */
export async function touchInput(page: Page, testId: string): Promise<void> {
  await getInput(page, testId).click();
  await page.keyboard.press('Tab');
}

/** Returns the `<mat-select>` element inside a select field. */
export function getMatSelect(page: Page, testId: string): Locator {
  return getMatFormField(page, testId).locator('mat-select');
}

/** Opens a `mat-select` dropdown. */
export async function openSelect(page: Page, testId: string): Promise<void> {
  await getMatSelect(page, testId).click();
}

/** Opens a `mat-select`, clicks the option with the given label, and waits for it to close. */
export async function selectOption(page: Page, testId: string, optionLabel: string): Promise<void> {
  await openSelect(page, testId);
  await page.locator('mat-option').filter({ hasText: optionLabel }).click();
}

/**
 * Opens a `mat-select`, presses Escape, then Tab to blur it.
 * The extra Tab is required — Escape alone dismisses the panel but does not blur
 * the trigger element, so `ControlErrorsDirective` never sees a blur event.
 */
export async function touchSelect(page: Page, testId: string): Promise<void> {
  await openSelect(page, testId);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
}

/** Returns the `<mat-checkbox>` element for a checkbox field. */
export function getCheckbox(page: Page, testId: string): Locator {
  return page.locator(`[data-testid="${testId}"]`);
}

/**
 * Clicks a checkbox twice (check then uncheck) and presses Tab to blur,
 * leaving it unchecked and touched — useful for triggering `requiredTrue` errors.
 */
export async function touchCheckbox(page: Page, testId: string): Promise<void> {
  await getCheckbox(page, testId).click();
  await getCheckbox(page, testId).click();
  await page.keyboard.press('Tab');
}

/**
 * Returns the visible search input for an autocomplete field.
 * Note: this is the `role="textbox"` input, NOT the hidden `[formControlName]` anchor.
 */
export function getAutocompleteInput(page: Page, testId: string): Locator {
  return getMatFormField(page, testId).locator('input[type="textbox"]');
}

/** Clicks the autocomplete input and presses Tab to blur. */
export async function touchAutocomplete(page: Page, testId: string): Promise<void> {
  await getAutocompleteInput(page, testId).click();
  await page.keyboard.press('Tab');
}

/** Returns the `<mat-radio-group>` of a radio field. */
export function getRadioGroup(page: Page, testId: string): Locator {
  return page.locator(`mat-radio-group[data-testid="${testId}"]`);
}

/** Returns the radio input of one option of a radio field, found by its exact label. Use it to assert whether the option is checked. */
export function getRadioOption(page: Page, testId: string, optionLabel: string): Locator {
  return getRadioGroup(page, testId).getByRole('radio', { name: optionLabel, exact: true });
}

/**
 * Selects an option of a radio field by clicking its visible `<mat-radio-button>`, as a user would.
 * The radio input itself is visually hidden, so it is not clicked directly.
 */
export async function selectRadioOption(page: Page, testId: string, optionLabel: string): Promise<void> {
  await getRadioGroup(page, testId)
    .locator('mat-radio-button')
    .filter({ has: page.getByText(optionLabel, { exact: true }) })
    .click();
}

/** Returns the `<mat-button-toggle-group>` of a button group field. */
export function getButtonGroup(page: Page, testId: string): Locator {
  return page.locator(`mat-button-toggle-group[data-testid="${testId}"]`);
}

/**
 * Returns the `<mat-button-toggle>` of one option of a button group field, found by its exact label (the badge is
 * not part of the match). It has the `mat-button-toggle-checked` class while selected; the `<button>` inside it is
 * what the user clicks and focuses.
 */
export function getButtonGroupOption(page: Page, testId: string, optionLabel: string): Locator {
  return getButtonGroup(page, testId)
    .locator('mat-button-toggle')
    .filter({ has: page.locator('.crispr-button-group-option-label').getByText(optionLabel, { exact: true }) });
}

/** Clicks the button of one option of a button group field, as a user would. In multiple mode a second click unselects it. */
export async function selectButtonGroupOption(page: Page, testId: string, optionLabel: string): Promise<void> {
  await getButtonGroupOption(page, testId, optionLabel).locator('button').click();
}

/** Returns the hint shown under a button group field (button groups have no `mat-hint`). */
export function getButtonGroupHint(page: Page, testId: string): Locator {
  return page.locator(`crispr-button-group-field:has([data-testid="${testId}"]) .crispr-button-group-hint`);
}

/** Returns the `<mat-form-field>` of a color picker field, its trigger (the field itself, not its popover). */
export function getColorPicker(page: Page, testId: string): Locator {
  return getMatFormField(page, testId);
}

/**
 * Returns the trigger input of a color picker field. It is read-only and its value is the chosen color's label
 * (or "Custom"), empty while there is no color; the hex is in `.crispr-color-picker-hex` next to it.
 */
export function getColorPickerInput(page: Page, testId: string): Locator {
  return getColorPicker(page, testId).locator('input.crispr-color-picker-input');
}

/**
 * Returns the popover of a color picker field (`role="dialog"`). It is rendered in the overlay, outside the field,
 * and only exists while it is open.
 */
export function getColorPickerPanel(page: Page, testId: string): Locator {
  return page.locator(`[data-testid="${testId}-panel"]`);
}

/** Opens the popover of a color picker field by clicking its input, and waits for it to show. */
export async function openColorPicker(page: Page, testId: string): Promise<void> {
  await getColorPickerInput(page, testId).click();
  await expect(getColorPickerPanel(page, testId)).toBeVisible();
}

/**
 * Picks a color of a color picker's list by its exact label, as a user would, opening the popover first when it
 * is closed. The popover closes on the pick. Needs `mode` `'both'` (the list tab is shown first) or `'list'`.
 */
export async function selectColorPickerSwatch(page: Page, testId: string, colorLabel: string): Promise<void> {
  if (!(await getColorPickerPanel(page, testId).isVisible())) {
    await openColorPicker(page, testId);
  }
  await getColorPickerPanel(page, testId)
    .locator('button.crispr-color-swatch')
    .filter({ has: page.locator('.crispr-color-swatch-label').getByText(colorLabel, { exact: true }) })
    .click();
}

/** The actions over an image upload field's image, see `getImageUploadAction` */
export type ImageUploadAction = 'edit' | 'remove' | 'undo' | 'fit' | 'crop' | 'retry';

/** The default text of each action, as the field has it when its config sets none */
const IMAGE_UPLOAD_ACTION_TEXTS: Record<ImageUploadAction, string> = {
  edit: 'Change image',
  remove: 'Remove image',
  undo: 'Undo changes',
  fit: 'Show whole image',
  crop: 'Crop image',
  retry: 'Retry upload',
};

/** The config properties that set the text of an action */
type ImageUploadActionTextKey =
  | 'editButtonText'
  | 'clearFilesButtonText'
  | 'resetFilesButtonText'
  | 'fitToggleText'
  | 'cropButtonText'
  | 'retryUploadText';

/** The config property that sets the text of each action */
const IMAGE_UPLOAD_ACTION_TEXT_KEYS: Record<ImageUploadAction, ImageUploadActionTextKey> = {
  edit: 'editButtonText',
  remove: 'clearFilesButtonText',
  undo: 'resetFilesButtonText',
  fit: 'fitToggleText',
  crop: 'cropButtonText',
  retry: 'retryUploadText',
};

/** What `getImageUploadAction` reads from a field's config: its label and the texts of its actions. A whole `ImageUploadFieldConfig` fits. */
export type ImageUploadActionConfig = Pick<ImageUploadFieldConfig, 'label' | ImageUploadActionTextKey>;

/**
 * Returns the root of an image upload field, for both variants: the `mat-form-field` of the `'field'` variant, or the
 * frameless container of the `'inline'` one.
 */
export function getImageUpload(page: Page, testId: string): Locator {
  return page.locator(`[data-testid="${testId}"]`);
}

/**
 * Returns the image in an image upload field's box: the selected or initial image, or its `placeholderImageUrl` while
 * it has none. It is not there while the field shows the dropzone, and it is not the image of the crop mode.
 */
export function getImageUploadImage(page: Page, testId: string): Locator {
  return getImageUpload(page, testId).locator('.image-box img');
}

/**
 * Selects an image the way the file picker does, by setting the field's hidden file input. The field processes it
 * from there (renders it into its `aspectRatio`, compresses it, uploads it), so wait for `waitForImageIdle` before
 * asserting on the result.
 *
 * @param file - A path, or a `{ name, mimeType, buffer }` payload, as `Locator.setInputFiles` takes.
 */
export async function selectImage(
  page: Page,
  testId: string,
  file: Parameters<Locator['setInputFiles']>[0]
): Promise<void> {
  await getImageUpload(page, testId).locator('input[type="file"]').setInputFiles(file);
}

/**
 * Returns one of the actions over an image upload field's image, found by its accessible name, which is the action's
 * text and the field's label: `<text> <label>`. Pass the field's config, or just its `label` for the default texts;
 * a text the config sets (for example `editButtonText`) is used in place of the default.
 *
 * Which actions exist depends on the field's state: `edit` is there while it shows an image or a placeholder,
 * `remove` while it shows an image (unless `showClearFilesButton` is `false`), `undo` with `showResetButton` once the
 * value differs from the initial one, `fit` with `allowFitChange` and `crop` with `allowCrop` for an image selected in
 * this session, and `retry` after a failed upload. The actions are revealed on hover or focus (unless the config has
 * `actionsVisibility: 'always'`) and do not take pointer events before, so hover the image before clicking one:
 * `await getImageUploadImage(page, testId).hover()`.
 */
export function getImageUploadAction(
  page: Page,
  testId: string,
  action: ImageUploadAction,
  config: ImageUploadActionConfig
): Locator {
  const text = config[IMAGE_UPLOAD_ACTION_TEXT_KEYS[action]] ?? IMAGE_UPLOAD_ACTION_TEXTS[action];
  return getImageUpload(page, testId).getByRole('button', { name: `${text} ${config.label}`, exact: true });
}

/**
 * Waits until an image upload field has finished processing: no progress scrim is over its image. The scrim shows
 * while a selected image is rendered, compressed and uploaded, so call it after `selectImage`, which starts that.
 *
 * @param timeout - How long to wait, in milliseconds. Compressing a large image can take a while.
 */
export async function waitForImageIdle(page: Page, testId: string, timeout?: number): Promise<void> {
  await expect(getImageUpload(page, testId).locator('[data-testid="image-processing"]')).toHaveCount(0, { timeout });
}

/**
 * Programmatically clicks the hidden crispr-form submit button.
 *
 * This fires both the native `submit` event (required by `ControlErrorsFormDirective`
 * to show errors on untouched controls) and Angular's `ngSubmit` event.
 *
 * Must use `evaluate` + native `.click()` because `display:none` elements
 * have no layout position for Playwright pointer events.
 *
 * @param nth - Zero-based index of the form on the page. Defaults to `0`.
 */
export async function submitForm(page: Page, nth = 0): Promise<void> {
  await page.evaluate((n) => {
    const triggers = document.querySelectorAll<HTMLButtonElement>('[data-testid="submit-trigger"]');
    triggers[n]?.click();
  }, nth);
}

/** Clicks the datepicker input and presses Tab to blur. */
export async function touchDatepicker(page: Page, testId: string): Promise<void> {
  await getMatFormField(page, testId).locator('input').click();
  await page.keyboard.press('Tab');
}

/**
 * Types a date into a datepicker's input (e.g. `'1/15/2024'` for the en-US locale) and presses Tab to blur it.
 * The datepicker parses the text into the control value as it is typed.
 */
export async function enterDatepickerDate(page: Page, testId: string, text: string): Promise<void> {
  const input = getMatFormField(page, testId).locator('input');
  await input.click();
  await input.fill(text);
  await page.keyboard.press('Tab');
}

/** Returns the clear button of a `clearable` datepicker field. It is only rendered while the control has a value. */
export function getDatepickerClearButton(page: Page, testId: string): Locator {
  return page.locator(`[data-testid="${testId}-clear"]`);
}

/** Opens a datepicker's calendar with its toggle button. */
export async function openDatepickerCalendar(page: Page, testId: string): Promise<void> {
  await getMatFormField(page, testId).locator('mat-datepicker-toggle button').click();
  await page.locator('mat-calendar').waitFor({ state: 'visible' });
  // The calendar moves focus to its active day once it has opened. Escape only closes it from there.
  await expect(page.locator('mat-calendar button.mat-calendar-body-active')).toBeFocused();
}

/** Closes the open datepicker calendar with Escape and waits until it is gone. */
export async function closeDatepickerCalendar(page: Page): Promise<void> {
  // Escape is retried because the datepicker ignores it while its opening animation is still running.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(page.locator('mat-calendar')).toHaveCount(0, { timeout: 1000 });
  }).toPass({ timeout: 10000 });
}

/**
 * Reads the day cells of the open calendar's month view.
 * Returns the CSS classes of each cell's `button.mat-calendar-body-cell` keyed by its day number,
 * which is matched on the whole text of `.mat-calendar-body-cell-content` (so day 1 is never confused with 10 to 19).
 */
export async function getCalendarDayClasses(page: Page): Promise<Record<number, string[]>> {
  return page.locator('mat-calendar button.mat-calendar-body-cell').evaluateAll((cells) => {
    const days: Record<number, string[]> = {};
    for (const cell of cells) {
      const text = cell.querySelector('.mat-calendar-body-cell-content')?.textContent?.trim() ?? '';
      if (/^\d+$/.test(text)) {
        days[Number(text)] = Array.from(cell.classList);
      }
    }
    return days;
  });
}
