import {
  test,
  expect,
  testForm,
  getColorPicker,
  getColorPickerInput,
  getColorPickerPanel,
  getError,
  openColorPicker,
  selectColorPickerSwatch,
  Locator,
  Page,
} from '@tft/crispr-forms-testing';
import { colorPickerFormConfig } from '../../../../../apps/documentation/src/app/crispr-forms-demo/fields/color-picker/color-picker.config';

const hex = (page: Page, testId: string) =>
  getColorPicker(page, testId).locator(
    // in the suffix slot of the form field, next to the arrow
    '.mat-mdc-form-field-icon-suffix .crispr-color-picker-hex'
  );
const panel = (page: Page, testId: string) => getColorPickerPanel(page, testId);
const list = (page: Page, testId: string) =>
  panel(page, testId).locator('.crispr-color-list');
const wheel = (page: Page, testId: string) =>
  panel(page, testId).locator('.crispr-color-wheel');
const hexInput = (page: Page, testId: string) =>
  panel(page, testId).getByRole('textbox', { name: 'Hex' });

/** How far a scroll region can scroll, and how far it has */
const scrollMetrics = (region: Locator) =>
  region.evaluate((el) => ({
    scrollHeight: el.scrollHeight,
    clientHeight: el.clientHeight,
    scrollTop: el.scrollTop,
  }));

