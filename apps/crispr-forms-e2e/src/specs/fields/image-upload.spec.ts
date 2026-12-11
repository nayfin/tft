import {
  test,
  expect,
  getImageUploadAction,
  getMatFormField,
  selectImage,
  testForm,
} from '@tft/crispr-forms-testing';
import type { Page } from '@tft/crispr-forms-testing';
import { inlineRequiredImageConfig } from '../../../../../apps/documentation/src/app/crispr-forms-demo/fields/image-upload/image-upload.config';

const FIELD = 'processedImage';
const INITIAL_FIELD = 'initialImage';

/** The demo fields compress an image bigger than 0.05 MiB (`minCompressionThresholdMb` and `targetCompressedImageFileSizeMb`) */
const COMPRESSION_THRESHOLD_BYTES = 0.05 * 1024 * 1024;

/**
 * Side of the smallest test image that is always compressed: about 85 KB, ~1.6x the threshold.
 * Compressing it takes a fraction of a second. Compression runs on the main thread (the demo turns
 * the web worker off) and is CPU-bound, so it slows a lot when spec files run in parallel; keep the
 * images small, or a compression can outlast the test timeout and the field's 30 s `compressionTimeoutMs`.
 */
const COMPRESSIBLE_SIZE = 210;

/** Builds a noisy square PNG with sides of `size` px, at least COMPRESSIBLE_SIZE to be compressed */
async function createImage(page: Page, size: number): Promise<Buffer> {
  const base64 = await page.evaluate((size) => {
    // a noisy gradient: big as a PNG, but it compresses well as a JPEG
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const imageData = ctx.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
      const x = i % size;
      const y = Math.floor(i / size);
      const noise = Math.floor(Math.random() * 24);
      imageData.data[i * 4] = ((x * 255) / size + noise) % 256;
      imageData.data[i * 4 + 1] = ((y * 255) / size + noise) % 256;
      imageData.data[i * 4 + 2] = ((x + y) * 128) / size + noise;
      imageData.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png').split(',')[1];
  }, size);
  return Buffer.from(base64, 'base64');
}

test.describe('Image Upload Field processing state', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/image-upload');
    await expect(getMatFormField(page, FIELD)).toBeVisible();
  });

  test('reports processing (form invalid) while compressing, then idle (form valid)', async ({
    page,
  }) => {
    const image = await createImage(page, COMPRESSIBLE_SIZE);
    // guard: the image must be large enough to be compressed
    expect(image.length).toBeGreaterThan(COMPRESSION_THRESHOLD_BYTES);

    await selectImage(page, FIELD, {
      name: 'large.png',
      mimeType: 'image/png',
      buffer: image,
    });

    await expect(page.locator('[data-testid="processing-log"] li')).toHaveText(
      ['processing:INVALID', 'idle:VALID'],
      { timeout: 30000 }
    );
    // filesChanged fires exactly once, with the processed file
    const filesChanged = page.locator('[data-testid="files-changed-log"] li');
    await expect(filesChanged).toHaveCount(1);
    await expect(filesChanged).toHaveText(/^large\.png:\d+$/);
    const processedSize = Number(
      (await filesChanged.textContent()).split(':')[1]
    );
    expect(processedSize).toBeGreaterThan(0);
    expect(processedSize).toBeLessThan(image.length);
    // the compressed image is previewed once processing has finished
    await expect(getMatFormField(page, FIELD).locator('img')).toBeVisible();
    await expect(
      getMatFormField(page, FIELD).locator('[data-testid="image-processing"]')
    ).toHaveCount(0);
  });

  test('reports failed (form invalid) for a corrupt image and recovers on a valid one', async ({
    page,
  }) => {
    const corrupt = Buffer.alloc(120 * 1024);
    for (let i = 0; i < corrupt.length; i++)
      corrupt[i] = Math.floor(Math.random() * 256);

    await selectImage(page, FIELD, {
      name: 'bad.jpg',
      mimeType: 'image/jpeg',
      buffer: corrupt,
    });

    const log = page.locator('[data-testid="processing-log"] li');
    await expect(log).toHaveText(['processing:INVALID', 'failed:INVALID']);
    // filesChanged does not fire for a failure
    await expect(
      page.locator('[data-testid="files-changed-log"] li')
    ).toHaveCount(0);
    // the failure shows once, as the control error
    await expect(
      page.locator(
        `crispr-image-upload-field:has([data-testid="${FIELD}"]) p.tft-control-error`
      )
    ).toContainText('Unable to process "bad.jpg"');
    await expect(
      page.locator(
        `crispr-image-upload-field:has([data-testid="${FIELD}"]) :is(p, span, div):text("Unable to process")`
      )
    ).toHaveCount(1);

    // selecting a valid image recovers the field
    const image = await createImage(page, COMPRESSIBLE_SIZE);
    await selectImage(page, FIELD, {
      name: 'good.png',
      mimeType: 'image/png',
      buffer: image,
    });

    await expect(log).toHaveText(
      [
        'processing:INVALID',
        'failed:INVALID',
        'processing:INVALID',
        'idle:VALID',
      ],
      { timeout: 30000 }
    );
    await expect(
      page.locator('[data-testid="files-changed-log"] li')
    ).toHaveText(/^good\.png:\d+$/);
    await expect(
      page.locator(
        `crispr-image-upload-field:has([data-testid="${FIELD}"]) p.tft-control-error`
      )
    ).toHaveCount(0);
    await expect(getMatFormField(page, FIELD).locator('img')).toBeVisible();
  });

  test('cancels an in-flight compression and reports idle when the field is destroyed', async ({
    page,
  }) => {
    const image = await createImage(page, COMPRESSIBLE_SIZE);
    // select the file and destroy the form in the same task, so that the form is
    // guaranteed to be destroyed before the compression has finished
    await page.evaluate(
      ({ base64, field }) => {
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const transfer = new DataTransfer();
        transfer.items.add(
          new File([bytes], 'large.png', { type: 'image/png' })
        );
        const input = document.querySelector<HTMLInputElement>(
          `[data-testid="${field}"] input[type="file"]`
        );
        input.files = transfer.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        document
          .querySelector<HTMLButtonElement>(
            '[data-testid="toggle-processing-form"]'
          )
          .click();
      },
      { base64: image.toString('base64'), field: FIELD }
    );
    await expect(getMatFormField(page, FIELD)).toHaveCount(0);

    // give the in-flight compression time to finish, then make sure it had no effect
    await page.waitForTimeout(4000);
    // the destroyed field reports idle (with the form valid again) exactly once, and nothing afterwards
    await expect(page.locator('[data-testid="processing-log"] li')).toHaveText([
      'processing:INVALID',
      'idle:VALID',
    ]);
    await expect(
      page.locator('[data-testid="files-changed-log"] li')
    ).toHaveCount(0);
  });

  test('keeps the previous image under a scrim while the next one is being prepared, and then shows only the new one', async ({
    page,
  }) => {
    const field = getMatFormField(page, FIELD);
    const first = await createImage(page, COMPRESSIBLE_SIZE);
    await selectImage(page, FIELD, {
      name: 'first.png',
      mimeType: 'image/png',
      buffer: first,
    });
    await expect(field.locator('img')).toBeVisible({ timeout: 30000 });
    const firstSrc = await field.locator('img').getAttribute('src');
    expect(firstSrc).toMatch(/^data:image/);

    // record every src an img inside the field has from now on, and whether a scrim and the progress box showed
    await page.evaluate((field) => {
      const seen: (string | null)[] = [];
      (window as any).__seenImageSrcs = seen;
      const scrimSrcs: (string | null)[] = [];
      (window as any).__scrimImageSrcs = scrimSrcs;
      const root = document.querySelector(`[data-testid="${field}"]`);
      const record = () => {
        const src =
          root.querySelector('.image-box img')?.getAttribute('src') ?? null;
        seen.push(src);
        if (root.querySelector('.processing-scrim')) scrimSrcs.push(src);
        if (root.querySelector('crispr-selected-file'))
          (window as any).__progressBox = true;
      };
      new MutationObserver(record).observe(root, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['src'],
      });
    }, FIELD);

    const second = await createImage(page, COMPRESSIBLE_SIZE);
    await selectImage(page, FIELD, {
      name: 'second.png',
      mimeType: 'image/png',
      buffer: second,
    });
    await expect(page.locator('[data-testid="processing-log"] li')).toHaveCount(
      4,
      { timeout: 30000 }
    );
    await expect(field.locator('img')).toBeVisible();
    await expect
      .poll(async () => field.locator('img').getAttribute('src'))
      .not.toBe(firstSrc);

    const { seen, scrimSrcs, progressBox } = await page.evaluate(() => ({
      seen: (window as any).__seenImageSrcs as (string | null)[],
      scrimSrcs: (window as any).__scrimImageSrcs as (string | null)[],
      progressBox: !!(window as any).__progressBox,
    }));
    const finalSrc = await field.locator('img').getAttribute('src');
    // the old image stayed under the scrim, and neither the dropzone nor a progress box took its place
    expect(scrimSrcs.length).toBeGreaterThan(0);
    for (const src of scrimSrcs) expect(src).toBe(firstSrc);
    expect(progressBox).toBe(false);
    expect(seen).not.toContain(null);
    // after the scrim only the new image shows: the old one never comes back
    const firstNew = seen.findIndex((src) => src === finalSrc);
    expect(firstNew).toBeGreaterThanOrEqual(0);
    expect(seen.slice(firstNew)).not.toContain(firstSrc);
    await expect(field.locator('.processing-scrim')).toHaveCount(0);
  });
});

