import type { ImageUploadFieldConfig } from '../../utils/models/image-upload-field.config';

/** How an image is rendered into an aspect ratio, see `ImageUploadFieldConfig.fit` */
export type ImageFit = NonNullable<ImageUploadFieldConfig['fit']>;

/**
 * The most pixels a canvas is rendered with. Browsers cap the area of a canvas, and fail by encoding nothing or a
 * blank image; Safari on iOS has the lowest cap, 16777216 (4096 x 4096), the others are higher.
 */
export const MAX_CANVAS_PIXELS = 16777216;

/** Limits on the size of the canvas; a canvas over one is scaled down, keeping its ratio */
export interface FitLimits {
  /** The most pixels (width x height) the canvas has */
  maxPixels?: number;
  /** The most the longer side of the canvas is */
  maxSide?: number;
}

/**
 * Where the source image goes on the canvas, in whole pixels. `drawImage(image, sourceX, sourceY, sourceWidth,
 * sourceHeight, drawX, drawY, drawWidth, drawHeight)` on a `canvasWidth` x `canvasHeight` canvas does it.
 * The image is never upscaled. Its pixels are drawn 1:1 (the source and draw sizes are equal), unless the canvas
 * had to be scaled down to the `FitLimits`: then the draw size is the source size scaled by the same factor as the
 * canvas, and `drawImage` does the scaling.
 */
export interface FitGeometry {
  canvasWidth: number;
  canvasHeight: number;
  sourceX: number;
  sourceY: number;
  sourceWidth: number;
  sourceHeight: number;
  drawX: number;
  drawY: number;
  drawWidth: number;
  drawHeight: number;
}

/** A whole number of pixels, at least 1 and at most `max` */
export function pixels(value: number, max = Infinity): number {
  return Math.min(max, Math.max(1, Math.round(value)));
}

/** A limit that is a positive number, else it is no limit */
function limit(value: number | undefined): number {
  return value !== undefined && Number.isFinite(value) && value > 0
    ? value
    : Infinity;
}

/**
 * Works out how to render an image of `sourceWidth` x `sourceHeight` into `ratio` (width / height). It never upscales.
 * - `cover`: the canvas is the largest `ratio` rectangle inside the source, and the source is cropped to it, centered.
 * - `contain`: the canvas is the smallest `ratio` rectangle that contains the source, which is centered in it, and
 *   the rest of the canvas is padding.
 * A canvas bigger than `limits` allows is scaled down as a whole, by one factor, so what is drawn on it stays where it
 * is relative to the canvas.
 */
export function computeFitGeometry(
  sourceWidth: number,
  sourceHeight: number,
  ratio: number,
  fit: ImageFit,
  limits: FitLimits = {}
): FitGeometry {
  return limitGeometry(
    unlimitedGeometry(sourceWidth, sourceHeight, ratio, fit),
    limits
  );
}

/**
 * `geometry` with its canvas scaled down, as a whole and by one factor, to what `limits` allows. A canvas within the
 * limits is returned as it is.
 */
export function limitGeometry(
  geometry: FitGeometry,
  limits: FitLimits = {}
): FitGeometry {
  const factor = Math.min(
    1,
    limit(limits.maxSide) /
      Math.max(geometry.canvasWidth, geometry.canvasHeight),
    Math.sqrt(
      limit(limits.maxPixels) / (geometry.canvasWidth * geometry.canvasHeight)
    )
  );
  return factor < 1 ? scaleCanvas(geometry, factor) : geometry;
}

function unlimitedGeometry(
  sourceWidth: number,
  sourceHeight: number,
  ratio: number,
  fit: ImageFit
): FitGeometry {
  const sourceIsWider = sourceWidth / sourceHeight > ratio;

  if (fit === 'cover') {
    // the side that is too long is cut down to the ratio, the other keeps its full length
    const canvasWidth = sourceIsWider
      ? pixels(sourceHeight * ratio, sourceWidth)
      : sourceWidth;
    const canvasHeight = sourceIsWider
      ? sourceHeight
      : pixels(sourceWidth / ratio, sourceHeight);
    return {
      canvasWidth,
      canvasHeight,
      sourceX: Math.round((sourceWidth - canvasWidth) / 2),
      sourceY: Math.round((sourceHeight - canvasHeight) / 2),
      sourceWidth: canvasWidth,
      sourceHeight: canvasHeight,
      drawX: 0,
      drawY: 0,
      drawWidth: canvasWidth,
      drawHeight: canvasHeight,
    };
  }

  // the side that is too short is padded up to the ratio, the other keeps its full length
  const canvasWidth = sourceIsWider
    ? sourceWidth
    : pixels(sourceHeight * ratio);
  const canvasHeight = sourceIsWider
    ? pixels(sourceWidth / ratio)
    : sourceHeight;
  return {
    canvasWidth,
    canvasHeight,
    sourceX: 0,
    sourceY: 0,
    sourceWidth,
    sourceHeight,
    drawX: Math.round((canvasWidth - sourceWidth) / 2),
    drawY: Math.round((canvasHeight - sourceHeight) / 2),
    drawWidth: sourceWidth,
    drawHeight: sourceHeight,
  };
}

/**
 * The canvas and the draw rectangle scaled by `factor` (below 1). The canvas is rounded down, so that no limit is
 * crossed by rounding, and the draw rectangle by the factors the canvas really got. The source rectangle is in the
 * source's own pixels and does not change.
 */
function scaleCanvas(geometry: FitGeometry, factor: number): FitGeometry {
  const canvasWidth = Math.max(1, Math.floor(geometry.canvasWidth * factor));
  const canvasHeight = Math.max(1, Math.floor(geometry.canvasHeight * factor));
  const drawWidth = pixels(
    (geometry.drawWidth * canvasWidth) / geometry.canvasWidth,
    canvasWidth
  );
  const drawHeight = pixels(
    (geometry.drawHeight * canvasHeight) / geometry.canvasHeight,
    canvasHeight
  );
  return {
    ...geometry,
    canvasWidth,
    canvasHeight,
    drawWidth,
    drawHeight,
    drawX: Math.round((canvasWidth - drawWidth) / 2),
    drawY: Math.round((canvasHeight - drawHeight) / 2),
  };
}
