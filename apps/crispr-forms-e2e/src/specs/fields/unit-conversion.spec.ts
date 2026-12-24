import { expect } from '@playwright/test';
import type { UnitConversionFieldConfig } from '@tft/crispr-forms';
import { getError, test, testForm } from '@tft/crispr-forms-testing';
import { unitConversionFormConfig } from '../../../../../apps/documentation/src/app/crispr-forms-demo/fields/unit-conversion/unit-conversion.config';

test.describe('Unit Conversion Field', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/unit-conversion');
  });

  testForm(unitConversionFormConfig);

  test('a missing length stays missing instead of breaking the minimum', () => {
    const field = unitConversionFormConfig.fields?.find(
      (f) => 'controlName' in f && f.controlName === 'withoutUnitSelection'
    ) as UnitConversionFieldConfig;

    expect(field.initialDisplayValueConversion(null)).toBeNull();
    expect(field.storedValueConversion('')).toBeNull();
  });

  test('shows the limit in the display unit once the field is left', async ({
    page,
  }) => {
    const input = page
      .getByTestId('withoutUnitSelection')
      .locator('input[type="number"]');

    await input.fill('200');
    await input.blur();

    await expect(
      getError(page, 'withoutUnitSelection', 'unit-conversion')
    ).toContainText('The maximum allowed value is');
  });
});
