import type { CssDimensionUnit } from '../models';
import type { Dimensions } from './resize-geometry';

/**
 * The element's own border box in px, as laid out and to a fraction of a pixel. Unlike
 * getBoundingClientRect it is not affected by transforms: a turned element is not measured by the upright
 * box around it. Null when the computed size is not a length, as on inline and SVG elements
 */
export function layoutSize(element: Element): Dimensions | null {
  const style = element.ownerDocument.defaultView.getComputedStyle(element);
  let width = parseFloat(style.width);
  let height = parseFloat(style.height);
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;

  if (style.boxSizing === 'content-box') {
    const sum = (...properties: string[]) =>
      properties.reduce(
        (total, property) =>
          total + (parseFloat(style.getPropertyValue(property)) || 0),
        0
      );
    width += sum(
      'padding-left',
      'padding-right',
      'border-left-width',
      'border-right-width'
    );
    height += sum(
      'padding-top',
      'padding-bottom',
      'border-top-width',
      'border-bottom-width'
    );
  }
  return { width, height };
}

/** The layout size in viewport px, for an element drawn at `scale`. Null as `layoutSize` is */
export function drawnSize(
  element: Element,
  scale: number,
  cssUnit: CssDimensionUnit
): Dimensions | null {
  const size = layoutSize(element);
  // in em mode the layout size already includes the scale
  const toScreen = cssUnit === 'em' ? 1 : scale;
  return (
    size && { width: size.width * toScreen, height: size.height * toScreen }
  );
}
