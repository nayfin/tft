import { test, expect, Page } from '@playwright/test';
import type { ColorOption, ColorPickerFieldConfig } from '@tft/crispr-forms';
import { Validators } from '@angular/forms';
import {
  getColorPicker,
  getColorPickerInput,
  getColorPickerPanel,
  getError,
  getHint,
  getLabel,
  openColorPicker,
  selectColorPickerSwatch,
  submitForm,
} from '../helpers/form.helpers';

/**
 * Registers Playwright tests for a COLOR_PICKER field config.
 * Call inside a `test.describe` block that has already navigated to the page.
 *
 * Tests generated based on config:
 * - Always: renders the field, and clicking it opens a popover (a dialog) that Escape closes
 * - If `label`: renders the label, and the input's accessible name is the label
 * - If `hint`: renders the hint
 * - Mode: `'both'` (the default) shows the "Color list" and "Color wheel" tabs; `'list'` and `'wheel'` show none
 *   and only their own panel
 * - If `colors` is an array (and the mode shows the list): renders every color, and picking one sets the input to its
 *   label (and shows its hex) and closes the popover
 * - If `Validators.required`: shows the required error under the field on submit, and clears it once a color is picked
 *   (when the list can be used)
 *
 * Colors that are an observable, promise or function are not checked, the same as in `testSelectField`.
 * The required tests skip themselves when the field already has a color (an initial value).
 */
export function testColorPickerField(config: ColorPickerFieldConfig) {
  const id = config.controlName;
  const mode = config.mode ?? 'both';
  const showsList = mode !== 'wheel';

  test('renders the color picker', async ({ page }) => {
    await expect(getColorPicker(page, id)).toBeVisible();
  });

  test('opens its popover on click, and Escape closes it', async ({ page }) => {
    await openColorPicker(page, id);
    await expect(getColorPickerPanel(page, id)).toHaveAttribute(
      'role',
      'dialog'
    );
    await expect(getColorPickerInput(page, id)).toHaveAttribute(
      'aria-expanded',
      'true'
    );

    await page.keyboard.press('Escape');

    await expect(getColorPickerPanel(page, id)).toHaveCount(0);
    await expect(getColorPickerInput(page, id)).toBeFocused();
  });

  const label = config.label;
  const hint = config.hint;

  if (label) {
    test('renders label', async ({ page }) => {
      await expect(getLabel(page, id)).toContainText(label);
    });

    test('has the label as its accessible name', async ({ page }) => {
      await expect(getColorPickerInput(page, id)).toHaveAccessibleName(
        new RegExp(label)
      );
    });
  }

  if (hint) {
    test('renders hint', async ({ page }) => {
      await expect(getHint(page, id)).toContainText(hint);
    });
  }

  test(`shows ${
    mode === 'both' ? 'both tabs' : `only the ${mode}, without tabs`
  }`, async ({ page }) => {
    await openColorPicker(page, id);
    const panel = getColorPickerPanel(page, id);

    if (mode === 'both') {
      await expect(panel.getByRole('tab')).toHaveText([
        'Color list',
        'Color wheel',
      ]);
    } else {
      await expect(panel.getByRole('tab')).toHaveCount(0);
    }
    await expect(panel.locator('.crispr-color-list')).toHaveCount(
      showsList ? 1 : 0
    );
    await expect(panel.locator('.crispr-color-wheel')).toHaveCount(
      mode === 'wheel' ? 1 : 0 // 'both' starts on the list
    );
  });

  if (Array.isArray(config.colors) && showsList && config.colors.length) {
    const colors = config.colors as ColorOption[];

    test('renders every color of the list', async ({ page }) => {
      await openColorPicker(page, id);

      await expect(
        getColorPickerPanel(page, id).locator('button.crispr-color-swatch')
      ).toHaveCount(colors.length);
    });

    test('picking a color shows its label and hex and closes the popover', async ({
      page,
    }) => {
      const color = colors[0];
      await selectColorPickerSwatch(page, id, color.label);

      await expect(getColorPickerPanel(page, id)).toHaveCount(0);
      await expect(getColorPickerInput(page, id)).toHaveValue(color.label);
      await expect(
        getColorPicker(page, id).locator('.crispr-color-picker-hex')
      ).toHaveText(color.value.toUpperCase());
    });
  }

  if (config.validators?.includes(Validators.required)) {
    /** Skips the test when the field already has a color, as the error needs an empty field. */
    const skipIfPrefilled = async (page: Page) => {
      await expect(getColorPicker(page, id)).toBeVisible();
      const value = await getColorPickerInput(page, id).inputValue();
      test.skip(
        value !== '',
        'the field starts with a color, so it cannot show the required error'
      );
    };

    test('shows required error under the field when submitted with no color', async ({
      page,
    }) => {
      await skipIfPrefilled(page);
      await submitForm(page);
      await expect(getError(page, id, 'color-picker')).toBeVisible();
    });

    if (Array.isArray(config.colors) && showsList) {
      test('clears the required error once a color is picked', async ({
        page,
      }) => {
        await skipIfPrefilled(page);
        await submitForm(page);
        await expect(getError(page, id, 'color-picker')).toBeVisible();

        const first = (config.colors as ColorOption[])[0];
        await selectColorPickerSwatch(page, id, first.label);

        await expect(getError(page, id, 'color-picker')).toHaveCount(0);
      });
    }
  }
}
