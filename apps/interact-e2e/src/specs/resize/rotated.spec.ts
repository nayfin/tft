import { test, expect, Page } from '@playwright/test';
import {
  Point,
  centerOf,
  getBox,
  offset,
  pointerDrag,
  startDrag,
} from '@tft/interact-testing';
import { expectNear, toNumber } from '../../support';

// The box starts 160 x 100 units, with its top left at 120, 110 in a 400 x 320 stage
type Handle = 'left' | 'right' | 'top' | 'bottom' | 'bottom-right';

async function handleCenter(page: Page, handle: Handle): Promise<Point> {
  return centerOf(await getBox(page.getByTestId(`handle-${handle}`)));
}

/** Drags a handle by a movement on screen */
async function dragHandle(
  page: Page,
  handle: Handle,
  dx: number,
  dy: number
): Promise<void> {
  const from = await handleCenter(page, handle);
  await pointerDrag(page, from, offset(from, dx, dy));
}

/** Where the four edge handles are drawn, relative to the stage */
async function drawn(page: Page) {
  const stage = await getBox(page.getByTestId('rotated-stage'));
  const at = async (handle: Handle) => {
    const { x, y } = await handleCenter(page, handle);
    return { x: x - stage.x, y: y - stage.y };
  };
  return {
    left: await at('left'),
    right: await at('right'),
    top: await at('top'),
    bottom: await at('bottom'),
  };
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function expectSamePoint(actual: Point, expected: Point): void {
  expectNear(actual.x, expected.x);
  expectNear(actual.y, expected.y);
}

async function readout(page: Page) {
  const read = async (name: string) =>
    toNumber(await page.getByTestId(`rotated-${name}`).textContent());
  return {
    width: await read('width'),
    height: await read('height'),
    x: await read('x'),
    y: await read('y'),
  };
}

async function expectReadout(
  page: Page,
  expected: Awaited<ReturnType<typeof readout>>
): Promise<void> {
  await expect(page.getByTestId('rotated-event')).toHaveText('resizeEnd');
  const actual = await readout(page);
  expectNear(actual.width, expected.width);
  expectNear(actual.height, expected.height);
  expectNear(actual.x, expected.x);
  expectNear(actual.y, expected.y);
}

async function rotate(page: Page, degrees: 0 | 45 | 90 | 180): Promise<void> {
  await page.getByTestId(`rotation-${degrees}`).click();
  await expect(page.getByTestId('rotation-value')).toHaveText(`${degrees}`);
}

test.describe('Resize a rotated box', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/interact-demo/features/resize/rotated');
  });

  test('at 90 degrees, pulling the right handle down makes the box wider and keeps the opposite edge', async ({
    page,
  }) => {
    await rotate(page, 90);
    const before = await drawn(page);

    await dragHandle(page, 'right', 0, 40);

    const after = await drawn(page);
    expectSamePoint(after.left, before.left);
    expectSamePoint(after.right, offset(before.right, 0, 40));
    expectNear(distance(after.top, after.bottom), 100);
    await expectReadout(page, { width: 200, height: 100, x: 100, y: 130 });
  });

  test('at 180 degrees, pulling the right handle left makes the box wider', async ({
    page,
  }) => {
    await rotate(page, 180);
    const before = await drawn(page);

    await dragHandle(page, 'right', -40, 0);

    const after = await drawn(page);
    expectSamePoint(after.left, before.left);
    expectSamePoint(after.right, offset(before.right, -40, 0));
    expectNear(distance(after.top, after.bottom), 100);
    await expectReadout(page, { width: 200, height: 100, x: 80, y: 110 });
  });

  test('at 45 degrees, a diagonal movement on the right handle changes only the width', async ({
    page,
  }) => {
    await rotate(page, 45);
    const before = await drawn(page);
    const along = 40 * Math.SQRT1_2;

    await dragHandle(page, 'right', along, along);

    const after = await drawn(page);
    expectSamePoint(after.left, before.left);
    expectSamePoint(after.right, offset(before.right, along, along));
    expectNear(distance(after.top, after.bottom), 100);
    await expectReadout(page, {
      width: 200,
      height: 100,
      x: 100 + along / 2,
      y: 110 + along / 2,
    });
  });

  test('at 90 degrees, the left handle changes the width from the other side', async ({
    page,
  }) => {
    await rotate(page, 90);
    const before = await drawn(page);

    // The left edge is at the top of the screen
    await dragHandle(page, 'left', 0, -40);

    const after = await drawn(page);
    expectSamePoint(after.right, before.right);
    expectSamePoint(after.left, offset(before.left, 0, -40));
    await expectReadout(page, { width: 200, height: 100, x: 100, y: 90 });
  });

  test('at 90 degrees, the top handle changes the height', async ({ page }) => {
    await rotate(page, 90);
    const before = await drawn(page);

    // The top edge is on the right of the screen
    await dragHandle(page, 'top', 30, 0);

    const after = await drawn(page);
    expectSamePoint(after.bottom, before.bottom);
    expectSamePoint(after.top, offset(before.top, 30, 0));
    expectNear(distance(after.left, after.right), 160);
    await expectReadout(page, { width: 160, height: 130, x: 135, y: 95 });
  });

  test('the corner handle changes width and height and keeps the opposite corner', async ({
    page,
  }) => {
    await rotate(page, 90);
    // The corner between the left and the top edge: both midpoints minus the center
    const topLeft = ({ left, right, top }: Awaited<ReturnType<typeof drawn>>) =>
      offset(
        left,
        top.x - (left.x + right.x) / 2,
        top.y - (left.y + right.y) / 2
      );
    const before = await drawn(page);

    // At 90 degrees the box's x axis points down the screen and its y axis left
    await dragHandle(page, 'bottom-right', -30, 40);

    const after = await drawn(page);
    expectSamePoint(topLeft(after), topLeft(before));
    await expectReadout(page, { width: 200, height: 130, x: 85, y: 115 });
  });

  test('at scale 2, a 40px movement is 20 units', async ({ page }) => {
    await page.getByTestId('scale-2').click();
    await rotate(page, 90);
    const before = await drawn(page);

    await dragHandle(page, 'right', 0, 40);

    const after = await drawn(page);
    expectSamePoint(after.left, before.left);
    expectSamePoint(after.right, offset(before.right, 0, 40));
    expectNear(distance(after.top, after.bottom), 200);
    await expectReadout(page, { width: 180, height: 100, x: 110, y: 120 });
  });

  test('moving an edge back and forth does not change the size or position', async ({
    page,
  }) => {
    await rotate(page, 45);
    const from = await handleCenter(page, 'right');

    const drag = await startDrag(page, from);
    for (let i = 0; i < 5; i++) {
      await drag.moveTo(offset(from, 60.5, 80.5), 30);
      await drag.moveTo(from, 30);
    }
    await drag.drop();

    await expect(page.getByTestId('rotated-event')).toHaveText('resizeEnd');
    const after = await readout(page);
    // Tighter than expectNear: drift is a fraction of a pixel per move
    expect(Math.abs(after.width - 160)).toBeLessThan(0.1);
    expect(Math.abs(after.height - 100)).toBeLessThan(0.1);
    expect(Math.abs(after.x - 120)).toBeLessThan(0.1);
    expect(Math.abs(after.y - 110)).toBeLessThan(0.1);
  });

  test('the size snaps to the step, and the opposite edge stays', async ({
    page,
  }) => {
    await page.getByTestId('toggle-step').click();
    await rotate(page, 90);
    const before = await drawn(page);

    // 160 + 33 = 193, and the nearest multiple of 25 is 200
    await dragHandle(page, 'right', 0, 33);

    const after = await drawn(page);
    expectSamePoint(after.left, before.left);
    expectSamePoint(after.right, offset(before.right, 0, 40));
    await expect(page.getByTestId('rotated-width')).toHaveText('200');
    await expect(page.getByTestId('rotated-height')).toHaveText('100');
  });

  test('canResizeTo stops the corners of a turned rectangle at the stage', async ({
    page,
  }) => {
    await page.getByTestId('toggle-inside').click();
    await rotate(page, 45);
    const stage = await getBox(page.getByTestId('rotated-stage'));
    const before = await drawn(page);

    await dragHandle(page, 'right', 200, 200);

    // The box around a turned rectangle reaches exactly as far as its corners
    const shape = await getBox(page.getByTestId('rotated-shape'));
    expectNear(shape.y + shape.height, stage.y + stage.height);
    expect(shape.x).toBeGreaterThanOrEqual(stage.x - 1);
    expect(shape.y).toBeGreaterThanOrEqual(stage.y - 1);
    expect(shape.x + shape.width).toBeLessThanOrEqual(
      stage.x + stage.width + 1
    );
    expectSamePoint((await drawn(page)).left, before.left);
    expect((await readout(page)).width).toBeGreaterThan(200);
  });

  test('canResizeTo stops the outline of a turned ellipse at the stage', async ({
    page,
  }) => {
    await page.getByTestId('toggle-inside').click();
    await page.getByTestId('toggle-ellipse').click();
    await rotate(page, 45);
    const stage = await getBox(page.getByTestId('rotated-stage'));
    const before = await drawn(page);

    await dragHandle(page, 'right', 200, 200);

    const after = await drawn(page);
    expectSamePoint(after.left, before.left);
    // The edge handles are the ends of the ellipse's axes, which give its extent
    const center = {
      x: (after.left.x + after.right.x) / 2,
      y: (after.left.y + after.right.y) / 2,
    };
    const reachY = Math.hypot(
      after.right.y - center.y,
      after.bottom.y - center.y
    );
    expectNear(center.y + reachY, stage.height);
    // Its outline stops at the stage, while the corners of its rectangle go past
    const shape = await getBox(page.getByTestId('rotated-shape'));
    expect(shape.y + shape.height).toBeGreaterThan(stage.y + stage.height + 5);
  });

  test('at 0 degrees the right handle resizes along the screen', async ({
    page,
  }) => {
    await rotate(page, 0);
    const before = await drawn(page);

    await dragHandle(page, 'right', 40, 30);

    const after = await drawn(page);
    expectSamePoint(after.left, before.left);
    expectSamePoint(after.right, offset(before.right, 40, 0));
    await expectReadout(page, { width: 200, height: 100, x: 120, y: 110 });
  });

  test('resizes by the pointer movement in a scrolled page', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 450 });
    await rotate(page, 90);
    const stage = page.getByTestId('rotated-stage');
    const unscrolled = await stage.boundingBox();
    await stage.evaluate((el) => el.scrollIntoView({ block: 'start' }));
    // Fails if the page did not scroll, which would leave nothing to test
    expect((await getBox(stage)).y).toBeLessThan(unscrolled.y - 50);
    const before = await drawn(page);

    await dragHandle(page, 'right', 0, 40);

    const after = await drawn(page);
    expectSamePoint(after.left, before.left);
    expectSamePoint(after.right, offset(before.right, 0, 40));
    await expectReadout(page, { width: 200, height: 100, x: 100, y: 130 });
  });
});
