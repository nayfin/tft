import {
  test,
  expect,
  testForm,
  getError,
  getHint,
  getMatFormField,
  submitForm,
  Locator,
} from '@tft/crispr-forms-testing';
import { inputFormConfig } from '../../../../../apps/documentation/src/app/crispr-forms-demo/fields/input/input.config';

/** The element's bounding box; fails the test when the element isn't rendered */
async function box(locator: Locator) {
  const result = await locator.boundingBox();
  if (!result) {
    throw new Error(`${locator} has no bounding box`);
  }
  return result;
}

test.describe('Input Field', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/input');
  });

  testForm(inputFormConfig);

  test('a suffix and an info icon stay side by side in a narrow field', async ({
    page,
  }) => {
    const field = getMatFormField(page, 'numberInput');
    // The infix wants 180px, so at this width the suffix is squeezed to its min-content width
    await field.evaluate((el) => (el.style.width = '240px'));

    const suffix = await box(
      field.locator('.mat-mdc-form-field-icon-suffix span')
    );
    const icon = await box(
      field.locator('.mat-mdc-form-field-icon-suffix crispr-info')
    );
    const fieldBox = await box(field);

    // wrapped, the text sits above the icon and the two overlap horizontally
    expect(suffix.x + suffix.width).toBeLessThanOrEqual(icon.x + 0.5);
    expect(
      Math.abs(suffix.y + suffix.height / 2 - (icon.y + icon.height / 2))
    ).toBeLessThan(suffix.height);
    expect(icon.x + icon.width).toBeLessThanOrEqual(
      fieldBox.x + fieldBox.width + 0.5
    );
  });

  // Narrow enough that the demo's long hint and long required message wrap onto 2+ lines
  test.describe('long hints and errors at a narrow width', () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 600, height: 900 });
    });

    test('a long hint does not overlap the next field', async ({ page }) => {
      const hint = await box(getHint(page, 'longHintInput'));
      const field = await box(getMatFormField(page, 'longHintInput'));
      const shortHintField = await box(getMatFormField(page, 'shortHintInput'));
      const next = await box(getMatFormField(page, 'requiredInput'));

      expect(hint.y + hint.height).toBeLessThanOrEqual(next.y);
      // the hint wraps, so the field grows (otherwise this test measures nothing)
      expect(field.height).toBeGreaterThan(shortHintField.height);
    });

    test('a field with a one-line hint is as tall as a field without a hint', async ({
      page,
    }) => {
      await expect(getHint(page, 'shortHintInput')).toBeVisible();
      const withHint = await box(getMatFormField(page, 'shortHintInput'));
      const withoutHint = await box(getMatFormField(page, 'passwordInput'));

      expect(withHint.height).toBeCloseTo(withoutHint.height, 0);
    });

    test('a long error does not overlap the next field', async ({ page }) => {
      const nextBefore = await box(getMatFormField(page, 'dateInput'));

      await submitForm(page);
      await expect(getError(page, 'requiredInput')).toBeVisible();
      const error = await box(getError(page, 'requiredInput'));
      const next = await box(getMatFormField(page, 'dateInput'));

      // the error wraps past the reserved line, so the next field moves down (otherwise this test measures nothing)
      expect(next.y).toBeGreaterThan(nextBefore.y);
      expect(error.y + error.height).toBeLessThanOrEqual(next.y);
    });
  });
});
