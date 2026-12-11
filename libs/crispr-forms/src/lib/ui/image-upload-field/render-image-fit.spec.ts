import { renderImageFit } from './render-image-fit';

describe('renderImageFit', () => {
  const drawImage = jest.fn();
  const fillRect = jest.fn();
  let context: { fillStyle: string; drawImage: jest.Mock; fillRect: jest.Mock };
  let canvasSize: { width: number; height: number };
  let encodedAs: { type: string | undefined; quality: number | undefined };
  /** the type the canvas encodes to, a browser that can not encode the asked type answers PNG */
  let canEncode: (type: string) => boolean;
  const bitmap = { width: 400, height: 300, close: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    bitmap.width = 400;
    bitmap.height = 300;
    canEncode = () => true;
    context = { fillStyle: '', drawImage, fillRect };
    jest
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockImplementation(function (this: HTMLCanvasElement) {
        canvasSize = { width: this.width, height: this.height };
        return context as unknown as CanvasRenderingContext2D;
      });
    jest
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation(function (
        this: HTMLCanvasElement,
        callback: BlobCallback,
        type?: string,
        quality?: number
      ) {
        canvasSize = { width: this.width, height: this.height };
        encodedAs = { type, quality };
        const encoded = type && canEncode(type) ? type : 'image/png';
        callback(new Blob(['pixels'], { type: encoded }));
      });
    (globalThis as { createImageBitmap?: unknown }).createImageBitmap = jest
      .fn()
      .mockResolvedValue(bitmap);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    delete (globalThis as { createImageBitmap?: unknown }).createImageBitmap;
    delete (URL as { createObjectURL?: unknown }).createObjectURL;
    delete (URL as { revokeObjectURL?: unknown }).revokeObjectURL;
  });

  const file = (name: string, type: string) =>
    new File(['original'], name, { type, lastModified: 1234 });
  const options = {
    ratio: 1,
    fit: 'cover' as const,
    fillColor: '#ffffff',
  };

  it('draws the cropped image on a canvas of the geometry, and returns it as a file of the same type, name and date', async () => {
    const result = await renderImageFit(
      file('photo.png', 'image/png'),
      options
    );

    expect(canvasSize).toEqual({ width: 300, height: 300 });
    expect(drawImage).toHaveBeenCalledWith(
      bitmap,
      50,
      0,
      300,
      300,
      0,
      0,
      300,
      300
    );
    expect(encodedAs.type).toBe('image/png');
    expect(result).toBeInstanceOf(File);
    expect(result.name).toBe('photo.png');
    expect(result.type).toBe('image/png');
    expect(result.lastModified).toBe(1234);
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  describe('a source that already has the ratio', () => {
    it('returns the file itself, without drawing or encoding it, so a JPEG is not recompressed for nothing', async () => {
      const original = file('photo.jpg', 'image/jpeg');

      const result = await renderImageFit(original, {
        ...options,
        ratio: 4 / 3,
      });

      expect(result).toBe(original);
      expect(drawImage).not.toHaveBeenCalled();
      expect(HTMLCanvasElement.prototype.toBlob).not.toHaveBeenCalled();
      expect(bitmap.close).toHaveBeenCalledTimes(1);
    });

    it('does so for contain as well, and for a type that would otherwise become a PNG', async () => {
      const gif = file('anim.gif', 'image/gif');

      const result = await renderImageFit(gif, {
        ...options,
        ratio: 4 / 3,
        fit: 'contain',
      });

      expect(result).toBe(gif);
    });

    it('does so within the rounding of the geometry: 1000 x 563 is 16:9 to the pixel', async () => {
      bitmap.width = 1000;
      bitmap.height = 563;
      const original = file('photo.png', 'image/png');

      const result = await renderImageFit(original, {
        ...options,
        ratio: 16 / 9,
      });

      expect(result).toBe(original);
    });

    it('is not a pass-through when the canvas is smaller than the source because of maxSide', async () => {
      const original = file('photo.png', 'image/png');

      const result = await renderImageFit(original, {
        ...options,
        ratio: 4 / 3,
        maxSide: 200,
      });

      expect(result).not.toBe(original);
      expect(canvasSize).toEqual({ width: 200, height: 150 });
      expect(drawImage).toHaveBeenCalledWith(
        bitmap,
        0,
        0,
        400,
        300,
        0,
        0,
        200,
        150
      );
    });
  });

  describe('big canvases', () => {
    it('draws at maxSide when it is set, scaling the image on the way', async () => {
      await renderImageFit(file('photo.png', 'image/png'), {
        ...options,
        fit: 'contain',
        maxSide: 200,
      });

      expect(canvasSize).toEqual({ width: 200, height: 200 });
      expect(drawImage).toHaveBeenCalledWith(
        bitmap,
        0,
        0,
        400,
        300,
        0,
        25,
        200,
        150
      );
    });

    it('fills a JPEG canvas that was scaled down with the fill colour, at its scaled size', async () => {
      await renderImageFit(file('photo.jpg', 'image/jpeg'), {
        ...options,
        fit: 'contain',
        maxSide: 200,
      });

      expect(fillRect).toHaveBeenCalledWith(0, 0, 200, 200);
    });

    it('never makes a canvas of more than 16777216 pixels (a phone photo padded to a square)', async () => {
      bitmap.width = 8192;
      bitmap.height = 4096;

      await renderImageFit(file('photo.png', 'image/png'), {
        ...options,
        fit: 'contain',
      });

      expect(canvasSize).toEqual({ width: 4096, height: 4096 });
      expect(drawImage).toHaveBeenCalledWith(
        bitmap,
        0,
        0,
        8192,
        4096,
        0,
        1024,
        4096,
        2048
      );
    });
  });

  describe('with a crop', () => {
    const crop = { centerX: 0.25, centerY: 0.5, zoom: 1.5 };

    it('draws the rectangle of the crop over the whole canvas, as a file of the same type, name and date', async () => {
      bitmap.width = 400;
      bitmap.height = 400;

      const result = await renderImageFit(file('photo.png', 'image/png'), {
        ...options,
        // contain is ignored, a crop is a cover render
        fit: 'contain',
        crop: { centerX: 0.25, centerY: 0.25, zoom: 2 },
      });

      expect(canvasSize).toEqual({ width: 200, height: 200 });
      expect(drawImage).toHaveBeenCalledWith(
        bitmap,
        0,
        0,
        200,
        200,
        0,
        0,
        200,
        200
      );
      expect(result.name).toBe('photo.png');
      expect(result.type).toBe('image/png');
      expect(result.lastModified).toBe(1234);
    });

    it('is clamped inside the image', async () => {
      bitmap.width = 400;
      bitmap.height = 400;

      await renderImageFit(file('photo.png', 'image/png'), {
        ...options,
        crop: { centerX: 1, centerY: 1, zoom: 2 },
      });

      expect(drawImage).toHaveBeenCalledWith(
        bitmap,
        200,
        200,
        200,
        200,
        0,
        0,
        200,
        200
      );
    });

    it('draws at maxSide when it is set, scaling the rectangle on the way', async () => {
      bitmap.width = 400;
      bitmap.height = 400;

      await renderImageFit(file('photo.png', 'image/png'), {
        ...options,
        crop,
        maxSide: 100,
      });

      expect(canvasSize).toEqual({ width: 100, height: 100 });
      // 400 / 1.5 is 267 px: against the left edge (the center is clamped), 67 down from the middle
      expect(drawImage).toHaveBeenCalledWith(
        bitmap,
        0,
        67,
        267,
        267,
        0,
        0,
        100,
        100
      );
    });

    it('returns the file itself when the crop shows all of an image that has the ratio', async () => {
      bitmap.width = 400;
      bitmap.height = 400;
      const original = file('anim.gif', 'image/gif');

      const result = await renderImageFit(original, {
        ...options,
        crop: { centerX: 0.5, centerY: 0.5, zoom: 1 },
      });

      expect(result).toBe(original);
      expect(drawImage).not.toHaveBeenCalled();
    });

    it('renders a crop that shows all of one axis of an image that has another ratio', async () => {
      // a cover crop of 400 x 300 into a square is 300 x 300, not the image
      const original = file('photo.png', 'image/png');

      const result = await renderImageFit(original, {
        ...options,
        crop: { centerX: 0.5, centerY: 0.5, zoom: 1 },
      });

      expect(result).not.toBe(original);
      expect(canvasSize).toEqual({ width: 300, height: 300 });
    });

    it('rejects when it was aborted while decoding', async () => {
      const controller = new AbortController();
      (
        globalThis as unknown as { createImageBitmap: jest.Mock }
      ).createImageBitmap.mockImplementation(async () => {
        controller.abort();
        return bitmap;
      });

      await expect(
        renderImageFit(file('photo.png', 'image/png'), {
          ...options,
          crop,
          signal: controller.signal,
        })
      ).rejects.toMatchObject({ name: 'AbortError' });
      expect(drawImage).not.toHaveBeenCalled();
    });
  });

  it('draws the whole image centered when it fits whole', async () => {
    await renderImageFit(file('photo.png', 'image/png'), {
      ...options,
      fit: 'contain',
    });

    expect(canvasSize).toEqual({ width: 400, height: 400 });
    expect(drawImage).toHaveBeenCalledWith(
      bitmap,
      0,
      0,
      400,
      300,
      0,
      50,
      400,
      300
    );
  });

  it.each(['image/png', 'image/jpeg', 'image/webp'])(
    'keeps the type of a %s',
    async (type) => {
      const result = await renderImageFit(file('photo', type), options);

      expect(encodedAs.type).toBe(type);
      expect(result.type).toBe(type);
    }
  );

  it('fills the canvas with fillColor first for a JPEG, which has no transparency', async () => {
    await renderImageFit(file('photo.jpg', 'image/jpeg'), {
      ...options,
      fit: 'contain',
      fillColor: '#ff0000',
    });

    expect(context.fillStyle).toBe('#ff0000');
    expect(fillRect).toHaveBeenCalledWith(0, 0, 400, 400);
    // before the image is drawn on top
    expect(fillRect.mock.invocationCallOrder[0]).toBeLessThan(
      drawImage.mock.invocationCallOrder[0]
    );
  });

  it.each(['image/png', 'image/webp', 'image/gif'])(
    'leaves the padding of a %s transparent',
    async (type) => {
      await renderImageFit(file('photo', type), {
        ...options,
        fit: 'contain',
      });

      expect(fillRect).not.toHaveBeenCalled();
    }
  );

  it('renders any other type as a PNG with the extension changed, and keeps the rest of the name', async () => {
    const gif = await renderImageFit(file('my.cat.gif', 'image/gif'), options);
    const svg = await renderImageFit(
      file('logo.SVG', 'image/svg+xml'),
      options
    );
    const bare = await renderImageFit(file('noextension', ''), options);

    expect(encodedAs.type).toBe('image/png');
    expect(gif.name).toBe('my.cat.png');
    expect(gif.type).toBe('image/png');
    expect(svg.name).toBe('logo.png');
    expect(bare.name).toBe('noextension.png');
    expect(bare.type).toBe('image/png');
  });

  it('names the file after the PNG it got when the browser can not encode the type', async () => {
    canEncode = (type) => type !== 'image/webp';

    const result = await renderImageFit(
      file('photo.webp', 'image/webp'),
      options
    );

    expect(result.type).toBe('image/png');
    expect(result.name).toBe('photo.png');
  });

  it('falls back to an image element when the browser can not decode the file into a bitmap', async () => {
    (globalThis as { createImageBitmap?: unknown }).createImageBitmap = jest
      .fn()
      .mockRejectedValue(new Error('InvalidStateError'));
    const created: HTMLImageElement[] = [];
    const urls = {
      create: jest.fn(() => 'blob:fake'),
      revoke: jest.fn(),
    };
    URL.createObjectURL = urls.create;
    URL.revokeObjectURL = urls.revoke;
    jest
      .spyOn(HTMLImageElement.prototype, 'src', 'set')
      .mockImplementation(function (this: HTMLImageElement) {
        created.push(this);
        Object.defineProperty(this, 'naturalWidth', { value: 200 });
        Object.defineProperty(this, 'naturalHeight', { value: 100 });
        setTimeout(() => this.onload?.(new Event('load')));
      });

    const result = await renderImageFit(
      file('logo.svg', 'image/svg+xml'),
      options
    );

    expect(created).toHaveLength(1);
    expect(canvasSize).toEqual({ width: 100, height: 100 });
    expect(drawImage.mock.calls[0][0]).toBe(created[0]);
    expect(result.type).toBe('image/png');
    expect(urls.revoke).toHaveBeenCalledWith('blob:fake');
  });

  it('rejects when the file can not be decoded at all', async () => {
    (globalThis as { createImageBitmap?: unknown }).createImageBitmap = jest
      .fn()
      .mockRejectedValue(new Error('InvalidStateError'));
    URL.createObjectURL = jest.fn(() => 'blob:fake');
    URL.revokeObjectURL = jest.fn();
    jest
      .spyOn(HTMLImageElement.prototype, 'src', 'set')
      .mockImplementation(function (this: HTMLImageElement) {
        setTimeout(() => this.onerror?.(new Event('error')));
      });

    await expect(
      renderImageFit(file('bad.png', 'image/png'), options)
    ).rejects.toThrow();
  });

  it('rejects when the canvas can not encode', async () => {
    jest
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((callback) => callback(null));

    await expect(
      renderImageFit(file('photo.png', 'image/png'), options)
    ).rejects.toThrow();
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  it('rejects when there is no 2d canvas context', async () => {
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

    await expect(
      renderImageFit(file('photo.png', 'image/png'), options)
    ).rejects.toThrow();
  });

  it('rejects, without drawing, when it was aborted while decoding', async () => {
    const controller = new AbortController();
    (globalThis as { createImageBitmap?: unknown }).createImageBitmap = jest
      .fn()
      .mockImplementation(async () => {
        controller.abort();
        return bitmap;
      });

    await expect(
      renderImageFit(file('photo.png', 'image/png'), {
        ...options,
        signal: controller.signal,
      })
    ).rejects.toThrow();
    expect(drawImage).not.toHaveBeenCalled();
    expect(bitmap.close).toHaveBeenCalledTimes(1);
  });

  it('rejects without decoding when it is already aborted', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      renderImageFit(file('photo.png', 'image/png'), {
        ...options,
        signal: controller.signal,
      })
    ).rejects.toThrow();
    expect(
      (globalThis as unknown as { createImageBitmap: jest.Mock })
        .createImageBitmap
    ).not.toHaveBeenCalled();
  });
});
