import { computeCropGeometry, ImageCrop } from './compute-crop-geometry';
import {
  computeFitGeometry,
  ImageFit,
  MAX_CANVAS_PIXELS,
} from './compute-fit-geometry';

export interface RenderImageFitOptions {
  /** The width to height ratio of the result */
  ratio: number;
  /** How the image goes into the ratio. Ignored with a `crop`, which is a cover render. */
  fit: ImageFit;
  /** The part of the image to render, see `computeCropGeometry`. Without it the whole image is, the way `fit` says. */
  crop?: ImageCrop;
  /** The padding colour for `contain`, when the result is a type without transparency (JPEG) */
  fillColor: string;
  /**
   * The most the longer side of the result is. A result bigger than this is scaled down as it is drawn, so that
   * nothing has to resize a big canvas afterwards (the field passes `maxWidthOrHeight`).
   */
  maxSide?: number;
  /** Rejects the render when aborted, between its steps */
  signal?: AbortSignal;
}

/** The types the canvas result keeps, with the extension a file of that type gets */
const KEPT_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
};

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
}

/** Decodes with an `Image` element, which can also draw an SVG that `createImageBitmap` refuses */
function decodeWithImageElement(file: File): Promise<DecodedImage> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const release = () => URL.revokeObjectURL(url);
    const image = new Image();
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        release();
        reject(new Error(`"${file.name}" has no size`));
        return;
      }
      resolve({
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        release,
      });
    };
    image.onerror = () => {
      release();
      reject(new Error(`"${file.name}" could not be decoded`));
    };
    image.src = url;
  });
}

async function decode(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        release: () => bitmap.close(),
      };
    } catch {
      // not every file the browser can show can be made into a bitmap (an SVG, for one)
    }
  }
  return decodeWithImageElement(file);
}

function encode(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The canvas could not be encoded'));
    }, type);
  });
}

/** `name` with its extension replaced by `extension`, or added when it has none */
function withExtension(name: string, extension: string): string {
  const dot = name.lastIndexOf('.');
  return `${dot > 0 ? name.slice(0, dot) : name}.${extension}`;
}

/**
 * Renders `file` into the aspect ratio `options.ratio` the way `options.fit` says (see `computeFitGeometry`), or, with
 * `options.crop`, the part of it that the crop shows (see `computeCropGeometry`), on a canvas, and returns the result as
 * a new file. The file keeps its type when it is a PNG, JPEG or WebP, and is a PNG otherwise
 * (a GIF, an SVG), with the extension changed to `.png`; the rest of the name and its date are kept.
 * Padding is transparent, except for a JPEG, which has no transparency: it gets `options.fillColor`.
 * An image that is already what would be rendered (it has the ratio and fits the size limits, and a crop shows all of it)
 * is not rendered: the same `file` is returned, so a JPEG is not recompressed for nothing and a GIF stays a GIF.
 * Rejects when the image can not be decoded or encoded, or when `options.signal` aborts.
 */
export async function renderImageFit(
  file: File,
  options: RenderImageFitOptions
): Promise<File> {
  const { ratio, fit, crop, fillColor, maxSide, signal } = options;
  throwIfAborted(signal);
  const image = await decode(file);
  try {
    throwIfAborted(signal);
    // never more pixels than a browser's canvas holds: a canvas over the limit is blank or encodes to nothing
    const limits = { maxPixels: MAX_CANVAS_PIXELS, maxSide };
    const geometry = crop
      ? computeCropGeometry(image.width, image.height, ratio, crop, limits)
      : computeFitGeometry(image.width, image.height, ratio, fit, limits);
    // the geometry is the image as it is (to the pixel): the file is what the user sees, there is nothing to render
    if (
      geometry.canvasWidth === image.width &&
      geometry.canvasHeight === image.height &&
      geometry.sourceWidth === image.width &&
      geometry.sourceHeight === image.height
    ) {
      return file;
    }
    const requestedType = file.type.toLowerCase();
    const type = requestedType in KEPT_TYPES ? requestedType : 'image/png';
    const canvas = document.createElement('canvas');
    canvas.width = geometry.canvasWidth;
    canvas.height = geometry.canvasHeight;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The canvas has no 2d context');
    if (type === 'image/jpeg') {
      context.fillStyle = fillColor;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(
      image.source,
      geometry.sourceX,
      geometry.sourceY,
      geometry.sourceWidth,
      geometry.sourceHeight,
      geometry.drawX,
      geometry.drawY,
      geometry.drawWidth,
      geometry.drawHeight
    );
    const blob = await encode(canvas, type);
    throwIfAborted(signal);
    // a browser that can not encode the type answers with a PNG
    const resultType = blob.type || type;
    const name =
      resultType === requestedType
        ? file.name
        : withExtension(file.name, KEPT_TYPES[resultType] ?? 'png');
    return new File([blob], name, {
      type: resultType,
      lastModified: file.lastModified,
    });
  } finally {
    image.release();
  }
}