test.describe('Image Upload Field preview with an initial value', () => {
  const initialField = (page: Page) => getMatFormField(page, INITIAL_FIELD);
  const initialPreview = (page: Page) => initialField(page).locator('img');

  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/image-upload');
    await expect(initialField(page)).toBeVisible();
  });

  test('shows the initial image', async ({ page }) => {
    await expect(initialPreview(page)).toHaveAttribute(
      'src',
      /^data:image\/png;base64,/
    );
  });

  test('does not show the stale initial image after processing fails', async ({
    page,
  }) => {
    await expect(initialPreview(page)).toBeVisible();
    const corrupt = Buffer.alloc(120 * 1024);
    for (let i = 0; i < corrupt.length; i++)
      corrupt[i] = Math.floor(Math.random() * 256);

    await selectImage(page, INITIAL_FIELD, {
      name: 'bad.jpg',
      mimeType: 'image/jpeg',
      buffer: corrupt,
    });

    await expect(
      page.locator(
        `crispr-image-upload-field:has([data-testid="${INITIAL_FIELD}"]) p.tft-control-error`
      )
    ).toContainText('Unable to process "bad.jpg"');
    await expect(initialPreview(page)).toHaveCount(0);
    await expect(initialField(page).locator('.drop-container')).toBeVisible();
  });
});

test.describe('Image Upload Field compression timeout', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/image-upload');
    await expect(getMatFormField(page, 'timeoutImage')).toBeVisible();
  });
  const TIMEOUT_FIELD = 'timeoutImage';
  const timeoutLog = (page: Page) =>
    page.locator('[data-testid="timeout-log"] li');

  test('fails with a "took too long" message when compression exceeds compressionTimeoutMs, then recovers on a small image', async ({
    page,
  }) => {
    // a large image needs compression, which can not finish within the field's 1 ms timeout
    const large = await createImage(page, COMPRESSIBLE_SIZE);
    await selectImage(page, TIMEOUT_FIELD, {
      name: 'large.png',
      mimeType: 'image/png',
      buffer: large,
    });

    await expect(timeoutLog(page)).toHaveText([
      'processing:INVALID',
      'failed:INVALID',
    ]);
    await expect(
      page.locator(
        `crispr-image-upload-field:has([data-testid="${TIMEOUT_FIELD}"]) p.tft-control-error`
      )
    ).toHaveText(
      'Compressing "large.png" took too long. Please try again or choose a smaller image.'
    );

    // a small image is not compressed, so there is nothing to time out and the field recovers
    const small = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      'base64'
    );
    await selectImage(page, TIMEOUT_FIELD, {
      name: 'small.png',
      mimeType: 'image/png',
      buffer: small,
    });

    await expect(timeoutLog(page)).toHaveText([
      'processing:INVALID',
      'failed:INVALID',
      'processing:INVALID',
      'idle:VALID',
    ]);
    await expect(
      page.locator(
        `crispr-image-upload-field:has([data-testid="${TIMEOUT_FIELD}"]) p.tft-control-error`
      )
    ).toHaveCount(0);
  });
});

test.describe('Image Upload Field form processing state', () => {
  const state = (page: Page) =>
    page.locator('[data-testid="form-processing-state"]');
  const saveButton = (page: Page) =>
    page.locator('[data-testid="save-button"]');

  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/image-upload');
    await expect(getMatFormField(page, FIELD)).toBeVisible();
  });

  test('is idle with Save enabled before an image is selected', async ({
    page,
  }) => {
    await expect(state(page)).toHaveText('Form processing state: idle');
    await expect(saveButton(page)).toBeEnabled();
  });

  test('reports processing while an image is compressing, then idle with Save enabled', async ({
    page,
  }) => {
    const image = await createImage(page, COMPRESSIBLE_SIZE);

    await selectImage(page, FIELD, {
      name: 'large.png',
      mimeType: 'image/png',
      buffer: image,
    });

    // Compression runs on the main thread in the demo and can block the page right after it starts, so the
    // live 'processing' text (and the disabled Save it drives) may be on screen too briefly to observe. The
    // form's processingStateChange log keeps every change, so assert the sequence from it.
    await expect(
      page.locator('[data-testid="form-processing-log"] li')
    ).toHaveText(['processing', 'idle'], { timeout: 30000 });
    await expect(state(page)).toHaveText('Form processing state: idle');
    await expect(saveButton(page)).toBeEnabled();
  });

  test('keeps Save disabled after a failure and enables it once a valid image is selected', async ({
    page,
  }) => {
    const corrupt = Buffer.alloc(120 * 1024);
    for (let i = 0; i < corrupt.length; i++)
      corrupt[i] = Math.floor(Math.random() * 256);

    await selectImage(page, FIELD, {
      name: 'bad.jpg',
      mimeType: 'image/jpeg',
      buffer: corrupt,
    });

    await expect(state(page)).toHaveText('Form processing state: failed');
    await expect(saveButton(page)).toBeDisabled();

    const image = await createImage(page, COMPRESSIBLE_SIZE);
    await selectImage(page, FIELD, {
      name: 'good.png',
      mimeType: 'image/png',
      buffer: image,
    });

    await expect(state(page)).toHaveText('Form processing state: idle', {
      timeout: 30000,
    });
    await expect(saveButton(page)).toBeEnabled();
  });
});

