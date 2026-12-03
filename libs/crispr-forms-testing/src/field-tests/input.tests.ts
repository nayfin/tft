import { test, expect } from '@playwright/test';
import type { InputFieldConfig } from '@tft/crispr-forms';
import { Validators } from '@angular/forms';
import { getInput, getError, getLabel, getHint, touchInput } from '../helpers/form.helpers';

/**
 * Registers Playwright tests for an INPUT field config.
 * Call inside a `test.describe` block that has already navigated to the page.
 *
 * Tests generated based on config:
 * - Always: renders label, has correct input type
 * - If `placeholder`: renders placeholder attribute
 * - If `hint`: shows hint when untouched
 * - If `Validators.required`: shows required error on blur
 * - If `min`: validates min boundary
 * - If `max`: validates max boundary
 * - If `maxLength`: enforces maxLength attribute
 */
export function testInputField(config: InputFieldConfig) {
  test('renders label', async ({ page }) => {
    await expect(getLabel(page, config.controlName)).toHaveText(config.label);
  });

  test(`has input type "${config.inputType ?? 'text'}"`, async ({ page }) => {
    await expect(getInput(page, config.controlName)).toHaveAttribute('type', config.inputType ?? 'text');
  });

  // read into consts so the narrowing from each `if` holds inside the test callbacks
  const { placeholder, min, max, maxLength } = config;

  if (placeholder) {
    test('renders placeholder', async ({ page }) => {
      await expect(getInput(page, config.controlName)).toHaveAttribute('placeholder', placeholder);
    });
  }

  if (config.hint) {
    test('shows hint when untouched', async ({ page }) => {
      await expect(getHint(page, config.controlName)).toBeVisible();
    });
  }

  if (config.validators?.includes(Validators.required)) {
    test('shows required error when blurred empty', async ({ page }) => {
      await touchInput(page, config.controlName);
      await expect(getError(page, config.controlName)).toBeVisible();
    });
  }

  if (min !== undefined) {
    test(`shows error when value is below min (${min})`, async ({ page }) => {
      await getInput(page, config.controlName).fill(String(min - 1));
      await touchInput(page, config.controlName);
      await expect(getError(page, config.controlName)).toBeVisible();
    });

    test(`accepts value at min boundary (${min})`, async ({ page }) => {
      await getInput(page, config.controlName).fill(String(min));
      await touchInput(page, config.controlName);
      await expect(getError(page, config.controlName)).not.toBeVisible();
    });
  }

  if (max !== undefined) {
    test(`shows error when value exceeds max (${max})`, async ({ page }) => {
      await getInput(page, config.controlName).fill(String(max + 1));
      await touchInput(page, config.controlName);
      await expect(getError(page, config.controlName)).toBeVisible();
    });

    test(`accepts value at max boundary (${max})`, async ({ page }) => {
      await getInput(page, config.controlName).fill(String(max));
      await touchInput(page, config.controlName);
      await expect(getError(page, config.controlName)).not.toBeVisible();
    });
  }

  if (maxLength !== undefined) {
    test(`enforces maxLength of ${maxLength}`, async ({ page }) => {
      const overLimit = 'a'.repeat(maxLength + 1);
      await getInput(page, config.controlName).fill(overLimit);
      const value = await getInput(page, config.controlName).inputValue();
      expect(value.length).toBeLessThanOrEqual(maxLength);
    });
  }
}
