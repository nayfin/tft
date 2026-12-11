import {
  clampCrop,
  computeCropGeometry,
  cropRect,
  ImageCrop,
  maxCropZoom,
} from './compute-crop-geometry';
import { computeFitGeometry, MAX_CANVAS_PIXELS } from './compute-fit-geometry';

const crop = (centerX: number, centerY: number, zoom: number): ImageCrop => ({
  centerX,
  centerY,
  zoom,
});

describe('maxCropZoom', () => {
  it('stops where the shorter side of the source rectangle would drop below 64 px', () => {
    // the cover rectangle of a 400 x 400 image is 400 x 400: 400 / 64
    expect(maxCropZoom(400, 400, 1)).toBe(6.25);
    // 1000 x 500 into 2:1 is 1000 x 500, its shorter side 500
    expect(maxCropZoom(1000, 500, 2)).toBe(7.8125);
  });

  it('is 8 for an image big enough to reach it first', () => {
    expect(maxCropZoom(4000, 4000, 1)).toBe(8);
    // 512 is exactly 8 x 64
    expect(maxCropZoom(512, 512, 1)).toBe(8);
  });

  it('measures the cover rectangle, not the source', () => {
    // 2000 x 100 into a square: the cover rectangle is 100 x 100
    expect(maxCropZoom(2000, 100, 1)).toBe(100 / 64);
  });

  it('is 1 for an image whose cover rectangle is already below 64 px', () => {
    expect(maxCropZoom(60, 60, 1)).toBe(1);
    expect(maxCropZoom(64, 64, 1)).toBe(1);
  });
});

describe('clampCrop', () => {
  it('keeps a crop that is valid as it is', () => {
    expect(clampCrop(400, 400, 1, crop(0.5, 0.5, 2))).toEqual(
      crop(0.5, 0.5, 2)
    );
  });

  it('limits the zoom to between 1 and the maximum', () => {
    expect(clampCrop(400, 400, 1, crop(0.5, 0.5, 0.2)).zoom).toBe(1);
    expect(clampCrop(400, 400, 1, crop(0.5, 0.5, 50)).zoom).toBe(6.25);
  });

  it('keeps the center where the rectangle stays inside the source', () => {
    // at zoom 2 the rectangle is half the image: its center is 0.25 to 0.75
    expect(clampCrop(400, 400, 1, crop(0, 1, 2))).toEqual(crop(0.25, 0.75, 2));
    expect(clampCrop(400, 400, 1, crop(1, 0, 2))).toEqual(crop(0.75, 0.25, 2));
  });

  it('centers the axis the rectangle fills', () => {
    // 400 x 300 into a square at zoom 1: the rectangle is 300 wide, 300 high (all of it)
    expect(clampCrop(400, 300, 1, crop(0, 0, 1))).toEqual(crop(0.375, 0.5, 1));
  });

  it('replaces numbers that are not finite', () => {
    expect(
      clampCrop(400, 400, 1, crop(Number.NaN, Infinity, Number.NaN))
    ).toEqual(crop(0.5, 0.5, 1));
  });
});

describe('cropRect', () => {
  it('is the cover rectangle divided by the zoom, around the center', () => {
    expect(cropRect(400, 400, 1, crop(0.5, 0.5, 2))).toEqual({
      x: 100,
      y: 100,
      width: 200,
      height: 200,
    });
  });

  it('does not round', () => {
    expect(cropRect(1000, 1000, 16 / 9, crop(0.5, 0.5, 1))).toEqual({
      x: 0,
      y: 218.75,
      width: 1000,
      height: 562.5,
    });
  });
});

