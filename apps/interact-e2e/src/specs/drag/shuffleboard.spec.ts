import { test, expect, Locator, Page } from '@playwright/test';
import {
  Box,
  centerOf,
  getBox,
  pointIn,
  startDrag,
} from '@tft/interact-testing';
import { expectBoxNear } from '../../support';

/** Red pucks are 0 to 2 and blue pucks 3 to 5, listed here in the order they take their turns */
const TURN_ORDER = [0, 3, 1, 4, 2, 5];

/** A box relative to the board, which moves down when the reset button appears */
async function onBoard(page: Page, element: Locator): Promise<Box> {
  const board = await getBox(page.locator('tft-board'));
  const box = await getBox(element);
  return { ...box, x: box.x - board.x, y: box.y - board.y };
}

/** Drags a puck into the target zone and returns where its preview was released */
async function dropInTargetZone(
  page: Page,
  puck: Locator,
  heightFraction: number
): Promise<Box> {
  const preview = page.locator('tft-board > .puck');
  const zone = await getBox(page.locator('.target-zone'));
  const drag = await startDrag(page, centerOf(await getBox(puck)));
  await drag.moveTo(pointIn(zone, { x: 0.5, y: heightFraction }));
  // a release while the pointer is still moving would throw the puck with inertia
  await page.waitForTimeout(200);
  const released = await onBoard(page, preview);
  await drag.drop();
  await expect(preview).toHaveCount(0);
  return released;
}

test.describe('Shuffleboard demo', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/interact-demo/shuffleboard');
  });

  test('leaves a dropped puck where it landed', async ({ page }) => {
    const puck = page.locator('tft-puck .puck').first();

    const released = await dropInTargetZone(page, puck, 0.5);

    expectBoxNear(await onBoard(page, puck), released);
  });

  test('returns the pucks to their start on reset', async ({ page }) => {
    const pucks = page.locator('tft-puck .puck');
    await expect(pucks).toHaveCount(6);
    const starts: Box[] = [];
    for (const index of TURN_ORDER) {
      starts[index] = await onBoard(page, pucks.nth(index));
    }

    for (const [turn, index] of TURN_ORDER.entries()) {
      const released = await dropInTargetZone(
        page,
        pucks.nth(index),
        0.2 + turn * 0.12
      );
      expectBoxNear(await onBoard(page, pucks.nth(index)), released);
    }

    await page.getByRole('button', { name: 'RESET BOARD' }).click();

    for (const index of TURN_ORDER) {
      await expect
        .poll(async () => (await onBoard(page, pucks.nth(index))).x)
        .toBeCloseTo(starts[index].x, 0);
      expectBoxNear(await onBoard(page, pucks.nth(index)), starts[index]);
    }
  });
});