test.describe('Image Upload Field layout', () => {
  const field = (page: Page, name: string) => getMatFormField(page, name);
  const imageButton = (page: Page, name: string) =>
    field(page, name).locator('.image-button');
  const actions = (page: Page, name: string) =>
    field(page, name).locator('.actions');
  const action = (page: Page, name: string, label: string) =>
    field(page, name).getByRole('button', { name: label, exact: true });

  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/image-upload');
    await expect(field(page, 'emptyOutline')).toBeVisible();
  });

  test('an empty field without a placeholder has the dropzone and a Select button, and nothing to edit or clear', async ({
    page,
  }) => {
    await expect(
      field(page, 'emptyOutline').locator('.drop-container')
    ).toBeVisible();
    await expect(
      action(
        page,
        'emptyOutline',
        'Select image Empty, no placeholder (outline)'
      )
    ).toBeVisible();
    await expect(imageButton(page, 'emptyOutline')).toHaveCount(0);
    await expect(actions(page, 'emptyOutline')).toHaveCount(0);
  });

  test('an empty field with a placeholder shows it as a button, without a Select or Clear button', async ({
    page,
  }) => {
    const name = 'placeholderOutline';
    const label = 'Empty, with a placeholder (outline)';
    await expect(imageButton(page, name).locator('img')).toHaveAttribute(
      'src',
      /image-upload-placeholder\.svg$/
    );
    // the image is a click target only; the edit action is the one named button that opens the picker
    await expect(imageButton(page, name)).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    await expect(imageButton(page, name)).toHaveAttribute('tabindex', '-1');
    await expect(
      field(page, name).getByRole('button', { name: `Change image ${label}` })
    ).toHaveCount(1);
    await expect(field(page, name).locator('.button-container')).toHaveCount(0);
    await expect(
      field(page, name).getByRole('button', { name: `Select image ${label}` })
    ).toHaveCount(0);
    await expect(
      field(page, name).getByRole('button', { name: `Remove image ${label}` })
    ).toHaveCount(0);
  });

  for (const name of ['placeholderOutline', 'filledFill']) {
    test(`${name}: the actions are hidden until the image is hovered`, async ({
      page,
    }) => {
      await expect(actions(page, name)).toHaveCSS('opacity', '0');
      await expect(actions(page, name)).toHaveCSS('pointer-events', 'none');
      await imageButton(page, name).hover();
      await expect(actions(page, name)).toHaveCSS('opacity', '1');
      await expect(actions(page, name)).toHaveCSS('pointer-events', 'auto');
      // moving away hides them again
      await page.mouse.move(0, 0);
      await expect(actions(page, name)).toHaveCSS('opacity', '0');
    });

    test(`${name}: keyboard focus reaches the edit action first and reveals the actions`, async ({
      page,
    }) => {
      await expect(actions(page, name)).toHaveCSS('opacity', '0');
      // Tab through the page, as a keyboard user would, until focus is in this field's actions
      await page.locator('body').click({ position: { x: 0, y: 0 } });
      const edit = actions(page, name).getByRole('button').first();
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        if (await edit.evaluate((el) => el === document.activeElement)) break;
      }
      // the image button was not a stop on the way
      await expect(edit).toBeFocused();
      await expect(imageButton(page, name)).not.toBeFocused();
      await expect(actions(page, name)).toHaveCSS('opacity', '1');
    });
  }

  test('the image box hugs the image, with the actions in the image corner', async ({
    page,
  }) => {
    const name = 'filledFill';
    const box = await field(page, name).locator('.image-box').boundingBox();
    const img = await field(page, name).locator('.image-box img').boundingBox();
    const actionsBox = await actions(page, name).boundingBox();
    expect(box).not.toBeNull();
    expect(Math.abs(box.width - img.width)).toBeLessThan(2);
    expect(Math.abs(box.height - img.height)).toBeLessThan(2);
    // the actions are inside the image, near its top-right corner
    expect(actionsBox.x + actionsBox.width).toBeLessThanOrEqual(
      img.x + img.width
    );
    expect(actionsBox.x + actionsBox.width).toBeGreaterThan(
      img.x + img.width - 24
    );
    // and the box is narrower than the field, which the dropzone fills
    const fieldBox = await field(page, name).boundingBox();
    expect(box.width).toBeLessThan(fieldBox.width - 100);
    const drop = await field(page, 'emptyOutline')
      .locator('.image-box')
      .boundingBox();
    const emptyField = await field(page, 'emptyOutline').boundingBox();
    expect(drop.width).toBeGreaterThan(emptyField.width - 80);
  });

  test('an empty field without a placeholder offers Reset next to Select once an initial image is cleared', async ({
    page,
  }) => {
    const name = 'resetNoPlaceholder';
    const label = 'Filled, with Reset, no placeholder (outline)';
    await imageButton(page, name).hover();
    await getImageUploadAction(page, name, 'remove', { label }).click();
    const dropzone = field(page, name).locator('.drop-container');
    await expect(dropzone).toBeVisible();
    await expect(
      dropzone.getByRole('button', { name: `Select image ${label}` })
    ).toBeVisible();
    await getImageUploadAction(page, name, 'undo', { label }).click();
    await expect(imageButton(page, name).locator('img')).toHaveAttribute(
      'src',
      /image-upload-sample\.svg$/
    );
  });

  test('the edit action and the image open the file chooser', async ({
    page,
  }) => {
    const name = 'filledFill';
    const label = 'Filled (fill)';
    await imageButton(page, name).hover();
    const [fromEdit] = await Promise.all([
      page.waitForEvent('filechooser'),
      getImageUploadAction(page, name, 'edit', { label }).click(),
    ]);
    expect(fromEdit.isMultiple()).toBe(false);

    const [fromImage] = await Promise.all([
      page.waitForEvent('filechooser'),
      imageButton(page, name).click(),
    ]);
    expect(fromImage.isMultiple()).toBe(false);
  });

  test('the placeholder opens the file chooser', async ({ page }) => {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      imageButton(page, 'placeholderFill').click(),
    ]);
    expect(chooser.isMultiple()).toBe(false);
  });

  test('clearing a filled image brings back the placeholder, and Reset restores the image', async ({
    page,
  }) => {
    const name = 'filledOutline';
    const label = 'Filled, with Reset (outline)';
    const image = imageButton(page, name).locator('img');
    await expect(image).toHaveAttribute('src', /image-upload-sample\.svg$/);
    // Reset is only offered once the value differs from the initial value
    await expect(
      getImageUploadAction(page, name, 'undo', { label })
    ).toHaveCount(0);

    await imageButton(page, name).hover();
    await getImageUploadAction(page, name, 'remove', { label }).click();
    await expect(image).toHaveAttribute(
      'src',
      /image-upload-placeholder\.svg$/
    );

    await imageButton(page, name).hover();
    await getImageUploadAction(page, name, 'undo', { label }).click();
    await expect(image).toHaveAttribute('src', /image-upload-sample\.svg$/);
    await expect(
      getImageUploadAction(page, name, 'undo', { label })
    ).toHaveCount(0);
  });

  test('selecting a file replaces the placeholder, and a file dropped on an image replaces it', async ({
    page,
  }) => {
    const image = await createImage(page, 60);
    await selectImage(page, 'placeholderFill', {
      name: 'small.png',
      mimeType: 'image/png',
      buffer: image,
    });
    await expect(
      imageButton(page, 'placeholderFill').locator('img')
    ).toHaveAttribute('src', /^data:image\/png/);

    // drop onto the filled image
    await page.evaluate(
      ({ base64, name }) => {
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const transfer = new DataTransfer();
        transfer.items.add(
          new File([bytes], 'dropped.png', { type: 'image/png' })
        );
        document
          .querySelector(`[data-testid="${name}"] .image-box`)
          .dispatchEvent(
            new DragEvent('drop', {
              bubbles: true,
              cancelable: true,
              dataTransfer: transfer,
            })
          );
      },
      { base64: image.toString('base64'), name: 'filledFill' }
    );
    await expect(
      imageButton(page, 'filledFill').locator('img')
    ).toHaveAttribute('src', /^data:image\/png/);
  });
});

