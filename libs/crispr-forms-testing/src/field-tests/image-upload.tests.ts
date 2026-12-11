import { test, expect, Page } from '@playwright/test';
import type { ImageUploadFieldConfig } from '@tft/crispr-forms';
import { Validators } from '@angular/forms';
import {
  type ImageUploadAction,
  getError,
  getImageUpload,
  getImageUploadAction,
  getImageUploadImage,
  getLabel,
  selectImage,
  waitForImageIdle,
} from '../helpers/form.helpers';

/** How long to wait for a selected image to be processed: rendered, compressed and uploaded (the field's own limit for compressing is 30 s) */
const PROCESSING_TIMEOUT = 30000;

/**
 * Builds a small PNG in the page, to select. It is a solid colour, so it stays under any compression threshold,
 * and it is 4:3, which is not the ratio of most fields with an `aspectRatio`, so the field has to render it.
 */
async function createTestImage(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('The page cannot create a canvas to build a test image');
    }
    context.fillStyle = '#3f51b5';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#ffc107';
    context.fillRect(0, 0, canvas.width / 2, canvas.height / 2);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return {
    name: 'test-image.png',
    mimeType: 'image/png',
    buffer: Buffer.from(base64, 'base64'),
  };
}

/**
 * Registers Playwright tests for an IMAGE_UPLOAD field config, of either variant.
 * Call inside a `test.describe` block that has already navigated to the page.
 *
 * Tests generated based on config:
 * - If `label`: the `'field'` variant renders it; the `'inline'` variant renders it with `showLabel` and not without;
 *   and with an image selected, the edit action is named `<editButtonText> <label>`, as are the remove (unless
 *   `showClearFilesButton` is `false`), fit (`allowFitChange` with `aspectRatio`) and crop (`allowCrop` with `aspectRatio`) actions
 * - Always: selecting an image shows it, and the field finishes processing it
 * - Unless `showClearFilesButton` is `false`: the remove action clears the image (the `placeholderImageUrl` shows in
 *   its place when the config has one)
 * - If `Validators.required`, and `showClearFilesButton` is not `false` (it needs a way to clear the field): clearing
 *   a selected image shows the required error
 * - If `aspectRatio`: the image box has that width to height ratio, with an image selected
 *
 * The tests select a PNG, so the field's validators (`allowedFileExtValidator`, `maxFileSizeValidator`) must accept one.
 * An initial image does not matter: they select their own.
 */
export function testImageUploadField(config: ImageUploadFieldConfig) {
  const id = config.controlName;
  // read into consts so the narrowing from each `if` holds inside the test callbacks
  const label = config.label;
  const aspectRatio = config.aspectRatio;
  const placeholderUrl = config.placeholderImageUrl;
  const canClear = config.showClearFilesButton !== false;
  const inline = config.variant === 'inline';

  /** Clicks one of the actions over the image, which are revealed when the image is hovered */
  const clickAction = async (page: Page, action: ImageUploadAction) => {
    await getImageUploadImage(page, id).hover();
    await getImageUploadAction(page, id, action, config).click();
  };

  /** Selects the test image and waits until the field has processed it */
  const selectTestImage = async (page: Page) => {
    await selectImage(page, id, await createTestImage(page));
    await expect(getImageUploadImage(page, id)).toBeVisible({
      timeout: PROCESSING_TIMEOUT,
    });
    await waitForImageIdle(page, id, PROCESSING_TIMEOUT);
  };

  if (label) {
    if (!inline) {
      test('renders label', async ({ page }) => {
        await expect(getLabel(page, id)).toHaveText(label);
      });
    } else if (config.showLabel) {
      test('renders label', async ({ page }) => {
        await expect(
          getImageUpload(page, id).locator('.inline-label')
        ).toHaveText(label);
      });
    } else {
      test('does not render the label without showLabel', async ({ page }) => {
        await expect(getImageUpload(page, id)).toBeVisible();
        await expect(
          getImageUpload(page, id).locator('.inline-label')
        ).toHaveCount(0);
      });
    }

    test('names its actions after the label', async ({ page }) => {
      await selectTestImage(page);
      await expect(
        getImageUploadAction(page, id, 'edit', config)
      ).toBeVisible();
      if (canClear) {
        await expect(
          getImageUploadAction(page, id, 'remove', config)
        ).toBeVisible();
      }
      if (config.allowFitChange && aspectRatio) {
        await expect(
          getImageUploadAction(page, id, 'fit', config)
        ).toBeVisible();
      }
      if (config.allowCrop && aspectRatio) {
        await expect(
          getImageUploadAction(page, id, 'crop', config)
        ).toBeVisible();
      }
    });
  }

  test('shows a selected image', async ({ page }) => {
    await selectTestImage(page);
    await expect(getImageUploadImage(page, id)).toHaveAttribute(
      'src',
      /^(data|blob):/
    );
  });

  if (canClear) {
    test('remove clears the image', async ({ page }) => {
      await selectTestImage(page);
      await clickAction(page, 'remove');
      if (placeholderUrl) {
        await expect(getImageUploadImage(page, id)).toHaveAttribute(
          'src',
          placeholderUrl
        );
      } else {
        await expect(getImageUploadImage(page, id)).toHaveCount(0);
      }
    });

    if (config.validators?.includes(Validators.required)) {
      test('shows the required error after the image is removed', async ({
        page,
      }) => {
        await selectTestImage(page);
        await expect(getError(page, id, 'image-upload')).toHaveCount(0);

        await clickAction(page, 'remove');
        await expect(getError(page, id, 'image-upload')).toBeVisible();
      });
    }
  }

  if (aspectRatio) {
    test('keeps the aspect ratio of its image box', async ({ page }) => {
      await selectTestImage(page);
      const imageBox = getImageUpload(page, id).locator('.image-box');
      // the box's size is laid out by CSS, so it is read until it settles
      await expect
        .poll(
          async () => {
            const box = await imageBox.boundingBox();
            return box && box.height > 0
              ? Math.abs(box.width / box.height / aspectRatio - 1)
              : Infinity;
          },
          { message: `the image box is not ${aspectRatio}:1` }
        )
        .toBeLessThan(0.01);
    });
  }
}
