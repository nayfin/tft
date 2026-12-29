import type { ResizeBox } from '../models';
import {
  Dimensions,
  EdgeSigns,
  constrainSize,
  edgeSigns,
  resizedBox,
  sizeGrowth,
  toBoxAxes,
} from './resize-geometry';

/**
 * Where a point of the box lands on screen, (0, 0) being the unrotated top left corner and
 * (1, 1) the bottom right. Uses polar coordinates so it shares nothing with the implementation.
 */
function screenPoint(box: ResizeBox, u: number, v: number) {
  const offsetX = (u - 0.5) * box.width;
  const offsetY = (v - 0.5) * box.height;
  const radius = Math.hypot(offsetX, offsetY);
  const angle = Math.atan2(offsetY, offsetX) + (box.rotation * Math.PI) / 180;
  return {
    x: box.x + box.width / 2 + radius * Math.cos(angle),
    y: box.y + box.height / 2 + radius * Math.sin(angle),
  };
}

const AREA = { width: 400, height: 300 };
const EPSILON = 1e-6;

const isInArea = ({ x, y }: { x: number; y: number }) =>
  x >= -EPSILON &&
  y >= -EPSILON &&
  x <= AREA.width + EPSILON &&
  y <= AREA.height + EPSILON;

const rectangleInArea = (box: ResizeBox) =>
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ].every(([u, v]) => isInArea(screenPoint(box, u, v)));

const ellipseInArea = (box: ResizeBox) => {
  const radians = (box.rotation * Math.PI) / 180;
  const a = box.width / 2;
  const b = box.height / 2;
  const reachX = Math.hypot(a * Math.cos(radians), b * Math.sin(radians));
  const reachY = Math.hypot(a * Math.sin(radians), b * Math.cos(radians));
  const center = { x: box.x + a, y: box.y + b };
  return (
    isInArea({ x: center.x - reachX, y: center.y - reachY }) &&
    isInArea({ x: center.x + reachX, y: center.y + reachY })
  );
};

const RIGHT: EdgeSigns = { x: 1, y: 0 };
const BOTTOM_RIGHT: EdgeSigns = { x: 1, y: 1 };

const box = (overrides: Partial<ResizeBox> = {}): ResizeBox => ({
  x: 100,
  y: 80,
  width: 120,
  height: 60,
  rotation: 0,
  ...overrides,
});