test.describe('Image Upload Field inline variant', () => {
  const field = (page: Page, name: string) => getMatFormField(page, name);
  const box = (page: Page, name: string) =>
    field(page, name).locator('.image-box');
  const actions = (page: Page, name: string) =>
    field(page, name).locator('.actions');

  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/image-upload');
    await expect(field(page, 'coverImage')).toBeVisible();
  });

  test('has no form field frame', async ({ page }) => {
    for (const name of ['coverImage', 'bannerImage', 'inlineRequired']) {
      await expect(field(page, name).locator('mat-form-field')).toHaveCount(0);
      await expect(field(page, name).locator('.image-box')).toBeVisible();
    }
    // the label is only shown when asked for
    await expect(
      field(page, 'coverImage').locator('.inline-label')
    ).toHaveCount(0);
    await expect(
      field(page, 'inlineRequired').locator('.inline-label')
    ).toHaveText('Photo ID');
  });

  test('the cover image fills the card width and keeps a 16:9 ratio', async ({
    page,
  }) => {
    const card = await page
      .locator('[data-testid="inline-card"]')
      .boundingBox();
    const cover = await box(page, 'coverImage').boundingBox();
    expect(Math.abs(cover.width - card.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(cover.height - (cover.width * 9) / 16)).toBeLessThanOrEqual(
      1
    );
    // the image covers the box
    const img = await box(page, 'coverImage').locator('img').boundingBox();
    expect(Math.abs(img.width - cover.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(img.height - cover.height)).toBeLessThanOrEqual(1);
  });

  test('the banner keeps a 3:1 ratio at the width of its container', async ({
    page,
  }) => {
    const banner = await box(page, 'bannerImage').boundingBox();
    expect(Math.abs(banner.height - banner.width / 3)).toBeLessThanOrEqual(1);
    const form = await field(page, 'bannerImage').boundingBox();
    expect(Math.abs(banner.width - form.width)).toBeLessThanOrEqual(1);
    // an empty field without a placeholder has the same box
    const required = await box(page, 'inlineRequired').boundingBox();
    expect(Math.abs(required.height - required.width / 2)).toBeLessThanOrEqual(
      1
    );
  });

  for (const name of ['coverImage', 'bannerImage']) {
    test(`${name}: the actions show on hover and on keyboard focus`, async ({
      page,
    }) => {
      await expect(actions(page, name)).toHaveCSS('opacity', '0');
      await box(page, name).hover();
      await expect(actions(page, name)).toHaveCSS('opacity', '1');
      await page.mouse.move(0, 0);
      await expect(actions(page, name)).toHaveCSS('opacity', '0');

      await page.locator('body').click({ position: { x: 0, y: 0 } });
      const edit = actions(page, name).getByRole('button').first();
      for (let i = 0; i < 40; i++) {
        await page.keyboard.press('Tab');
        if (await edit.evaluate((el) => el === document.activeElement)) break;
      }
      await expect(edit).toBeFocused();
      await expect(actions(page, name)).toHaveCSS('opacity', '1');
    });
  }

  test('editing through the file chooser replaces the placeholder, and the actions are named after the label', async ({
    page,
  }) => {
    const name = 'bannerImage';
    await box(page, name).hover();
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      actions(page, name)
        .getByRole('button', { name: 'Change image Profile banner' })
        .click(),
    ]);
    const image = await createImage(page, 60);
    await chooser.setFiles({
      name: 'banner.png',
      mimeType: 'image/png',
      buffer: image,
    });
    await expect(box(page, name).locator('img')).toHaveAttribute(
      'src',
      /^data:image\/png/
    );
    await box(page, name).hover();
    await expect(
      actions(page, name).getByRole('button', {
        name: 'Remove image Profile banner',
      })
    ).toBeVisible();
  });

  test('a required field shows its error under the box on submit, and drops it once an image is selected', async ({
    page,
  }) => {
    const name = 'inlineRequired';
    await expect(field(page, name).locator('.inline-hint')).toHaveText(
      'A photo of your ID card'
    );
    await expect(field(page, name).locator('p.tft-control-error')).toHaveCount(
      0
    );

    await page
      .getByRole('button', { name: 'SUBMIT', exact: true })
      .last()
      .click();

    const error = field(page, name).locator('p.tft-control-error');
    await expect(error).toBeVisible();
    await expect(error).toContainText('required');
    // under the box, and the hint gives way to it
    const boxBox = await box(page, name).boundingBox();
    const errorBox = await error.boundingBox();
    expect(errorBox.y).toBeGreaterThanOrEqual(boxBox.y + boxBox.height - 1);
    await expect(field(page, name).locator('.inline-hint')).toHaveCount(0);

    const image = await createImage(page, 60);
    await selectImage(page, name, {
      name: 'id.png',
      mimeType: 'image/png',
      buffer: image,
    });
    await expect(error).toHaveCount(0);
  });

  test('keeps the cover image under the scrim while a selected image compresses', async ({
    page,
  }) => {
    const name = 'compressedCover';
    const root = field(page, name);
    await expect(root.locator('.image-box img')).toHaveAttribute(
      'src',
      /image-upload-sample\.svg$/
    );
    // record the image under the box at every DOM change, so a short processing phase can't be missed
    await page.evaluate((name) => {
      const root = document.querySelector(`[data-testid="${name}"]`);
      const log = {
        withScrim: [] as (string | null)[],
        all: [] as (string | null)[],
        errorShown: false,
        errorInTree: false,
      };
      (window as any).__coverLog = log;
      new MutationObserver(() => {
        const src =
          root.querySelector('.image-box img')?.getAttribute('src') ?? null;
        log.all.push(src);
        if (root.querySelector('.processing-scrim')) {
          log.withScrim.push(src);
          const error = root.querySelector('.tft-control-error');
          if (error) {
            const style = getComputedStyle(error);
            const rect = error.getBoundingClientRect();
            // shown to a sighted user: it takes room, or is more than the 1px box of a visually hidden element
            if (style.display !== 'none' && (rect.width > 1 || rect.height > 1))
              log.errorShown = true;
            // in the accessibility tree: not display: none, not visibility: hidden
            if (
              style.display !== 'none' &&
              style.visibility === 'visible' &&
              error.textContent?.trim() ===
                'Please wait while the image is processed'
            )
              log.errorInTree = true;
          }
        }
      }).observe(root, { subtree: true, childList: true, attributes: true });
    }, name);

    const image = await createImage(page, COMPRESSIBLE_SIZE);
    await selectImage(page, name, {
      name: 'large.png',
      mimeType: 'image/png',
      buffer: image,
    });

    await expect(root.locator('.image-box img')).toHaveAttribute(
      'src',
      /^data:image\//,
      { timeout: 30000 }
    );
    const log = await page.evaluate(() => (window as any).__coverLog);
    // the scrim was shown over the old image, and neither the placeholder nor the dropzone showed in between
    expect(log.withScrim.length).toBeGreaterThan(0);
    for (const src of log.withScrim)
      expect(src).toMatch(/image-upload-sample\.svg$/);
    for (const src of log.all) expect(src).not.toMatch(/placeholder/);
    expect(log.all).not.toContain(null);
    // the "please wait" error is not shown under the box while the scrim is, but it is not removed either: it is
    // what a screen reader announces, so it is hidden visually only
    expect(log.errorShown).toBe(false);
    expect(log.errorInTree).toBe(true);
    await expect(root.locator('.processing-scrim')).toHaveCount(0);
  });

  test('announces the processing message through a live region that is in the page before it, hidden visually only, and the scrim says nothing itself', async ({
    page,
  }) => {
    const name = 'compressedCover';
    const root = field(page, name);
    // the region is there, polite and empty, before the image does anything
    const region = root.locator('tft-control-error');
    await expect(region).toHaveCount(1);
    await expect(region).toHaveAttribute('aria-live', 'polite');
    await expect(region).toHaveAttribute('aria-atomic', 'true');
    await expect(region).toHaveText('');
    // mark the node, to tell later that it is the same one
    await region.evaluate((el) => el.setAttribute('data-was-here', ''));
    // hold the render back, so that the processing lasts long enough to look at
    await page.evaluate(() => {
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      let held = false;
      HTMLCanvasElement.prototype.toBlob = function (...args) {
        if (held) return toBlob.apply(this, args);
        held = true;
        setTimeout(() => toBlob.apply(this, args), 2500);
      };
    });

    await selectImage(page, name, {
      name: 'large.png',
      mimeType: 'image/png',
      buffer: await createImage(page, COMPRESSIBLE_SIZE),
    });

    const scrim = root.locator('.processing-scrim');
    await expect(scrim).toBeVisible();
    // the message went into the region that was already there
    await expect(region).toHaveText('Please wait while the image is processed');
    await expect(region).toHaveAttribute('data-was-here', '');
    // it is visually hidden (a 1px box, not display: none or visibility: hidden), so it is in the accessibility tree
    const hidden = await region.locator('p.tft-control-error').boundingBox();
    expect(hidden?.width).toBeLessThanOrEqual(1);
    expect(hidden?.height).toBeLessThanOrEqual(1);
    await expect(root).toMatchAriaSnapshot(
      `- paragraph: Please wait while the image is processed`
    );
    // the scrim is not a status region and has no text: the progress indicator is all it has
    await expect(scrim).not.toHaveAttribute('role', 'status');
    await expect(scrim).toHaveText('');
    await expect(scrim.getByRole('progressbar')).toHaveCount(1);

    // once it is done the region is emptied, and it is still the same one
    await expect(root.locator('.image-box img')).toHaveAttribute(
      'src',
      /^data:image\//,
      { timeout: 30000 }
    );
    await expect(scrim).toHaveCount(0);
    await expect(region).toHaveText('');
  });

  test('the error state turns the dropzone border to the error colour, and the line under the box is reserved only with a hint or validators', async ({
    page,
  }) => {
    const name = 'inlineRequired';
    const dropzone = field(page, name).locator('.drop-container');
    const before = await dropzone.evaluate(
      (el) => getComputedStyle(el).borderTopColor
    );

    await page
      .getByRole('button', { name: 'SUBMIT', exact: true })
      .last()
      .click();
    await expect(
      field(page, name).locator('p.tft-control-error')
    ).toBeVisible();

    await expect(field(page, name).locator('.image-box')).toHaveClass(
      /invalid/
    );
    const after = await dropzone.evaluate(
      (el) => getComputedStyle(el).borderTopColor
    );
    expect(after).not.toBe(before);

    // a cover image has no hint or validators: its field is exactly as tall as its box
    const cover = await field(page, 'coverImage').boundingBox();
    const coverBox = await box(page, 'coverImage').boundingBox();
    expect(Math.abs(cover.height - coverBox.height)).toBeLessThanOrEqual(1);
    // a field with a hint or validators keeps its 16px line
    const required = await field(page, name).boundingBox();
    const requiredBox = await box(page, name).boundingBox();
    expect(required.height).toBeGreaterThanOrEqual(requiredBox.height + 16);
  });
});