test.describe('Color Picker Field', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/color-picker');
  });

  // Generated from the config: rendering, the popover, the tabs of each mode, the listed colors, the required error
  // (see `testColorPickerField`).
  testForm(colorPickerFormConfig);

  test.describe('both tabs', () => {
    test('picks a color of the list: its name and hex show and the popover closes', async ({
      page,
    }) => {
      await selectColorPickerSwatch(page, 'brandColor', 'Blue');

      await expect(panel(page, 'brandColor')).toHaveCount(0);
      await expect(getColorPickerInput(page, 'brandColor')).toHaveValue('Blue');
      await expect(hex(page, 'brandColor')).toHaveText('#1565C0');
      await expect(getColorPickerInput(page, 'brandColor')).toBeFocused();
    });

    test('marks the chosen color in the list when it opens again', async ({
      page,
    }) => {
      await selectColorPickerSwatch(page, 'brandColor', 'Blue');

      await openColorPicker(page, 'brandColor');

      await expect(
        panel(page, 'brandColor').getByRole('button', { name: 'Blue' })
      ).toHaveAttribute('aria-pressed', 'true');
      // with tabs, the focus starts on the selected tab
      await expect(
        panel(page, 'brandColor').getByRole('tab', { name: 'Color list' })
      ).toBeFocused();
    });

    test('the default palette of twelve colors fits without scrolling', async ({
      page,
    }) => {
      await openColorPicker(page, 'brandColor');

      const { scrollHeight, clientHeight } = await scrollMetrics(
        list(page, 'brandColor')
      );
      expect(scrollHeight).toBeLessThanOrEqual(clientHeight);
    });

    test('switches to the wheel and back with the tabs and the arrow keys', async ({
      page,
    }) => {
      await openColorPicker(page, 'brandColor');
      const tabs = panel(page, 'brandColor').getByRole('tab');
      await expect(tabs.first()).toBeFocused();

      await page.keyboard.press('ArrowRight');
      await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
      await expect(wheel(page, 'brandColor')).toBeVisible();
      await expect(list(page, 'brandColor')).toHaveCount(0);

      await page.keyboard.press('ArrowLeft');
      await expect(list(page, 'brandColor')).toBeVisible();
    });

    test('a color typed as a hex on the wheel is "Custom"', async ({
      page,
    }) => {
      await openColorPicker(page, 'brandColor');
      await panel(page, 'brandColor')
        .getByRole('tab', { name: 'Color wheel' })
        .click();

      await hexInput(page, 'brandColor').fill('123456');
      await panel(page, 'brandColor')
        .getByRole('button', { name: 'OK' })
        .click();

      await expect(panel(page, 'brandColor')).toHaveCount(0);
      await expect(getColorPickerInput(page, 'brandColor')).toHaveValue(
        'Custom'
      );
      await expect(hex(page, 'brandColor')).toHaveText('#123456');
    });

    test('a wheel color that is in the list is named by it', async ({
      page,
    }) => {
      await openColorPicker(page, 'brandColor');
      await panel(page, 'brandColor')
        .getByRole('tab', { name: 'Color wheel' })
        .click();

      await hexInput(page, 'brandColor').fill('#c62828');
      await panel(page, 'brandColor')
        .getByRole('button', { name: 'OK' })
        .click();

      await expect(getColorPickerInput(page, 'brandColor')).toHaveValue('Red');
    });

    test('Cancel discards what was done on the wheel', async ({ page }) => {
      await selectColorPickerSwatch(page, 'brandColor', 'Blue');
      await openColorPicker(page, 'brandColor');
      await panel(page, 'brandColor')
        .getByRole('tab', { name: 'Color wheel' })
        .click();
      await hexInput(page, 'brandColor').fill('123456');

      await panel(page, 'brandColor')
        .getByRole('button', { name: 'Cancel' })
        .click();

      await expect(panel(page, 'brandColor')).toHaveCount(0);
      await expect(getColorPickerInput(page, 'brandColor')).toHaveValue('Blue');
      await expect(hex(page, 'brandColor')).toHaveText('#1565C0');
    });

    test('a click outside closes the popover and keeps the value', async ({
      page,
    }) => {
      await selectColorPickerSwatch(page, 'brandColor', 'Blue');
      await openColorPicker(page, 'brandColor');

      await page.getByRole('heading', { name: 'Color picker field' }).click();

      await expect(panel(page, 'brandColor')).toHaveCount(0);
      await expect(getColorPickerInput(page, 'brandColor')).toHaveValue('Blue');
    });

    test('opens from the keyboard and keeps Tab inside the popover', async ({
      page,
    }) => {
      await getColorPickerInput(page, 'brandColor').focus();
      await page.keyboard.press('Enter');
      await expect(panel(page, 'brandColor')).toBeVisible();

      for (let i = 0; i < 20; i++) {
        await page.keyboard.press('Tab');
        const inside = await panel(page, 'brandColor').evaluate((el) =>
          el.contains(document.activeElement)
        );
        expect(inside).toBe(true);
      }
    });
  });

  test.describe('list only, with many colors', () => {
    test('scrolls instead of growing past listMaxHeight', async ({ page }) => {
      await openColorPicker(page, 'tagColor');

      await expect(
        list(page, 'tagColor').locator('button.crispr-color-swatch')
      ).toHaveCount(21);
      const before = await scrollMetrics(list(page, 'tagColor'));
      expect(before.clientHeight).toBeLessThanOrEqual(240);
      expect(before.scrollHeight).toBeGreaterThan(before.clientHeight);
      expect(before.scrollTop).toBe(0);
      // no tabs, no wheel
      await expect(panel(page, 'tagColor').getByRole('tab')).toHaveCount(0);
      await expect(wheel(page, 'tagColor')).toHaveCount(0);
    });

    test('is scrolled by the keyboard: focusing a color below the fold brings it into view', async ({
      page,
    }) => {
      await openColorPicker(page, 'tagColor');

      await page.keyboard.press('End');

      await expect(
        panel(page, 'tagColor').getByRole('button', { name: 'White' })
      ).toBeFocused();
      const after = await scrollMetrics(list(page, 'tagColor'));
      expect(after.scrollTop).toBeGreaterThan(0);
      await expect(
        panel(page, 'tagColor').getByRole('button', { name: 'White' })
      ).toBeInViewport();
    });

    test('picks a color from the bottom of the scrolled list', async ({
      page,
    }) => {
      await openColorPicker(page, 'tagColor');
      const white = panel(page, 'tagColor').getByRole('button', {
        name: 'White',
      });
      await white.scrollIntoViewIfNeeded();

      await white.click();

      await expect(getColorPickerInput(page, 'tagColor')).toHaveValue('White');
      await expect(hex(page, 'tagColor')).toHaveText('#FFFFFF');
    });
  });

  test.describe('wheel only', () => {
    test('has no tabs and no list, and starts with the focus on the wheel', async ({
      page,
    }) => {
      await openColorPicker(page, 'accentColor');

      await expect(panel(page, 'accentColor').getByRole('tab')).toHaveCount(0);
      await expect(list(page, 'accentColor')).toHaveCount(0);
      await expect(wheel(page, 'accentColor')).toBeFocused();
    });

    test('turns the hue and saturation with the arrow keys, and OK sets the color', async ({
      page,
    }) => {
      await openColorPicker(page, 'accentColor');
      await expect(hexInput(page, 'accentColor')).toHaveValue('#FFFFFF');

      // from white: saturation up is already off the center, so first move out, then around
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('ArrowRight');
      await expect(wheel(page, 'accentColor')).toHaveAccessibleName(
        /Hue 5 degrees, saturation 5 percent/
      );
      await expect(hexInput(page, 'accentColor')).not.toHaveValue('#FFFFFF');

      const draft = await hexInput(page, 'accentColor').inputValue();
      await panel(page, 'accentColor')
        .getByRole('button', { name: 'OK' })
        .click();

      await expect(getColorPickerInput(page, 'accentColor')).toHaveValue(
        'Custom'
      );
      await expect(hex(page, 'accentColor')).toHaveText(draft);
    });

    test('sets hue and saturation from a click on the disc', async ({
      page,
    }) => {
      await openColorPicker(page, 'accentColor');

      // the right edge, level with the center: hue 90
      await wheel(page, 'accentColor').click({ position: { x: 199, y: 100 } });

      await expect(wheel(page, 'accentColor')).toHaveAccessibleName(
        /Hue 90 degrees, saturation 99 percent/
      );
    });

    test('follows a drag, also when the pointer leaves the disc', async ({
      page,
    }) => {
      await openColorPicker(page, 'accentColor');
      const box = await wheel(page, 'accentColor').boundingBox();
      if (!box) throw new Error('the wheel has no bounding box');
      const centerX = box.x + box.width / 2;
      const centerY = box.y + box.height / 2;

      await page.mouse.move(centerX + 80, centerY);
      await page.mouse.down();
      // below the disc: hue 180, saturation 100 percent although the pointer is far outside it
      await page.mouse.move(centerX, centerY + box.height, { steps: 5 });
      await page.mouse.up();

      await expect(wheel(page, 'accentColor')).toHaveAccessibleName(
        /Hue 180 degrees, saturation 100 percent/
      );
      await expect(hexInput(page, 'accentColor')).toHaveValue('#00FFFF');
    });

    test('darkens the color with the brightness slider', async ({ page }) => {
      await openColorPicker(page, 'accentColor');
      await wheel(page, 'accentColor').click({ position: { x: 199, y: 100 } });

      const slider = panel(page, 'accentColor').getByRole('slider', {
        name: 'Brightness',
      });
      await slider.focus();
      await page.keyboard.press('Home');

      await expect(hexInput(page, 'accentColor')).toHaveValue('#000000');
    });

    test('flags a hex that is not a color and keeps OK off until it is one', async ({
      page,
    }) => {
      await openColorPicker(page, 'accentColor');
      const ok = panel(page, 'accentColor').getByRole('button', { name: 'OK' });

      await hexInput(page, 'accentColor').fill('12');
      await expect(hexInput(page, 'accentColor')).toHaveAttribute(
        'aria-invalid',
        'true'
      );
      await expect(ok).toBeDisabled();

      await hexInput(page, 'accentColor').fill('FF8800');
      await expect(ok).toBeEnabled();
      await hexInput(page, 'accentColor').press('Enter');

      await expect(hex(page, 'accentColor')).toHaveText('#FF8800');
    });

    test('Escape closes the popover without setting a color', async ({
      page,
    }) => {
      await openColorPicker(page, 'accentColor');
      await page.keyboard.press('ArrowRight');

      await page.keyboard.press('Escape');

      await expect(panel(page, 'accentColor')).toHaveCount(0);
      await expect(getColorPickerInput(page, 'accentColor')).toHaveValue('');
      await expect(getColorPickerInput(page, 'accentColor')).toBeFocused();
    });
  });

  test.describe('density', () => {
    /** The heights of the popover's tab, OK button and hex field, in the wheel tab */
    async function popoverHeights(page: Page, testId: string) {
      await openColorPicker(page, testId);
      const popover = panel(page, testId);
      await popover.getByRole('tab', { name: 'Color wheel' }).click();
      const height = async (locator: Locator) =>
        (await locator.boundingBox())?.height ?? Number.NaN;
      const heights = {
        tab: await height(popover.getByRole('tab').first()),
        button: await height(popover.getByRole('button', { name: 'OK' })),
        hexField: await height(popover.locator('mat-form-field')),
      };
      await page.keyboard.press('Escape');
      await expect(popover).toHaveCount(0);
      return heights;
    }

    // The form sets Material's density tokens on its own element; the popover is in the overlay, outside it
    test('the popover is as compact as a form with a density', async ({
      page,
    }) => {
      const normal = await popoverHeights(page, 'brandColor');
      const dense = await popoverHeights(page, 'denseColor');

      expect(dense.tab).toBeLessThan(normal.tab);
      expect(dense.button).toBeLessThan(normal.button);
      expect(dense.hexField).toBeLessThan(normal.hexField);
    });

    test('the tabs are 48px high at the default density', async ({ page }) => {
      expect((await popoverHeights(page, 'brandColor')).tab).toBe(48);
    });
  });

  test('the outline appearance is used', async ({ page }) => {
    await expect(getColorPicker(page, 'outlineColor')).toHaveClass(
      /mat-form-field-appearance-outline/
    );
    await expect(getColorPicker(page, 'brandColor')).toHaveClass(
      /mat-form-field-appearance-fill/
    );
  });

  test('a required field shows its error after the user leaves it empty, and not while the popover is open', async ({
    page,
  }) => {
    await openColorPicker(page, 'requiredColor');
    await expect(getError(page, 'requiredColor', 'color-picker')).toHaveCount(
      0
    );
    await page.keyboard.press('Escape');
    await expect(getError(page, 'requiredColor', 'color-picker')).toHaveCount(
      0
    );

    await page.keyboard.press('Tab');

    await expect(getError(page, 'requiredColor', 'color-picker')).toBeVisible();
  });
});