describe('resize geometry', () => {
  describe('edgeSigns', () => {
    it('gives the direction of the dragged edges', () => {
      expect(edgeSigns({ right: true, bottom: true })).toEqual({ x: 1, y: 1 });
      expect(edgeSigns({ left: true, top: true })).toEqual({ x: -1, y: -1 });
      expect(edgeSigns({ top: true })).toEqual({ x: 0, y: -1 });
    });
  });

  describe('pointer movement', () => {
    it.each([
      { rotation: 0, movement: { x: 20, y: 0 } },
      { rotation: 90, movement: { x: 0, y: 20 } },
      { rotation: 180, movement: { x: -20, y: 0 } },
      { rotation: 45, movement: { x: 14.142136, y: 14.142136 } },
      { rotation: -90, movement: { x: 0, y: -20 } },
      { rotation: 450, movement: { x: 0, y: 20 } },
    ])(
      'widens a box turned $rotation degrees by 20 from its right handle',
      ({ rotation, movement }) => {
        const growth = sizeGrowth(toBoxAxes(movement, rotation), RIGHT);

        expect(growth.width).toBeCloseTo(20, 4);
        expect(growth.height).toBeCloseTo(0);
      }
    );

    it('grows the left and top edges against their axes', () => {
      expect(sizeGrowth({ x: -5, y: -7 }, { x: -1, y: -1 })).toEqual({
        width: 5,
        height: 7,
      });
    });
  });

  describe('resizedBox', () => {
    it('keeps the left edge midpoint of a box turned 90 degrees', () => {
      const start = box({ rotation: 90 });
      const resized = resizedBox(start, { width: 140, height: 60 }, RIGHT);
      const before = screenPoint(start, 0, 0.5);
      const after = screenPoint(resized, 0, 0.5);

      expect(after.x).toBeCloseTo(before.x);
      expect(after.y).toBeCloseTo(before.y);
    });

    it('leaves x and y exactly unchanged when unrotated and dragged right or bottom', () => {
      const start = box({ x: 0.1, y: 0.7, width: 33.3, height: 21.1 });
      const resized = resizedBox(
        start,
        { width: 47.9, height: 90.2 },
        BOTTOM_RIGHT
      );

      expect(resized.x).toBe(0.1);
      expect(resized.y).toBe(0.7);
    });

    const handles: { name: string; signs: EdgeSigns }[] = [
      { name: 'left', signs: { x: -1, y: 0 } },
      { name: 'right', signs: { x: 1, y: 0 } },
      { name: 'top', signs: { x: 0, y: -1 } },
      { name: 'bottom', signs: { x: 0, y: 1 } },
      { name: 'top left', signs: { x: -1, y: -1 } },
      { name: 'top right', signs: { x: 1, y: -1 } },
      { name: 'bottom left', signs: { x: -1, y: 1 } },
      { name: 'bottom right', signs: { x: 1, y: 1 } },
    ];
    const rotations = [0, 30, 45, 90, 137, 180, 270, -60, 400];

    describe.each(handles)('dragging the $name', ({ signs }) => {
      it.each(rotations)(
        'keeps the opposite side in place at %i degrees',
        (rotation) => {
          const start = box({ rotation });
          const size: Dimensions = {
            width: signs.x ? 175 : start.width,
            height: signs.y ? 35 : start.height,
          };
          const resized = resizedBox(start, size, signs);
          // 0 is the left/top side, 1 the right/bottom, 0.5 the middle of an edge
          const u = (1 - signs.x) / 2;
          const v = (1 - signs.y) / 2;
          const before = screenPoint(start, u, v);
          const after = screenPoint(resized, u, v);

          expect(after.x).toBeCloseTo(before.x);
          expect(after.y).toBeCloseTo(before.y);
          expect(resized).toMatchObject({ ...size, rotation });
        }
      );
    });
  });

  describe('constrainSize', () => {
    const constrain = (
      start: ResizeBox,
      target: Dimensions,
      options: Partial<Parameters<typeof constrainSize>[0]> = {}
    ) =>
      constrainSize({
        start,
        last: { width: start.width, height: start.height },
        target,
        signs: BOTTOM_RIGHT,
        ...options,
      });

    it('returns the target when nothing constrains it', () => {
      expect(constrain(box(), { width: 123.4, height: 7 })).toEqual({
        width: 123.4,
        height: 7,
      });
    });

    it('never goes below zero', () => {
      expect(constrain(box(), { width: -40, height: -1 })).toEqual({
        width: 0,
        height: 0,
      });
    });

    it('snaps the size itself to the step', () => {
      expect(constrain(box(), { width: 123, height: 62 }, { step: 5 })).toEqual(
        { width: 125, height: 60 }
      );
    });

    it('snaps only the dragged dimension', () => {
      const start = box({ width: 121, height: 63 });

      expect(
        constrain(start, { width: 133, height: 63 }, { step: 5, signs: RIGHT })
      ).toEqual({ width: 135, height: 63 });
    });

    it('leaves no floating point residue in step multiples', () => {
      expect(
        constrain(box(), { width: 0.31, height: 0.69 }, { step: 0.1 })
      ).toEqual({ width: 0.3, height: 0.7 });
    });

    it.each([
      { shape: 'rectangle', canResizeTo: rectangleInArea },
      { shape: 'ellipse', canResizeTo: ellipseInArea },
    ])('stops a turned $shape at the edge of the area', ({ canResizeTo }) => {
      const start = box({ rotation: 30 });
      const { width, height } = constrain(
        start,
        { width: 1000, height: 60 },
        { signs: RIGHT, canResizeTo }
      );

      expect(height).toBe(60);
      expect(width).toBeGreaterThan(start.width);
      expect(canResizeTo(resizedBox(start, { width, height }, RIGHT))).toBe(
        true
      );
      expect(
        canResizeTo(resizedBox(start, { width: width + 0.02, height }, RIGHT))
      ).toBe(false);
    });

    it('lets a turned ellipse grow further than a rectangle', () => {
      const start = box({ rotation: 30 });
      const widest = (canResizeTo: (box: ResizeBox) => boolean) =>
        constrain(
          start,
          { width: 1000, height: 60 },
          { signs: RIGHT, canResizeTo }
        ).width;

      expect(widest(ellipseInArea)).toBeGreaterThan(widest(rectangleInArea));
    });

    // Unrotated at x 100, the area allows a width of up to 300
    const unrotated = box();

    it('stops at the last step inside a limit that falls between steps', () => {
      expect(
        constrain(
          unrotated,
          { width: 500, height: 60 },
          { step: 40, signs: RIGHT, canResizeTo: rectangleInArea }
        )
      ).toEqual({ width: 280, height: 60 });
    });

    it('keeps the last size when no step fits before the limit', () => {
      expect(
        constrain(
          unrotated,
          { width: 500, height: 60 },
          {
            step: 40,
            signs: RIGHT,
            last: { width: 290, height: 60 },
            canResizeTo: rectangleInArea,
          }
        )
      ).toEqual({ width: 290, height: 60 });
    });

    it('lets a corner slide along a wall', () => {
      const { width, height } = constrain(
        unrotated,
        { width: 500, height: 150 },
        { canResizeTo: rectangleInArea }
      );

      expect(width).toBeCloseTo(300, 1);
      expect(width).toBeLessThanOrEqual(300 + EPSILON);
      expect(height).toBe(150);
    });

    it('follows the target back after hitting a limit', () => {
      const last = constrain(
        unrotated,
        { width: 500, height: 60 },
        { signs: RIGHT, canResizeTo: rectangleInArea }
      );

      expect(
        constrain(
          unrotated,
          { width: 200, height: 60 },
          { signs: RIGHT, last, canResizeTo: rectangleInArea }
        )
      ).toEqual({ width: 200, height: 60 });
    });

    describe('linked dimensions', () => {
      const circle = box({ width: 60, height: 60 });
      const options = { linked: 'height' as const };

      it('returns the target when nothing constrains it', () => {
        const target = { width: 70.1, height: 70.1 };

        expect(constrain(circle, target, options)).toBe(target);
      });

      it('stays in ratio at a limit', () => {
        const { width, height } = constrain(
          circle,
          { width: 500, height: 500 },
          { ...options, canResizeTo: rectangleInArea }
        );

        // the area's height stops it first, at 300 - 80
        expect(width).toBeCloseTo(220, 1);
        expect(height).toBe(width);
      });

      it('applies the step to the dragged dimension only', () => {
        expect(
          constrain(
            box({ width: 60, height: 30 }),
            { width: 72, height: 36 },
            { ...options, step: 5 }
          )
        ).toEqual({ width: 70, height: 35 });
      });

      it('keeps the last size when nothing further passes', () => {
        const last = { width: 60, height: 60 };

        expect(
          constrain(
            circle,
            { width: 70, height: 70 },
            { ...options, last, canResizeTo: () => false }
          )
        ).toBe(last);
      });
    });

    it('uses the width that a shrinking height makes room for', () => {
      expect(
        constrain(
          box({ width: 200, height: 100 }),
          { width: 250, height: 40 },
          {
            signs: { x: 1, y: 1 },
            canResizeTo: ({ width, height }) => width + height <= 280,
          }
        ).width
      ).toBeCloseTo(240, 1);
    });

    describe('when the start box already fails the check', () => {
      const outside = box({ width: 350 });
      const options = { signs: RIGHT, canResizeTo: rectangleInArea };

      it('keeps its size while the target fails too', () => {
        expect(constrain(outside, { width: 500, height: 60 }, options)).toEqual(
          { width: 350, height: 60 }
        );
        expect(constrain(outside, { width: 320, height: 60 }, options)).toEqual(
          { width: 350, height: 60 }
        );
      });

      it('accepts a target that passes', () => {
        expect(constrain(outside, { width: 250, height: 60 }, options)).toEqual(
          { width: 250, height: 60 }
        );
      });
    });
  });
});
