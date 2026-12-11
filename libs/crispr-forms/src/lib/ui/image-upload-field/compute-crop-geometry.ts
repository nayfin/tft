import {
  FitGeometry,
  FitLimits,
  limitGeometry,
  pixels,
} from './compute-fit-geometry';

/**
 * A crop of an image, in terms of the source so that it does not depend on how big the image is drawn.
 * - `centerX` and `centerY`: the center of the cropped part, as a fraction (0 to 1) of the source's width and height.
 * - `zoom`: 1 is the cover rectangle (the largest rectangle of the ratio inside the source), 2 is half as wide and as
 *   high. The most it can be is given by `maxCropZoom`.
 */
export interface ImageCrop {
  centerX: number;
  centerY: number;
  zoom: number;
}

/** A rectangle of the source, in its own pixels (not rounded) */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The crop that shows the cover rectangle: no zoom, centered */
export const COVER_CROP: ImageCrop = { centerX: 0.5, centerY: 0.5, zoom: 1 };

/** The shorter side of the cropped part of the source is never below this many pixels */
export const MIN_CROP_SIDE = 64;

/** The zoom is never above this */
export const MAX_CROP_ZOOM = 8;

/** The largest `ratio` rectangle inside the source, not rounded */
function coverSize(
  sourceWidth: number,
  sourceHeight: number,
  ratio: number
): { width: number; height: number } {
  return sourceWidth / sourceHeight > ratio
    ? { width: sourceHeight * ratio, height: sourceHeight }
    : { width: sourceWidth, height: sourceWidth / ratio };
}

/**
 * The most a crop can zoom: where the shorter side of the cropped part would drop below `MIN_CROP_SIDE` pixels, or
 * `MAX_CROP_ZOOM`, whichever comes first. An image too small to zoom has a maximum of 1.
 */
export function maxCropZoom(
  sourceWidth: number,
  sourceHeight: number,
  ratio: number
): number {
  const cover = coverSize(sourceWidth, sourceHeight, ratio);
  return Math.max(
    1,
    Math.min(MAX_CROP_ZOOM, Math.min(cover.width, cover.height) / MIN_CROP_SIDE)
  );
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

/** `value` within `min` and `max` (`min` when the range is empty) */
function between(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * `crop` made valid for the image: the zoom between 1 and `maxCropZoom`, and the center where the cropped part stays
 * inside the source. A number that is not finite is replaced by the cover crop's.
 */
export function clampCrop(
  sourceWidth: number,
  sourceHeight: number,
  ratio: number,
  crop: ImageCrop
): ImageCrop {
  const zoom = between(
    finiteOr(crop.zoom, 1),
    1,
    maxCropZoom(sourceWidth, sourceHeight, ratio)
  );
  const cover = coverSize(sourceWidth, sourceHeight, ratio);
  // half of the cropped part as a fraction of the source: the center can not come closer to an edge than that
  const halfWidth = cover.width / zoom / 2 / sourceWidth;
  const halfHeight = cover.height / zoom / 2 / sourceHeight;
  return {
    centerX: between(finiteOr(crop.centerX, 0.5), halfWidth, 1 - halfWidth),
    centerY: between(finiteOr(crop.centerY, 0.5), halfHeight, 1 - halfHeight),
    zoom,
  };
}

/**
 * The part of the source `crop` shows, in the source's pixels and not rounded: the cover rectangle divided by the
 * zoom, around the center, inside the source (see `clampCrop`).
 */
export function cropRect(
  sourceWidth: number,
  sourceHeight: number,
  ratio: number,
  crop: ImageCrop
): CropRect {
  const { centerX, centerY, zoom } = clampCrop(
    sourceWidth,
    sourceHeight,
    ratio,
    crop
  );
  const cover = coverSize(sourceWidth, sourceHeight, ratio);
  const width = cover.width / zoom;
  const height = cover.height / zoom;
  return {
    x: centerX * sourceWidth - width / 2,
    y: centerY * sourceHeight - height / 2,
    width,
    height,
  };
}

/**
 * Works out how to render the part of an image of `sourceWidth` x `sourceHeight` that `crop` shows into `ratio` (width
 * / height), the way `computeFitGeometry` does for a fit. It is a cover render: the source rectangle is the cover
 * rectangle divided by the zoom, centered at the crop's center and kept inside the source, in whole pixels; the canvas is
 * that rectangle's size (so the image is never upscaled, whatever the zoom) and the rectangle is drawn all over it. A
 * crop beyond what is valid is clamped (see `clampCrop`). A canvas bigger than `limits` allows is scaled down as a whole,
 * by one factor.
 */
export function computeCropGeometry(
  sourceWidth: number,
  sourceHeight: number,
  ratio: number,
  crop: ImageCrop,
  limits: FitLimits = {}
): FitGeometry {
  const rect = cropRect(sourceWidth, sourceHeight, ratio, crop);
  const canvasWidth = pixels(rect.width, sourceWidth);
  const canvasHeight = pixels(rect.height, sourceHeight);
  // the center is where the rounded rectangle's center is, so that zoom 1 is exactly the cover fit
  const centerX = rect.x + rect.width / 2;
  const centerY = rect.y + rect.height / 2;
  return limitGeometry(
    {
      canvasWidth,
      canvasHeight,
      sourceX: between(
        Math.round(centerX - canvasWidth / 2),
        0,
        sourceWidth - canvasWidth
      ),
      sourceY: between(
        Math.round(centerY - canvasHeight / 2),
        0,
        sourceHeight - canvasHeight
      ),
      sourceWidth: canvasWidth,
      sourceHeight: canvasHeight,
      drawX: 0,
      drawY: 0,
      drawWidth: canvasWidth,
      drawHeight: canvasHeight,
    },
    limits
  );
}
