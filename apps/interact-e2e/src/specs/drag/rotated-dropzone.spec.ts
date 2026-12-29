import { test, expect, Page } from '@playwright/test';
import {
  Point,
  centerOf,
  getBox,
  offset,
  startDrag,
} from '@tft/interact-testing';
import { expectNear, toNumber } from '../../support';

// In units: the turned zone is 200 x 100 and the item 60 x 40
const ZONE = { width: 200, height: 100 };
const ITEM = { width: 60, height: 40 };
// how far inside or outside an edge the pointer is put
const MARGIN = 6;

/** The screen point at `local`, measured from the zone's middle along its own turned axes */
async function inZone(
  page: Page,
  rotation: number,
  scale: number,
  local: Point
): Promise<Point> {
  const middle = centerOf(await getBox(page.getByTestId('rz-zone')));
  const radians = (rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return offset(
    middle,
    (local.x * cos - local.y * sin) * scale,
    (local.x * sin + local.y * cos) * scale
  );
}

async function grabItem(page: Page) {
  return startDrag(
    page,
    centerOf(
      await getBox(page.getByTestId('rz-item').filter({ visible: true }))
    )
  );
}

/** Drops the item with its middle at `local`, and checks that it lands where its preview was */
async function dropAt(
  page: Page,
  rotation: number,
  scale: number,
  local: Point
): Promise<void> {
  const to = await inZone(page, rotation, scale, local);
  const session = await grabItem(page);
  await session.moveTo(to);
  // the source is hidden while its preview is dragged
  const item = page.getByTestId('rz-item').filter({ visible: true });
  const preview = centerOf(await getBox(item));
  await session.drop();

  await expect(page.getByTestId('rz-item-zone')).toHaveText('turned');
  const landed = centerOf(await getBox(item));
  expectNear(landed.x, preview.x);
  expectNear(landed.y, preview.y);
  const expected = {
    x: local.x + (ZONE.width - ITEM.width) / 2,
    y: local.y + (ZONE.height - ITEM.height) / 2,
  };
  for (const axis of ['x', 'y'] as const) {
    const text = await page.getByTestId(`rz-drop-${axis}`).textContent();
    expectNear(toNumber(text), expected[axis]);
  }
}

test.describe('Rotated dropzones', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/interact-demo/features/drag/rotated-dropzone');
  });

  for (const rotation of [0, 45, 90]) {
    for (const scale of [1, 2]) {
      test.describe(`at ${rotation} degrees and scale ${scale}`, () => {
        test.beforeEach(async ({ page }) => {
          await page.getByTestId(`rotation-${rotation}`).click();
          await page.getByTestId(`scale-${scale}`).click();
        });

        test('the zone is entered and left at its turned edge', async ({
          page,
        }) => {
          const events = page.getByTestId('rz-events');
          // across a long edge
          const outside = { x: 0, y: ZONE.height / 2 + MARGIN };
          const inside = { x: 0, y: ZONE.height / 2 - MARGIN };
          const start = centerOf(await getBox(page.getByTestId('rz-item')));
          const session = await startDrag(page, start);
          const from = await inZone(page, rotation, scale, outside);

          // down first: a straight line to the edge could cross the zone
          await session.moveTo({ x: start.x, y: from.y });
          await session.moveTo(from);
          await expect(events).toHaveText('none');
          await session.moveTo(await inZone(page, rotation, scale, inside));
          await expect(events).toHaveText('dragEnter');
          await session.moveTo(await inZone(page, rotation, scale, outside));
          await expect(events).toHaveText('dragEnter dragLeave');
          await session.drop();

          await expect(events).toHaveText('dragEnter dragLeave');
          await expect(page.getByTestId('rz-item-zone')).toHaveText('tray');
        });

        test('the item lands where its preview was shown, twice without drifting', async ({
          page,
        }) => {
          await dropAt(page, rotation, scale, { x: 30, y: 10 });
          await dropAt(page, rotation, scale, { x: -30, y: -10 });
        });
      });
    }
  }

  // the upright box around a zone turned a quarter turn has no empty corners
  for (const scale of [1, 2]) {
    test(`an empty corner of the upright box refuses the drop at 45 degrees and scale ${scale}`, async ({
      page,
    }) => {
      await page.getByTestId('rotation-45').click();
      await page.getByTestId(`scale-${scale}`).click();
      const box = await getBox(page.getByTestId('rz-zone'));
      const session = await grabItem(page);

      await session.moveTo({ x: box.x + 4, y: box.y + box.height - 4 });
      await session.drop();

      await expect(page.getByTestId('rz-events')).toHaveText('none');
      await expect(page.getByTestId('rz-item-zone')).toHaveText('tray');
    });
  }
});
