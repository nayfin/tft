import { computeFitGeometry, MAX_CANVAS_PIXELS } from './compute-fit-geometry';

describe('computeFitGeometry', () => {
  describe('cover', () => {
    it('crops the sides of a landscape image to a square', () => {
      expect(computeFitGeometry(400, 300, 1, 'cover')).toEqual({
        canvasWidth: 300,
        canvasHeight: 300,
        sourceX: 50,
        sourceY: 0,
        sourceWidth: 300,
        sourceHeight: 300,
        drawX: 0,
        drawY: 0,
        drawWidth: 300,
        drawHeight: 300,
      });
    });

    it('crops the top and bottom of a portrait image to a square', () => {
      expect(computeFitGeometry(300, 400, 1, 'cover')).toEqual({
        canvasWidth: 300,
        canvasHeight: 300,
        sourceX: 0,
        sourceY: 50,
        sourceWidth: 300,
        sourceHeight: 300,
        drawX: 0,
        drawY: 0,
        drawWidth: 300,
        drawHeight: 300,
      });
    });

    it('crops a landscape image to a wider ratio at full width', () => {
      // 16:9 out of 400x300: the width stays, the height is 400 / (16/9) = 225
      expect(computeFitGeometry(400, 300, 16 / 9, 'cover')).toMatchObject({
        canvasWidth: 400,
        canvasHeight: 225,
        sourceX: 0,
        sourceY: 38, // (300 - 225) / 2 = 37.5, rounded
        sourceWidth: 400,
        sourceHeight: 225,
      });
    });

    it('crops a portrait image to a taller ratio at full height', () => {
      // 1:2 out of 400x300: the height stays, the width is 150
      expect(computeFitGeometry(400, 300, 0.5, 'cover')).toMatchObject({
        canvasWidth: 150,
        canvasHeight: 300,
        sourceX: 125,
        sourceY: 0,
        sourceWidth: 150,
        sourceHeight: 300,
      });
    });

    it('keeps an image that already has the ratio as it is', () => {
      expect(computeFitGeometry(400, 300, 4 / 3, 'cover')).toEqual({
        canvasWidth: 400,
        canvasHeight: 300,
        sourceX: 0,
        sourceY: 0,
        sourceWidth: 400,
        sourceHeight: 300,
        drawX: 0,
        drawY: 0,
        drawWidth: 400,
        drawHeight: 300,
      });
    });

    it('never upscales: the canvas is never bigger than the source', () => {
      const { canvasWidth, canvasHeight } = computeFitGeometry(
        40,
        30,
        16 / 9,
        'cover'
      );
      expect(canvasWidth).toBe(40);
      expect(canvasHeight).toBe(23); // 22.5 rounded
    });

    it('keeps a tiny image at least one pixel in both directions', () => {
      expect(computeFitGeometry(1, 1, 16 / 9, 'cover')).toMatchObject({
        canvasWidth: 1,
        canvasHeight: 1,
        sourceX: 0,
        sourceY: 0,
      });
      expect(computeFitGeometry(1, 1000, 100, 'cover')).toMatchObject({
        canvasWidth: 1,
        canvasHeight: 1,
        sourceY: 500, // (1000 - 1) / 2 = 499.5, rounded
      });
    });
  });

  describe('contain', () => {
    it('pads the top and bottom of a landscape image to a square', () => {
      expect(computeFitGeometry(400, 300, 1, 'contain')).toEqual({
        canvasWidth: 400,
        canvasHeight: 400,
        sourceX: 0,
        sourceY: 0,
        sourceWidth: 400,
        sourceHeight: 300,
        drawX: 0,
        drawY: 50,
        drawWidth: 400,
        drawHeight: 300,
      });
    });

    it('pads the sides of a portrait image to a square', () => {
      expect(computeFitGeometry(300, 400, 1, 'contain')).toEqual({
        canvasWidth: 400,
        canvasHeight: 400,
        sourceX: 0,
        sourceY: 0,
        sourceWidth: 300,
        sourceHeight: 400,
        drawX: 50,
        drawY: 0,
        drawWidth: 300,
        drawHeight: 400,
      });
    });

    it('pads a landscape image to a wider ratio at full height', () => {
      // 3:1 around 400x300: the height stays, the width is 900
      expect(computeFitGeometry(400, 300, 3, 'contain')).toMatchObject({
        canvasWidth: 900,
        canvasHeight: 300,
        drawX: 250,
        drawY: 0,
        drawWidth: 400,
        drawHeight: 300,
      });
    });

    it('pads the top and bottom of a portrait image to a taller ratio', () => {
      // 1:2 around 400x300: the width stays, the height is 800
      expect(computeFitGeometry(400, 300, 0.5, 'contain')).toMatchObject({
        canvasWidth: 400,
        canvasHeight: 800,
        drawX: 0,
        drawY: 250,
      });
    });

    it('keeps an image that already has the ratio as it is', () => {
      expect(computeFitGeometry(400, 300, 4 / 3, 'contain')).toEqual({
        canvasWidth: 400,
        canvasHeight: 300,
        sourceX: 0,
        sourceY: 0,
        sourceWidth: 400,
        sourceHeight: 300,
        drawX: 0,
        drawY: 0,
        drawWidth: 400,
        drawHeight: 300,
      });
    });

    it('never scales the image itself, so a tiny image is padded, not enlarged', () => {
      expect(computeFitGeometry(10, 5, 1, 'contain')).toMatchObject({
        canvasWidth: 10,
        canvasHeight: 10,
        drawX: 0,
        drawY: 3, // (10 - 5) / 2 = 2.5, rounded
        drawWidth: 10,
        drawHeight: 5,
      });
      expect(computeFitGeometry(1, 1, 16 / 9, 'contain')).toMatchObject({
        canvasWidth: 2, // 1 * 16/9 = 1.78, rounded
        canvasHeight: 1,
        drawX: 1, // (2 - 1) / 2 = 0.5, rounded
        drawWidth: 1,
        drawHeight: 1,
      });
    });

    it('rounds to whole pixels', () => {
      // 1000x333 into 16:9 -> width stays, height 562.5 -> 563
      const geometry = computeFitGeometry(1000, 333, 16 / 9, 'contain');
      expect(geometry.canvasWidth).toBe(1000);
      expect(geometry.canvasHeight).toBe(563);
      for (const value of Object.values(geometry)) {
        expect(Number.isInteger(value)).toBe(true);
      }
    });
  });

  describe('limits', () => {
    it('does nothing to a canvas inside the limits', () => {
      expect(
        computeFitGeometry(400, 300, 1, 'contain', {
          maxPixels: 1000000,
          maxSide: 1000,
        })
      ).toEqual(computeFitGeometry(400, 300, 1, 'contain'));
    });

    it('scales a contain canvas down to maxSide, with the image drawn smaller than it is: the source stays whole', () => {
      expect(
        computeFitGeometry(400, 300, 1, 'contain', { maxSide: 200 })
      ).toEqual({
        canvasWidth: 200,
        canvasHeight: 200,
        sourceX: 0,
        sourceY: 0,
        sourceWidth: 400,
        sourceHeight: 300,
        drawX: 0,
        drawY: 25, // (200 - 150) / 2
        drawWidth: 200,
        drawHeight: 150,
      });
    });

    it('scales a cover canvas down to maxSide: the same crop of the source, drawn smaller', () => {
      expect(
        computeFitGeometry(400, 300, 1, 'cover', { maxSide: 150 })
      ).toEqual({
        canvasWidth: 150,
        canvasHeight: 150,
        sourceX: 50,
        sourceY: 0,
        sourceWidth: 300,
        sourceHeight: 300,
        drawX: 0,
        drawY: 0,
        drawWidth: 150,
        drawHeight: 150,
      });
    });

    it('scales a canvas down to maxPixels', () => {
      // 400 x 400 = 160000 px, a quarter of it is 10000 px: 100 x 100
      expect(
        computeFitGeometry(400, 300, 1, 'contain', { maxPixels: 10000 })
      ).toEqual({
        canvasWidth: 100,
        canvasHeight: 100,
        sourceX: 0,
        sourceY: 0,
        sourceWidth: 400,
        sourceHeight: 300,
        drawX: 0,
        drawY: 13, // (100 - 75) / 2 = 12.5, rounded
        drawWidth: 100,
        drawHeight: 75,
      });
    });

    it('obeys the stricter of the two limits', () => {
      const geometry = computeFitGeometry(400, 300, 1, 'contain', {
        maxSide: 300,
        maxPixels: 10000,
      });
      expect(geometry.canvasWidth).toBe(100);
      expect(geometry.canvasHeight).toBe(100);
    });

    it(
      "caps a canvas at the browsers' limit of " +
        MAX_CANVAS_PIXELS +
        ' pixels',
      () => {
        expect(MAX_CANVAS_PIXELS).toBe(16777216);
        // contain around 8192 x 4096 makes 8192 x 8192 = 67108864 px, a quarter of that is the limit
        const geometry = computeFitGeometry(8192, 4096, 1, 'contain', {
          maxPixels: MAX_CANVAS_PIXELS,
        });
        expect(geometry).toMatchObject({
          canvasWidth: 4096,
          canvasHeight: 4096,
          drawY: 1024,
          drawWidth: 4096,
          drawHeight: 2048,
        });
        expect(
          geometry.canvasWidth * geometry.canvasHeight
        ).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);
      }
    );

    it('keeps the ratio of the canvas, up to a pixel, and never goes over a limit by rounding', () => {
      const geometry = computeFitGeometry(5000, 3333, 16 / 9, 'contain', {
        maxPixels: 1000000,
        maxSide: 1200,
      });
      expect(geometry.canvasWidth).toBeLessThanOrEqual(1200);
      expect(geometry.canvasWidth * geometry.canvasHeight).toBeLessThanOrEqual(
        1000000
      );
      expect(
        Math.abs(geometry.canvasWidth / geometry.canvasHeight - 16 / 9)
      ).toBeLessThan(0.01);
    });

    it('keeps at least one pixel', () => {
      expect(
        computeFitGeometry(400, 300, 1, 'contain', { maxSide: 1 })
      ).toMatchObject({
        canvasWidth: 1,
        canvasHeight: 1,
        drawWidth: 1,
        drawHeight: 1,
      });
    });

    it('ignores a limit that is not a positive number', () => {
      expect(
        computeFitGeometry(400, 300, 1, 'contain', {
          maxSide: 0,
          maxPixels: NaN,
        })
      ).toEqual(computeFitGeometry(400, 300, 1, 'contain'));
    });
  });
});
