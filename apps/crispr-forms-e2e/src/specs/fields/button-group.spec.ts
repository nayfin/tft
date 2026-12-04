import {
  test,
  expect,
  testForm,
  getButtonGroup,
  getButtonGroupHint,
  getButtonGroupOption,
  getError,
  selectButtonGroupOption,
  submitForm,
  Locator,
  Page,
} from '@tft/crispr-forms-testing';
import { buttonGroupFormConfig } from '../../../../../apps/documentation/src/app/crispr-forms-demo/fields/button-group/button-group.config';

const CHECKED = /mat-button-toggle-checked/;

/** The element's bounding box; fails the test when the element isn't rendered */
async function box(locator: Locator) {
  const result = await locator.boundingBox();
  if (!result) {
    throw new Error(`${locator} has no bounding box`);
  }
  return result;
}

/** The bounding boxes of a group's buttons, in option order */
function toggleBoxes(page: Page, testId: string) {
  return getButtonGroup(page, testId)
    .locator('mat-button-toggle')
    .evaluateAll((toggles) =>
      toggles.map((toggle) => {
        const rect = toggle.getBoundingClientRect();
        return { x: rect.x, y: rect.y, width: rect.width, bottom: rect.bottom };
      })
    );
}

const badge = (page: Page, testId: string, optionLabel: string) =>
  getButtonGroupOption(page, testId, optionLabel).locator(
    '.crispr-button-group-badge'
  );