describe('computeCropGeometry', () => {
  it('is the cover geometry at zoom 1, centered', () => {
    for (const [width, height, ratio] of [
      [400, 300, 1],
      [300, 400, 1],
      [1000, 1000, 16 / 9],
      [400, 300, 16 / 9],
      [400, 400, 1],
    ]) {
      expect(
        computeCropGeometry(width, height, ratio, crop(0.5, 0.5, 1))
      ).toEqual(computeFitGeometry(width, height, ratio, 'cover'));
    }
  });

  it('is the cover rectangle divided by the zoom, as the whole canvas', () => {
    expect(computeCropGeometry(400, 400, 1, crop(0.5, 0.5, 2))).toEqual({
      canvasWidth: 200,
      canvasHeight: 200,
      sourceX: 100,
      sourceY: 100,
      sourceWidth: 200,
      sourceHeight: 200,
      drawX: 0,
      drawY: 0,
      drawWidth: 200,
      drawHeight: 200,
    });
  });

  it('centers the rectangle on the crop center', () => {
    expect(computeCropGeometry(400, 400, 1, crop(0.25, 0.25, 2))).toMatchObject(
      { canvasWidth: 200, canvasHeight: 200, sourceX: 0, sourceY: 0 }
    );
    expect(computeCropGeometry(1000, 800, 1, crop(0.3, 0.6, 4))).toMatchObject({
      canvasWidth: 200,
      canvasHeight: 200,
      // 0.3 x 1000 - 100 and 0.6 x 800 - 100
      sourceX: 200,
      sourceY: 380,
      sourceWidth: 200,
      sourceHeight: 200,
    });
  });

  it('works in a ratio other than 1', () => {
    // 1000 x 500 into 2:1: the cover rectangle is the whole image
    expect(computeCropGeometry(1000, 500, 2, crop(0.5, 0.5, 2))).toMatchObject({
      canvasWidth: 500,
      canvasHeight: 250,
      sourceX: 250,
      sourceY: 125,
      sourceWidth: 500,
      sourceHeight: 250,
    });
    // 400 x 300 into 16:9 at zoom 2: 400 x 225 / 2
    expect(
      computeCropGeometry(400, 300, 16 / 9, crop(0.5, 0.5, 2))
    ).toMatchObject({
      canvasWidth: 200,
      canvasHeight: 113,
      sourceX: 100,
      sourceY: 94,
      sourceWidth: 200,
      sourceHeight: 113,
    });
  });

  describe('clamping', () => {
    it('keeps the rectangle inside the source at the left and top edges', () => {
      expect(computeCropGeometry(400, 400, 1, crop(0, 0, 2))).toMatchObject({
        sourceX: 0,
        sourceY: 0,
        sourceWidth: 200,
        sourceHeight: 200,
      });
      expect(computeCropGeometry(400, 400, 1, crop(-3, -3, 2))).toMatchObject({
        sourceX: 0,
        sourceY: 0,
      });
    });

    it('keeps the rectangle inside the source at the right and bottom edges', () => {
      expect(computeCropGeometry(400, 400, 1, crop(1, 1, 2))).toMatchObject({
        sourceX: 200,
        sourceY: 200,
        sourceWidth: 200,
        sourceHeight: 200,
      });
      expect(computeCropGeometry(400, 400, 1, crop(7, 7, 2))).toMatchObject({
        sourceX: 200,
        sourceY: 200,
      });
    });

    it('clamps each axis on its own', () => {
      expect(computeCropGeometry(400, 400, 1, crop(1, 0.5, 2))).toMatchObject({
        sourceX: 200,
        sourceY: 100,
      });
    });

    it('does not move the axis the rectangle fills', () => {
      // 400 x 300 into a square at zoom 1: 300 x 300, it can only slide sideways
      expect(computeCropGeometry(400, 300, 1, crop(0, 0, 1))).toMatchObject({
        sourceX: 0,
        sourceY: 0,
        sourceWidth: 300,
        sourceHeight: 300,
      });
      expect(computeCropGeometry(400, 300, 1, crop(1, 1, 1))).toMatchObject({
        sourceX: 100,
        sourceY: 0,
      });
    });

    it('clamps the zoom to 1 and to the maximum', () => {
      expect(computeCropGeometry(400, 400, 1, crop(0.5, 0.5, 0))).toEqual(
        computeCropGeometry(400, 400, 1, crop(0.5, 0.5, 1))
      );
      // the maximum of 400 x 400 is 6.25, a 64 px rectangle
      expect(
        computeCropGeometry(400, 400, 1, crop(0.5, 0.5, 100))
      ).toMatchObject({
        canvasWidth: 64,
        canvasHeight: 64,
        sourceX: 168,
        sourceY: 168,
      });
      // and 8 for a big image
      expect(
        computeCropGeometry(4000, 4000, 1, crop(0.5, 0.5, 100))
      ).toMatchObject({ canvasWidth: 500, canvasHeight: 500 });
    });
  });

  describe('limits', () => {
    it('scales the canvas down to maxSide, drawing the same source rectangle', () => {
      expect(
        computeCropGeometry(4000, 4000, 1, crop(0.5, 0.5, 2), { maxSide: 1000 })
      ).toEqual({
        canvasWidth: 1000,
        canvasHeight: 1000,
        sourceX: 1000,
        sourceY: 1000,
        sourceWidth: 2000,
        sourceHeight: 2000,
        drawX: 0,
        drawY: 0,
        drawWidth: 1000,
        drawHeight: 1000,
      });
    });

    it('scales the canvas down to maxPixels', () => {
      expect(
        computeCropGeometry(4000, 4000, 1, crop(0.5, 0.5, 1), {
          maxPixels: 1000000,
        })
      ).toMatchObject({
        canvasWidth: 1000,
        canvasHeight: 1000,
        sourceWidth: 4000,
        sourceHeight: 4000,
      });
    });

    it('does not scale a canvas within the limits', () => {
      expect(
        computeCropGeometry(4000, 4000, 1, crop(0.5, 0.5, 2), {
          maxSide: 2000,
          maxPixels: MAX_CANVAS_PIXELS,
        })
      ).toMatchObject({ canvasWidth: 2000, canvasHeight: 2000 });
    });

    it('limits the zoomed rectangle, not the cover rectangle', () => {
      // the cover rectangle (4000) is over the limit, the zoomed one (1000) is not
      expect(
        computeCropGeometry(4000, 4000, 1, crop(0.5, 0.5, 4), { maxSide: 1000 })
      ).toMatchObject({
        canvasWidth: 1000,
        canvasHeight: 1000,
        sourceWidth: 1000,
        sourceHeight: 1000,
        drawWidth: 1000,
        drawHeight: 1000,
      });
    });
  });
});
