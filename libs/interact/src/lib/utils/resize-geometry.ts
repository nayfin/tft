/**
 * Geometry for resizing a box that is rotated about its center.
 * Screen coordinates: y points down and positive rotation (degrees) is clockwise.
 */
import type { Point } from '@interactjs/types';
import type { ResizeBox } from '../models';

export interface Dimensions {
  width: number;
  height: number;
}

/** Which edge is dragged per axis: 1 right/bottom, -1 left/top, 0 neither */
export interface EdgeSigns {
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

export interface SizeConstraint {
  /** The box as it was when the resize started */
  start: ResizeBox;
  /** The last size that was applied */
  last: Dimensions;
  /** The size the pointer is asking for */
  target: Dimensions;
  signs: EdgeSigns;
  /**
   * The dimension that follows the other, dragged one in the target's ratio. Its sign says which
   * side it grows from
   */
  linked?: keyof Dimensions;
  step?: number;
  canResizeTo?: (box: ResizeBox) => boolean;
}

// How close to a limit bisection gets when there is no step
const SEARCH_PRECISION = 0.01;
// Absorbs floating point error when dividing a size by the step
const STEP_TOLERANCE = 1e-9;

function rotate({ x, y }: Point, degrees: number): Point {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

export function edgeSigns(edges: {
  left?: boolean;
  right?: boolean;
  top?: boolean;
  bottom?: boolean;
}): EdgeSigns {
  return {
    x: edges.right ? 1 : edges.left ? -1 : 0,
    y: edges.bottom ? 1 : edges.top ? -1 : 0,
  };
}

/** Turns a pointer movement on the screen's axes into the box's axes */
export function toBoxAxes(movement: Point, rotation: number): Point {
  return rotate(movement, -rotation);
}

/** How much a movement along the box's axes grows the box */
export function sizeGrowth(movement: Point, signs: EdgeSigns): Dimensions {
  return { width: signs.x * movement.x, height: signs.y * movement.y };
}

/** The start box at a new size, with the edge opposite the dragged one unmoved on screen */
export function resizedBox(
  start: ResizeBox,
  { width, height }: Dimensions,
  signs: EdgeSigns
): ResizeBox {
  const dw = width - start.width;
  const dh = height - start.height;
  const centerShift = rotate(
    { x: (signs.x * dw) / 2, y: (signs.y * dh) / 2 },
    start.rotation
  );
  return {
    // Parenthesized so that x and y stay exactly unchanged when the two terms cancel
    x: start.x + (centerShift.x - dw / 2),
    y: start.y + (centerShift.y - dh / 2),
    width,
    height,
    rotation: start.rotation,
  };
}

/** The largest size toward the target that satisfies the step and canResizeTo */
export function constrainSize({
  start,
  last,
  target,
  signs,
  linked,
  step,
  canResizeTo,
}: SizeConstraint): Dimensions {
  const passes = (size: Dimensions) =>
    !canResizeTo || canResizeTo(resizedBox(start, size, signs));

  // Constrained apart, linked dimensions would lose their ratio: a circle would flatten on a wall
  if (linked) {
    const dragged = linked === 'width' ? 'height' : 'width';
    const ratio = target[dragged] ? target[linked] / target[dragged] : 0;
    const sizeAt = (value: number): Dimensions =>
      value === target[dragged]
        ? target
        : { ...target, [dragged]: value, [linked]: value * ratio };
    const wanted = snap(target[dragged], step);
    // Also when the dragged value is the last one: the other may not be in ratio with it yet
    if (passes(sizeAt(wanted))) return sizeAt(wanted);
    const reached = furthestPassing(last[dragged], wanted, step, (value) =>
      passes(sizeAt(value))
    );
    return reached === last[dragged] ? last : sizeAt(reached);
  }

  const wanted = {
    width: signs.x ? snap(target.width, step) : last.width,
    height: signs.y ? snap(target.height, step) : last.height,
  };

  if (passes(wanted)) return wanted;

  // One dimension at a time, so that a corner slides along a boundary instead of sticking to it
  const width = furthestPassing(last.width, wanted.width, step, (w) =>
    passes({ width: w, height: last.height })
  );
  const height = furthestPassing(last.height, wanted.height, step, (h) =>
    passes({ width, height: h })
  );
  // A smaller height can make room for more width
  return {
    width: furthestPassing(width, wanted.width, step, (w) =>
      passes({ width: w, height })
    ),
    height,
  };
}

function snap(size: number, step?: number): number {
  return Math.max(0, step ? multiple(Math.round(size / step), step) : size);
}

// Drops residue such as 3 * 0.1 = 0.30000000000000004
function multiple(count: number, step: number): number {
  return Number((count * step).toFixed(10));
}

/**
 * Searches from the last applied value toward the target. A convex box in a convex area
 * passes over one unbroken range of sizes, which is what justifies a binary search.
 * Returns `from` when nothing further passes.
 */
function furthestPassing(
  from: number,
  to: number,
  step: number | undefined,
  passes: (value: number) => boolean
): number {
  if (from === to) return from;
  if (passes(to)) return to;

  if (!step) {
    let good = from;
    let bad = to;
    while (Math.abs(bad - good) > SEARCH_PRECISION) {
      const middle = (good + bad) / 2;
      if (passes(middle)) good = middle;
      else bad = middle;
    }
    return good;
  }

  // Binary search over the multiples of the step strictly between from and to
  const direction = Math.sign(to - from);
  const fromCount = (direction * from) / step;
  const toCount = (direction * to) / step;
  let low = Math.floor(fromCount + STEP_TOLERANCE) + 1;
  let high = Math.ceil(toCount - STEP_TOLERANCE) - 1;
  let best = from;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    const value = multiple(direction * middle, step);
    if (passes(value)) {
      best = value;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return best;
}
