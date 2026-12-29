import type { Point } from '@interactjs/types';
import { toBoxAxes } from './resize-geometry';

/**
 * Each dropzone element's angle on screen, read live. Drag and resize events know only the zone
 * element, not its directive
 */
export const zoneRotations = new WeakMap<Element, () => number>();

/** Degrees from 0 up to a full turn either way; 0 for an element that is not a turned dropzone */
export function rotationOfZone(element: Element): number {
  return (zoneRotations.get(element)?.() ?? 0) % 360 || 0;
}

/** Turning about the centre leaves the middle of an element's bounds where it was */
export function middleOf({ left, top, width, height }: DOMRect): Point {
  return { x: left + width / 2, y: top + height / 2 };
}

/** A viewport point as measured from a turned zone's middle, along the zone's own axes */
export function fromZoneMiddle(
  point: Point,
  zoneBounds: DOMRect,
  rotation: number
): Point {
  const middle = middleOf(zoneBounds);
  return toBoxAxes({ x: point.x - middle.x, y: point.y - middle.y }, rotation);
}
