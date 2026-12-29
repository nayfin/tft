import { test, expect, Locator, Page } from '@playwright/test';
import {
  Point,
  centerOf,
  getBox,
  offset,
  startDrag,
} from '@tft/interact-testing';
import { expectNear, toNumber } from '../../support';

// The turned item starts at 40, 40 units in its zone
const MOVE = { x: 60, y: 30 };

function expectSamePoint(actual: Point, expected: Point): void {
  expectNear(actual.x, expected.x);
  expectNear(actual.y, expected.y);
}

async function center(locator: Locator): Promise<Point> {
  return centerOf(await getBox(locator));
}

/**
 * Drags by `MOVE`, checks that the preview's middle moved with the pointer from the source's middle,
 * and drops. Returns the preview's middle just before the drop
 */
async function drag(page: Page, testId: string): Promise<Point> {
  const item = page.getByTestId(testId);
  const from = await center(item);
  const to = offset(from, MOVE.x, MOVE.y);
  const session = await startDrag(page, from);
  await session.moveTo(to);

  // the source is hidden while its preview is dragged
  const preview = await center(item.filter({ visible: true }));
  expectSamePoint(preview, to);
  await session.drop();
  return preview;
}

test.describe('Drag turned elements', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/interact-demo/features/drag/rotated');
  });

  for (const rotation of [0, 45, 90]) {
    for (const scale of [1, 2]) {
      test.describe(`at ${rotation} degrees and scale ${scale}`, () => {
        test.beforeEach(async ({ page }) => {
          await page.getByTestId(`rotation-${rotation}`).click();
          await page.getByTestId(`scale-${scale}`).click();
        });

        test('a turned element lands where its preview was shown, twice without drifting', async ({
          page,
        }) => {
          for (const drags of [1, 2]) {
            const preview = await drag(page, 'turned-item');

            await expect(page.getByTestId('turned-event')).toHaveText(
              'dragEnd'
            );
            expectSamePoint(
              await center(page.getByTestId('turned-item')),
              preview
            );
            for (const axis of ['x', 'y'] as const) {
              const text = await page
                .getByTestId(`turned-${axis}`)
                .textContent();
              expectNear(toNumber(text), 40 + (drags * MOVE[axis]) / scale);
            }
          }
        });

        test('the preview of an element in a turned parent starts on the element', async ({
          page,
        }) => {
          await drag(page, 'child-item');
        });
      });
    }
  }
});
