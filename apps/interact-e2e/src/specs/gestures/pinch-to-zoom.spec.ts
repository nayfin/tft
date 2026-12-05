import { test, expect, type Locator, type Page } from '@playwright/test';
import { getBox } from '@tft/interact-testing';
import { expectNear } from '../../support';

// The demo's MIN_SCALE and MAX_SCALE. The board's font-size is the scale in px
const MIN_SCALE = 0.2;
const MAX_SCALE = 5;

/** The scale, read from the board's font-size. */
async function getScale(board: Locator): Promise<number> {
  return parseFloat(
    await board.evaluate((el) => getComputedStyle(el).fontSize)
  );
}

/** Turns the mouse wheel by `notches` (negative is up) at the pointer, with ctrl held when `ctrl` is set. */
async function wheel(page: Page, notches: number, ctrl = true): Promise<void> {
  if (ctrl) {
    await page.keyboard.down('Control');
  }
  for (let i = 0; i < Math.abs(notches); i++) {
    await page.mouse.wheel(0, Math.sign(notches) * 100);
  }
  if (ctrl) {
    await page.keyboard.up('Control');
  }
}

test.describe('Pinch to zoom', () => {
  let board: Locator;

  test.beforeEach(async ({ page }) => {
    await page.goto('/interact-demo/features/gestures/pinch-to-zoom');
    board = page.locator('.gesturable');
    await expect(board).toHaveCSS('font-size', '1px');
    await page.mouse.move(300, 300);
  });

  test('ctrl+wheel up zooms in and ctrl+wheel down zooms out', async ({
    page,
  }) => {
    await wheel(page, -1);
    await expect.poll(() => getScale(board)).toBeGreaterThan(1);
    const zoomedIn = await getScale(board);

    await wheel(page, 1);
    await expect.poll(() => getScale(board)).toBeLessThan(zoomedIn);
  });

  test('the wheel without ctrl does not zoom', async ({ page }) => {
    await wheel(page, 2, false);
    // One ctrl+wheel notch after the plain ones, so the check runs after any change they could have made.
    // It alone zooms in; had the two plain notches zoomed out, the scale would end up below 1
    await wheel(page, -1);
    await expect.poll(() => getScale(board)).toBeGreaterThan(1);
  });

  test('zooming out stops at the minimum scale and zooming in at the maximum', async ({
    page,
  }) => {
    await wheel(page, 15);
    await expect.poll(() => getScale(board)).toBeCloseTo(MIN_SCALE, 5);

    await wheel(page, 25);
    await expect.poll(() => getScale(board)).toBeCloseTo(MIN_SCALE, 5);

    await wheel(page, -15);
    await expect.poll(() => getScale(board)).toBeCloseTo(MAX_SCALE, 5);
  });

  test('ctrl+wheel keeps the point under the cursor in place', async ({
    page,
  }) => {
    const draggable = page.locator('.draggable');
    const before = await getBox(draggable);
    // A point a quarter of the way into the draggable
    const x = before.x + before.width / 4;
    const y = before.y + before.height / 4;
    await page.mouse.move(x, y);

    await wheel(page, -1);
    await expect.poll(() => getScale(board)).toBeGreaterThan(1);

    const after = await getBox(draggable);
    expectNear(after.width / before.width, await getScale(board), 0.01);
    // The cursor is still a quarter of the way into the (now larger) draggable
    expectNear(after.x + after.width / 4, x);
    expectNear(after.y + after.height / 4, y);
  });
});