/** A solid red image of `width` x `height`, as a file of `mimeType`, so padding around it is easy to tell from it */
async function createSolidImage(
  page: Page,
  width: number,
  height: number,
  mimeType: 'image/png' | 'image/jpeg'
): Promise<Buffer> {
  const base64 = await page.evaluate(
    ({ width, height, mimeType }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ff0000';
      ctx.fillRect(0, 0, width, height);
      return canvas.toDataURL(mimeType, 1).split(',')[1];
    },
    { width, height, mimeType }
  );
  return Buffer.from(base64, 'base64');
}

test.describe('Image Upload Field baked fit', () => {
  const FIT_FIELD = 'fitSquare';
  const field = (page: Page, name = FIT_FIELD) => getMatFormField(page, name);
  const fitLog = (page: Page) => page.locator('[data-testid="fit-log"] li');
  const toggle = (page: Page, name = FIT_FIELD) =>
    field(page, name).locator('.actions button[aria-pressed]');
  /** Presses the toggle like a pointer user: the actions show once the image is hovered */
  async function pressToggle(page: Page, name = FIT_FIELD) {
    await field(page, name).locator('.image-box').hover();
    await toggle(page, name).click();
  }

  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/image-upload');
    await expect(field(page)).toBeVisible();
  });

  async function select(
    page: Page,
    mimeType: 'image/png' | 'image/jpeg',
    name: string
  ) {
    await selectImage(page, FIT_FIELD, {
      name,
      mimeType,
      buffer: await createSolidImage(page, 400, 300, mimeType),
    });
  }

  /** The pixel at (`x`, `y`) of the image the demo shows for the file the field gave the control */
  async function resultPixel(page: Page, x: number, y: number) {
    return page.evaluate(
      async ({ x, y }) => {
        const img = document.querySelector<HTMLImageElement>(
          '[data-testid="fit-result"]'
        );
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        return Array.from(ctx.getImageData(x, y, 1, 1).data);
      },
      { x, y }
    );
  }

  test('has no toggle until an image is selected: nothing is baked into the initial state', async ({
    page,
  }) => {
    await expect(field(page).locator('.drop-container')).toBeVisible();
    await expect(toggle(page)).toHaveCount(0);
  });

  test('cover gives a 300 x 300 PNG from a 400 x 300 PNG, and contain a 400 x 400 one', async ({
    page,
  }) => {
    await select(page, 'image/png', 'photo.png');

    await expect(fitLog(page)).toHaveText(['photo.png:300x300:image/png']);
    await expect(field(page).locator('.image-box img')).toHaveCSS(
      'object-fit',
      'cover'
    );
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');

    await pressToggle(page);
    await expect(fitLog(page)).toHaveText([
      'photo.png:300x300:image/png',
      'photo.png:400x400:image/png',
    ]);
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(field(page).locator('.image-box img')).toHaveCSS(
      'object-fit',
      'contain'
    );

    // and back, from the file that was selected, not from the padded one
    await pressToggle(page);
    await expect(fitLog(page)).toHaveCount(3);
    await expect(fitLog(page).last()).toHaveText('photo.png:300x300:image/png');
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
  });

  test('the box has the ratio at imagePreviewHeight high, and keeps it when the field is narrower', async ({
    page,
  }) => {
    await select(page, 'image/png', 'photo.png');
    await expect(fitLog(page)).toHaveCount(1);

    const box = await field(page).locator('.image-box').boundingBox();
    expect(Math.abs(box.width - 200)).toBeLessThanOrEqual(1);
    expect(Math.abs(box.height - 200)).toBeLessThanOrEqual(1);
    const img = await field(page).locator('.image-box img').boundingBox();
    expect(Math.abs(img.width - box.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(img.height - box.height)).toBeLessThanOrEqual(1);

    await field(page).evaluate((el) => (el.style.width = '140px'));
    const narrow = await field(page).locator('.image-box').boundingBox();
    const container = await field(page).boundingBox();
    expect(narrow.width).toBeLessThanOrEqual(container.width);
    expect(narrow.width).toBeLessThan(200);
    expect(Math.abs(narrow.width - narrow.height)).toBeLessThanOrEqual(1);
  });

  test('a JPEG is padded with the fill colour, white, a PNG with transparency', async ({
    page,
  }) => {
    await select(page, 'image/jpeg', 'photo.jpg');
    await expect(fitLog(page)).toHaveText(['photo.jpg:300x300:image/jpeg']);
    // cover: red all over
    const [r, g, b] = await resultPixel(page, 2, 2);
    expect(r).toBeGreaterThan(200);
    expect(g).toBeLessThan(60);
    expect(b).toBeLessThan(60);

    await pressToggle(page);
    await expect(fitLog(page)).toHaveText([
      'photo.jpg:300x300:image/jpeg',
      'photo.jpg:400x400:image/jpeg',
    ]);
    // contain: the padding at the top is white, the image is in the middle
    const corner = await resultPixel(page, 2, 2);
    expect(corner[0]).toBeGreaterThan(240);
    expect(corner[1]).toBeGreaterThan(240);
    expect(corner[2]).toBeGreaterThan(240);
    expect(corner[3]).toBe(255);
    const middle = await resultPixel(page, 200, 200);
    expect(middle[0]).toBeGreaterThan(200);
    expect(middle[1]).toBeLessThan(60);

    await select(page, 'image/png', 'photo.png');
    await expect(fitLog(page)).toHaveCount(3);
    await expect(fitLog(page).last()).toHaveText('photo.png:300x300:image/png');
    await pressToggle(page);
    await expect(fitLog(page).last()).toHaveText('photo.png:400x400:image/png');
    // the padding of a PNG is transparent
    expect((await resultPixel(page, 2, 2))[3]).toBe(0);
  });

  test('an image that already has the ratio is passed through as it is, byte for byte', async ({
    page,
  }) => {
    for (const [mimeType, name] of [
      ['image/png', 'square.png'],
      ['image/jpeg', 'square.jpg'],
    ] as const) {
      const buffer = await createSolidImage(page, 300, 300, mimeType);
      const logged = fitLog(page);
      const before = await logged.count();
      await selectImage(page, FIT_FIELD, { name, mimeType, buffer });
      await expect(logged).toHaveCount(before + 1);
      await expect(logged.last()).toHaveText(`${name}:300x300:${mimeType}`);

      // the file the field gave the control, read back from the object url the demo made of it
      const base64 = await page.evaluate(async () => {
        const img = document.querySelector<HTMLImageElement>(
          '[data-testid="fit-result"]'
        );
        const blob = await (await fetch(img.src)).blob();
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = '';
        bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
        return btoa(binary);
      });
      expect(base64).toBe(Buffer.from(buffer).toString('base64'));
    }
  });

  test('the toggle is reachable by keyboard, is a pressed button, and keeps the focus when it is pressed', async ({
    page,
  }) => {
    await select(page, 'image/png', 'photo.png');
    await expect(fitLog(page)).toHaveCount(1);

    await page.locator('body').click({ position: { x: 0, y: 0 } });
    const button = toggle(page);
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      if (await button.evaluate((el) => el === document.activeElement)) break;
    }
    await expect(button).toBeFocused();
    await expect(button).toHaveAccessibleName('Show whole image Square image');
    await expect(button).toHaveAttribute('aria-pressed', 'false');
    // revealed by the focus
    await expect(field(page).locator('.actions')).toHaveCSS('opacity', '1');

    await page.keyboard.press('Enter');
    await expect(fitLog(page)).toHaveCount(2);
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle(page)).toBeFocused();

    await page.keyboard.press('Space');
    await expect(fitLog(page)).toHaveCount(3);
    await expect(toggle(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(toggle(page)).toBeFocused();
  });

  test('the inline cover card bakes the fit too: 16:9 from a 400 x 300 image, and the toggle shows the whole image', async ({
    page,
  }) => {
    const cover = getMatFormField(page, 'coverImage');
    const log = page.locator('[data-testid="cover-fit-log"] li');
    // the initial image is a URL: nothing to switch
    await expect(toggle(page, 'coverImage')).toHaveCount(0);

    await selectImage(page, 'coverImage', {
      name: 'cover.png',
      mimeType: 'image/png',
      buffer: await createSolidImage(page, 400, 300, 'image/png'),
    });
    await expect(log).toHaveText(['cover.png:400x225:image/png']);
    await expect(cover.locator('.image-box img')).toHaveCSS(
      'object-fit',
      'cover'
    );

    await pressToggle(page, 'coverImage');
    // 16:9 around 400x300 keeps the height and widens to 533
    await expect(log).toHaveText([
      'cover.png:400x225:image/png',
      'cover.png:533x300:image/png',
    ]);
    await expect(toggle(page, 'coverImage')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });
});

