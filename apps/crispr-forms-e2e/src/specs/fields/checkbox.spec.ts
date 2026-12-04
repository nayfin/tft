import {
  test,
  expect,
  testForm,
  getCheckbox,
  getError,
  submitForm,
  Locator,
} from '@tft/crispr-forms-testing';
import { checkboxFormConfig } from '../../../../../apps/documentation/src/app/crispr-forms-demo/fields/checkbox/checkbox.config';

/** The element's bounding box; fails the test when the element isn't rendered */
async function box(locator: Locator) {
  const result = await locator.boundingBox();
  if (!result) {
    throw new Error(`${locator} has no bounding box`);
  }
  return result;
}

test.describe('Checkbox Field', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/checkbox');
  });

  testForm(checkboxFormConfig);

  test('the error does not overlap the checkbox label', async ({ page }) => {
    await submitForm(page);
    await expect(getError(page, 'checkbox', 'checkbox')).toBeVisible();
    const label = await box(
      getCheckbox(page, 'checkbox').locator('.mdc-label')
    );
    const error = await box(getError(page, 'checkbox', 'checkbox'));

    expect(error.y).toBeGreaterThanOrEqual(label.y + label.height);
  });

  test('the space for the error is reserved, so the field does not jump when it appears', async ({
    page,
  }) => {
    const field = page.locator(
      'crispr-checkbox-field:has([data-testid="checkbox"])'
    );
    const before = await box(field);

    await submitForm(page);
    await expect(getError(page, 'checkbox', 'checkbox')).toBeVisible();
    const after = await box(field);

    // within a pixel: the error's line box rounds slightly differently from the reserved padding
    expect(Math.abs(after.height - before.height)).toBeLessThanOrEqual(1);
  });
});
