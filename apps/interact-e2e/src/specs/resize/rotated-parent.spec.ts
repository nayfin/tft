import { test, expect, Page } from '@playwright/test';
import {
  Point,
  centerOf,
  getBox,
  offset,
  pointerDrag,
} from '@tft/interact-testing';
import { expectNear, toNumber } from '../../support';

// The box starts 160 x 100 units at 70, 50 in the turned parent
type Edge = 'left' | 'right' | 'top' | 'bottom';

// The direction out of each edge, in degrees clockwise on the unturned box
const OUTWARD: Record<Edge, number> = {
  right: 0,
  bottom: 90,
  left: 180,
  top: 270,
};
const OPPOSITE: Record<Edge, Edge> = {
  left: 'right',
  right: 'left',
  top: 'bottom',
  bottom: 'top',
};
const PULL = 40;

async function handleCenter(page: Page, edge: Edge): Promise<Point> {
  return centerOf(await getBox(page.getByTestId(`handle-${edge}`)));
}

/** Pulls a handle straight out of its edge, which is turned on screen with the parent */
async function pull(page: Page, edge: Edge, rotation: number): Promise<Point> {
  const radians = ((rotation + OUTWARD[edge]) * Math.PI) / 180;
  const from = await handleCenter(page, edge);
  const to = offset(from, PULL * Math.cos(radians), PULL * Math.sin(radians));
  await pointerDrag(page, from, to);
  return to;
}

function expectSamePoint(actual: Point, expected: Point): void {
  expectNear(actual.x, expected.x);
  expectNear(actual.y, expected.y);
}

async function expectReadout(
  page: Page,
  expected: { width: number; height: number; x: number; y: number }
): Promise<void> {
  await expect(page.getByTestId('parent-event')).toHaveText('resizeEnd');
  for (const [name, value] of Object.entries(expected)) {
    const text = await page.getByTestId(`parent-${name}`).textContent();
    expectNear(toNumber(text), value);
  }
}

test.describe('Resize inside a rotated parent', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/interact-demo/features/resize/rotated-parent');
  });

  for (const rotation of [45, 90]) {
    for (const scale of [1, 2]) {
      for (const edge of ['right', 'left', 'bottom', 'top'] as const) {
        test(`at ${rotation} degrees and scale ${scale}, two pulls on the ${edge} handle grow the box by the movement`, async ({
          page,
        }) => {
          await page.getByTestId(`rotation-${rotation}`).click();
          await page.getByTestId(`scale-${scale}`).click();
          const anchor = await handleCenter(page, OPPOSITE[edge]);
          const grown = (pulls: number) => {
            const by = (pulls * PULL) / scale;
            const horizontal = edge === 'left' || edge === 'right';
            return {
              width: 160 + (horizontal ? by : 0),
              height: 100 + (horizontal ? 0 : by),
              x: 70 - (edge === 'left' ? by : 0),
              y: 50 - (edge === 'top' ? by : 0),
            };
          };

          for (const pulls of [1, 2]) {
            const to = await pull(page, edge, rotation);

            await expectReadout(page, grown(pulls));
            expectSamePoint(await handleCenter(page, edge), to);
            expectSamePoint(await handleCenter(page, OPPOSITE[edge]), anchor);
          }
        });
      }
    }
  }
});