/** A 400 x 400 PNG of four solid quadrants: top left red, top right green, bottom left blue, bottom right yellow */
async function createQuadrantImage(page: Page): Promise<Buffer> {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 400;
    canvas.height = 400;
    const ctx = canvas.getContext('2d');
    const colours = ['#ff0000', '#00ff00', '#0000ff', '#ffff00'];
    colours.forEach((colour, index) => {
      ctx.fillStyle = colour;
      ctx.fillRect((index % 2) * 200, Math.floor(index / 2) * 200, 200, 200);
    });
    return canvas.toDataURL('image/png').split(',')[1];
  });
  return Buffer.from(base64, 'base64');
}

test.describe('Image Upload Field crop', () => {
  const CROP_FIELD = 'fitSquare';
  const LABEL = 'Square image';
  const RED = [255, 0, 0, 255];
  const field = (page: Page) => getMatFormField(page, CROP_FIELD);
  const fitLog = (page: Page) => page.locator('[data-testid="fit-log"] li');
  const cropAction = (page: Page) =>
    getImageUploadAction(page, CROP_FIELD, 'crop', { label: LABEL });
  const frame = (page: Page) =>
    page.getByRole('group', { name: `Crop ${LABEL}` });
  const applyButton = (page: Page) =>
    field(page).getByRole('button', { name: 'Apply', exact: true });
  const zoomThumb = (page: Page) =>
    field(page).locator('input[matSliderThumb]');

  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/image-upload');
    await expect(field(page)).toBeVisible();
    await selectImage(page, CROP_FIELD, {
      name: 'quadrants.png',
      mimeType: 'image/png',
      buffer: await createQuadrantImage(page),
    });
    // a 400 x 400 image already is square: the file passes through as it is
    await expect(fitLog(page)).toHaveText(['quadrants.png:400x400:image/png']);
  });

  /** Opens the crop mode like a pointer user: the actions show once the image is hovered */
  async function openCrop(page: Page) {
    await field(page).locator('.image-box').hover();
    await cropAction(page).click();
    await expect(frame(page)).toBeVisible();
    // the image has loaded: the crop can be applied
    await expect(applyButton(page)).toBeEnabled();
  }

  /** The pixel at (`x`, `y`) of the image the demo shows for the file the field gave the control */
  async function resultPixel(page: Page, x: number, y: number) {
    return page.evaluate(
      async ({ x, y }) => {
        const img = document.querySelector<HTMLImageElement>(
          '[data-testid="fit-result"]'
        );
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        return Array.from(ctx.getImageData(x, y, 1, 1).data);
      },
      { x, y }
    );
  }

  async function expectTopLeftQuadrant(page: Page) {
    await expect(fitLog(page)).toHaveText([
      'quadrants.png:400x400:image/png',
      'quadrants.png:200x200:image/png',
    ]);
    // the demo's preview of the file follows the log
    await expect(page.locator('[data-testid="fit-result"]')).toBeVisible();
    for (const [x, y] of [
      [100, 100],
      [2, 2],
      [197, 197],
      [2, 197],
      [197, 2],
    ]) {
      expect(await resultPixel(page, x, y)).toEqual(RED);
    }
  }

  test('the frame is a named group, described by its keys, and has the focus; the other actions are gone', async ({
    page,
  }) => {
    await openCrop(page);

    await expect(frame(page)).toBeFocused();
    await expect(frame(page)).toHaveAttribute('tabindex', '0');
    await expect(frame(page)).toHaveAccessibleDescription(/arrow keys/);
    await expect(frame(page)).toHaveAccessibleDescription(/Escape cancels/);
    await expect(field(page).locator('.actions')).toHaveCount(0);
    await expect(zoomThumb(page)).toHaveAccessibleName('Zoom');
    await expect(
      field(page).getByRole('button', { name: 'Cancel', exact: true })
    ).toHaveAttribute('type', 'button');
    await expect(applyButton(page)).toHaveAttribute('type', 'button');
  });

  test('zoom 2 on the top left quadrant by keyboard gives a 200 x 200 file of that quadrant', async ({
    page,
  }) => {
    await openCrop(page);

    // zoom 1 to 2 in four steps of a quarter
    for (let i = 0; i < 4; i++) await page.keyboard.press('+');
    // the visible part is 200 px wide: two steps of a quarter of it each way go from the middle to the corner
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press('Shift+ArrowLeft');
      await page.keyboard.press('Shift+ArrowUp');
    }
    await page.keyboard.press('Enter');

    await expectTopLeftQuadrant(page);
    // the mode is left, and the focus is back on the crop action
    await expect(frame(page)).toHaveCount(0);
    await expect(cropAction(page)).toBeFocused();
  });

  test('zoom 2 on the top left quadrant by dragging and the zoom slider gives a 200 x 200 file of that quadrant', async ({
    page,
  }) => {
    await openCrop(page);

    // the slider: from 1 to 2 in steps of 0.05
    await zoomThumb(page).focus();
    for (let i = 0; i < 20; i++) await page.keyboard.press('ArrowRight');
    await expect(zoomThumb(page)).toHaveValue('2');

    // dragging the image half the frame right and down brings the top left quadrant into the frame
    const box = await frame(page).boundingBox();
    const centerX = box.x + box.width / 2;
    const centerY = box.y + box.height / 2;
    await page.mouse.move(centerX, centerY);
    await page.mouse.down();
    await page.mouse.move(centerX + box.width / 2, centerY + box.height / 2, {
      steps: 10,
    });
    await page.mouse.up();
    await applyButton(page).click();

    await expectTopLeftQuadrant(page);
  });

  test('the wheel zooms, and the buttons apply and cancel', async ({
    page,
  }) => {
    await openCrop(page);
    const box = await frame(page).boundingBox();
    await page.mouse.move(box.x + 1, box.y + 1);
    // scrolling up zooms in around the top left corner of the frame, which stays the corner of the image
    for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -100);
    await expect
      .poll(async () => Number(await zoomThumb(page).inputValue()))
      .toBeGreaterThan(1.5);

    await applyButton(page).click();

    await expect(fitLog(page)).toHaveCount(2);
    const size = (await fitLog(page).last().textContent()).split(':')[1];
    const [width, height] = size.split('x').map(Number);
    expect(width).toBeLessThan(400);
    expect(width).toBe(height);
    // the corner stays: the top left of the result is the red quadrant
    expect(await resultPixel(page, 1, 1)).toEqual(RED);
  });

  test('Escape leaves the crop mode and the value as it was', async ({
    page,
  }) => {
    const before = await page
      .locator('[data-testid="fit-result"]')
      .getAttribute('src');
    await openCrop(page);
    await page.keyboard.press('+');
    await page.keyboard.press('Shift+ArrowLeft');

    await page.keyboard.press('Escape');

    await expect(frame(page)).toHaveCount(0);
    await expect(cropAction(page)).toBeFocused();
    await expect(fitLog(page)).toHaveText(['quadrants.png:400x400:image/png']);
    await expect(page.locator('[data-testid="fit-result"]')).toHaveAttribute(
      'src',
      before
    );
  });

  test('Cancel changes nothing either, and the fit toggle drops an applied crop', async ({
    page,
  }) => {
    await openCrop(page);
    await field(page)
      .getByRole('button', { name: 'Cancel', exact: true })
      .click();
    await expect(frame(page)).toHaveCount(0);
    await expect(fitLog(page)).toHaveCount(1);

    await openCrop(page);
    for (let i = 0; i < 4; i++) await page.keyboard.press('+');
    await page.keyboard.press('Enter');
    await expect(fitLog(page)).toHaveCount(2);

    // the toggle renders the whole image again, without the crop
    await field(page).locator('.image-box').hover();
    await field(page).locator('.actions button[aria-pressed]').click();
    await expect(fitLog(page).last()).toHaveText(
      'quadrants.png:400x400:image/png'
    );
  });
});