test.describe('Button Group Field', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/button-group');
  });

  // Generated from the config: the group, its label, hint and accessible name, its options, selecting them (single
  // and multiple), the disabled option, and the required error (see `testButtonGroupField`).
  testForm(buttonGroupFormConfig);

  test.describe(
    'soil badges, which follow the order the soils were picked in',
    () => {
      test('the first soil picked is Primary and the next one Mix', async ({
        page,
      }) => {
        await expect(badge(page, 'soilTypes', 'Sandy')).toHaveCount(0);

        await selectButtonGroupOption(page, 'soilTypes', 'Sandy');
        await selectButtonGroupOption(page, 'soilTypes', 'Loamy');

        await expect(badge(page, 'soilTypes', 'Sandy')).toHaveText('Primary');
        await expect(badge(page, 'soilTypes', 'Loamy')).toHaveText('Mix');
        await expect(badge(page, 'soilTypes', 'Clay')).toHaveCount(0);
        // rebuilding the options with badges keeps the buttons and their selection
        await expect(
          getButtonGroupOption(page, 'soilTypes', 'Sandy')
        ).toHaveClass(CHECKED);
        await expect(
          getButtonGroupOption(page, 'soilTypes', 'Loamy')
        ).toHaveClass(CHECKED);
      });

      test('unpicking the primary soil makes the next one Primary', async ({
        page,
      }) => {
        await selectButtonGroupOption(page, 'soilTypes', 'Sandy');
        await selectButtonGroupOption(page, 'soilTypes', 'Loamy');
        await selectButtonGroupOption(page, 'soilTypes', 'Sandy');

        await expect(badge(page, 'soilTypes', 'Sandy')).toHaveCount(0);
        await expect(badge(page, 'soilTypes', 'Loamy')).toHaveText('Primary');
      });
    }
  );

  test.describe('layout', () => {
    test('columns: 2 lays the buttons out two to a row', async ({ page }) => {
      await expect(
        getButtonGroup(page, 'sunExposure').locator('mat-button-toggle')
      ).toHaveCount(4);
      const [first, second, third, fourth] = await toggleBoxes(
        page,
        'sunExposure'
      );

      expect(second.y).toBeCloseTo(first.y, 0);
      expect(second.x).toBeGreaterThan(first.x);
      expect(third.y).toBeGreaterThanOrEqual(first.bottom);
      expect(third.x).toBeCloseTo(first.x, 0);
      expect(fourth.y).toBeCloseTo(third.y, 0);
      expect(second.width).toBeCloseTo(first.width, 0);
    });

    test('without columns the buttons sit in one row at equal widths', async ({
      page,
    }) => {
      const boxes = await toggleBoxes(page, 'watering');

      expect(boxes).toHaveLength(3);
      for (const each of boxes) {
        expect(each.y).toBeCloseTo(boxes[0].y, 0);
        expect(each.width).toBeCloseTo(boxes[0].width, 0);
      }
    });

    test('the required error sits below the buttons, not over them', async ({
      page,
    }) => {
      await submitForm(page);
      const error = getError(page, 'watering', 'button-group');
      await expect(error).toBeVisible();

      const errorBox = await box(error);
      const lowestButton = Math.max(
        ...(await toggleBoxes(page, 'watering')).map((each) => each.bottom)
      );

      expect(errorBox.y).toBeGreaterThanOrEqual(lowestButton);
    });

    test('the required error does not overlap the next field', async ({
      page,
    }) => {
      await submitForm(page);
      const error = getError(page, 'watering', 'button-group');
      await expect(error).toBeVisible();

      const errorBox = await box(error);
      const next = await box(page.locator('crispr-button button'));

      expect(errorBox.y + errorBox.height).toBeLessThanOrEqual(next.y);
    });

    test('the hint sits between the buttons and the error', async ({
      page,
    }) => {
      await submitForm(page);
      const error = getError(page, 'soilTypes', 'button-group');
      await expect(error).toBeVisible();

      const hint = await box(getButtonGroupHint(page, 'soilTypes'));
      const errorBox = await box(error);
      const lowestButton = Math.max(
        ...(await toggleBoxes(page, 'soilTypes')).map((each) => each.bottom)
      );

      expect(hint.y).toBeGreaterThanOrEqual(lowestButton);
      expect(errorBox.y).toBeGreaterThanOrEqual(hint.y + hint.height);
    });
  });

  test.describe('keyboard', () => {
    const wateringButton = (page: Page, optionLabel: string) =>
      getButtonGroupOption(page, 'watering', optionLabel).locator('button');

    // Material treats a single-selection group as a radio group: one tab stop, arrow keys move and select
    test('arrow keys move the selection in single mode, skipping the disabled option', async ({
      page,
    }) => {
      await wateringButton(page, 'Low').focus();

      await page.keyboard.press('ArrowRight');
      await expect(wateringButton(page, 'Medium')).toBeFocused();
      await expect(
        getButtonGroupOption(page, 'watering', 'Medium')
      ).toHaveClass(CHECKED);

      // High is disabled, so the selection wraps round to Low
      await page.keyboard.press('ArrowRight');
      await expect(wateringButton(page, 'Low')).toBeFocused();
      await expect(getButtonGroupOption(page, 'watering', 'Low')).toHaveClass(
        CHECKED
      );
      await expect(
        getButtonGroupOption(page, 'watering', 'Medium')
      ).not.toHaveClass(CHECKED);
    });

    test('space selects the focused button in single mode', async ({
      page,
    }) => {
      await wateringButton(page, 'Low').focus();

      await page.keyboard.press('Space');

      await expect(getButtonGroupOption(page, 'watering', 'Low')).toHaveClass(
        CHECKED
      );
    });

    test('the single-mode group is one tab stop', async ({ page }) => {
      await expect(wateringButton(page, 'Low')).toHaveAttribute(
        'tabindex',
        '0'
      );
      await expect(wateringButton(page, 'Medium')).toHaveAttribute(
        'tabindex',
        '-1'
      );
    });

    // In multiple mode each option is a separate toggle button, reached with Tab and toggled with Space
    test('space toggles the focused button in multiple mode', async ({
      page,
    }) => {
      const clay = getButtonGroupOption(page, 'soilTypes', 'Clay');
      await clay.locator('button').focus();

      await page.keyboard.press('Space');
      await expect(clay).toHaveClass(CHECKED);
      await expect(clay.locator('button')).toHaveAttribute(
        'aria-pressed',
        'true'
      );

      await page.keyboard.press('Space');
      await expect(clay).not.toHaveClass(CHECKED);
    });
  });
});