test.describe('Image Upload Field upload', () => {
  const UPLOAD_FIELD = 'uploadImage';
  const LABEL = 'Image that uploads';
  const field = (page: Page) => getMatFormField(page, UPLOAD_FIELD);
  const log = (page: Page) => page.locator('[data-testid="upload-log"] li');
  const urls = (page: Page) => page.locator('[data-testid="upload-urls"] li');
  const calls = (page: Page) => page.locator('[data-testid="upload-calls"] li');
  const aborted = (page: Page) =>
    page.locator('[data-testid="upload-aborted"] li');
  const value = (page: Page) => page.locator('[data-testid="upload-value"]');
  const scrim = (page: Page) => field(page).locator('.processing-scrim');
  // in the field variant the error is next to the form field, not inside it
  const error = (page: Page) =>
    page.locator(
      `crispr-image-upload-field:has([data-testid="${UPLOAD_FIELD}"]) p.tft-control-error`
    );
  // the live region of the control error: in the page before the image does anything, and the same one throughout
  const region = (page: Page) =>
    page.locator(
      `crispr-image-upload-field:has([data-testid="${UPLOAD_FIELD}"]) tft-control-error`
    );
  const urlOf = (name: string) => `assets/image-upload-sample.svg#${name}`;

  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/image-upload');
    await expect(field(page)).toBeVisible();
  });

  async function select(page: Page, name: string) {
    await selectImage(page, UPLOAD_FIELD, {
      name,
      mimeType: 'image/png',
      buffer: await createSolidImage(page, 40, 40, 'image/png'),
    });
  }

  test('goes processing, uploading, idle while the spinner shows the progress, and the control becomes the url', async ({
    page,
  }) => {
    await expect(value(page)).toHaveText('null');

    await select(page, 'first.png');

    // the local preview is under the scrim, which shows the progress; what is said is the control's error
    await expect(scrim(page)).not.toHaveAttribute('role', 'status');
    await expect(scrim(page)).toHaveText('');
    await expect(region(page)).toHaveText(
      'Please wait while the image uploads'
    );
    await expect(scrim(page).locator('mat-progress-spinner')).toBeVisible();
    await expect(field(page).locator('.image-box img')).toHaveAttribute(
      'src',
      /^data:image\/png/
    );
    // the form is invalid while it uploads (the control is required and null)
    await expect(value(page)).toHaveText('null');
    // the fake upload reports its progress
    await expect(scrim(page).locator('mat-progress-spinner')).toHaveAttribute(
      'mode',
      'determinate'
    );
    await expect(error(page)).toHaveText('Please wait while the image uploads');

    await expect(value(page)).toHaveText(urlOf('first.png'), {
      timeout: 10000,
    });
    await expect(log(page)).toHaveText([
      'processing:INVALID',
      'uploading:INVALID',
      'idle:VALID',
    ]);
    await expect(scrim(page)).toHaveCount(0);
    // the preview stays the local image, it does not switch to the url
    await expect(field(page).locator('.image-box img')).toHaveAttribute(
      'src',
      /^data:image\/png/
    );
    await expect(urls(page)).toHaveText([urlOf('first.png')]);
  });

  test('keeps the image after a failed upload, and Retry uploads it again without processing it again', async ({
    page,
  }) => {
    await page.getByTestId('fail-next-upload').locator('input').check();

    await select(page, 'first.png');

    await expect(log(page)).toHaveText(
      ['processing:INVALID', 'uploading:INVALID', 'failed:INVALID'],
      { timeout: 10000 }
    );
    await expect(error(page)).toHaveText(
      'Uploading "first.png" failed. Please try again.'
    );
    await expect(value(page)).toHaveText('null');
    // the local image is still there, not the dropzone
    await expect(field(page).locator('.image-box img')).toHaveAttribute(
      'src',
      /^data:image\/png/
    );
    await expect(field(page).locator('.drop-container')).toHaveCount(0);

    await field(page).locator('.image-box').hover();
    await getImageUploadAction(page, UPLOAD_FIELD, 'retry', {
      label: LABEL,
    }).click();

    await expect(value(page)).toHaveText(urlOf('first.png'), {
      timeout: 10000,
    });
    // only the upload ran again: one processing, two uploads
    await expect(log(page)).toHaveText([
      'processing:INVALID',
      'uploading:INVALID',
      'failed:INVALID',
      'uploading:INVALID',
      'idle:VALID',
    ]);
    await expect(calls(page)).toHaveText(['first.png', 'first.png']);
    await expect(
      getImageUploadAction(page, UPLOAD_FIELD, 'retry', { label: LABEL })
    ).toHaveCount(0);
  });

  test('gives the keyboard focus back after Retry: to Retry when it fails again, to the edit action when it succeeds', async ({
    page,
  }) => {
    const failNext = page.getByTestId('fail-next-upload').locator('input');
    const retry = getImageUploadAction(page, UPLOAD_FIELD, 'retry', {
      label: LABEL,
    });
    const edit = getImageUploadAction(page, UPLOAD_FIELD, 'edit', {
      label: LABEL,
    });
    await failNext.check();
    await select(page, 'first.png');
    await expect(log(page)).toHaveText(
      ['processing:INVALID', 'uploading:INVALID', 'failed:INVALID'],
      { timeout: 10000 }
    );

    // by keyboard, and the retry fails again
    await failNext.check();
    await retry.focus();
    await expect(retry).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(log(page)).toHaveText(
      [
        'processing:INVALID',
        'uploading:INVALID',
        'failed:INVALID',
        'uploading:INVALID',
        'failed:INVALID',
      ],
      { timeout: 10000 }
    );
    await expect(retry).toBeFocused();

    // and this time it succeeds
    await page.keyboard.press('Enter');
    await expect(value(page)).toHaveText(urlOf('first.png'), {
      timeout: 10000,
    });
    await expect(retry).toHaveCount(0);
    await expect(edit).toBeFocused();
  });

  test('selecting another image mid-upload cancels the first: its url never lands', async ({
    page,
  }) => {
    await select(page, 'first.png');
    await expect(scrim(page)).toBeVisible();
    await expect(region(page)).toHaveText(
      'Please wait while the image uploads'
    );

    await select(page, 'second.png');

    await expect(value(page)).toHaveText(urlOf('second.png'), {
      timeout: 10000,
    });
    await expect(calls(page)).toHaveText(['first.png', 'second.png']);
    await expect(aborted(page)).toHaveText(['first.png']);
    // wait past the time the first upload would have taken, from its start
    await page.waitForTimeout(1600);
    await expect(urls(page)).toHaveText([urlOf('second.png')]);
    await expect(value(page)).toHaveText(urlOf('second.png'));
  });
});

test.describe('Image Upload Field generated tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/crispr-forms-demo/fields/image-upload');
  });

  testForm(inlineRequiredImageConfig);
});
