/** A color as hue in degrees (0 up to 360), saturation and brightness (0 to 1). */
export interface Hsv {
  h: number;
  s: number;
  v: number;
}

const HEX_PATTERN = /^#?([0-9a-f]{6})$/i;

/**
 * `#RRGGBB`, uppercase, for a `#RRGGBB` or `RRGGBB` string in either case (surrounding whitespace is ignored), else
 * null. Anything else, other types included, is not a color the picker can hold.
 */
export function normalizeHex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const match = HEX_PATTERN.exec(value.trim());
  return match ? `#${match[1].toUpperCase()}` : null;
}

/** Whether `normalizeHex` accepts the value */
export function isHexColor(value: unknown): boolean {
  return normalizeHex(value) !== null;
}

/** Hue, saturation and brightness of a hex color. Throws for a value that is not one (see `normalizeHex`). */
export function hexToHsv(hex: string): Hsv {
  const normalized = normalizeHex(hex);
  if (!normalized) throw new Error(`"${hex}" is not a hex color`);
  const [r, g, b] = [1, 3, 5].map(
    (i) => parseInt(normalized.slice(i, i + 2), 16) / 255
  );
  const v = Math.max(r, g, b);
  const delta = v - Math.min(r, g, b);
  let h = 0;
  if (delta) {
    h =
      v === r
        ? ((g - b) / delta + 6) % 6
        : v === g
        ? (b - r) / delta + 2
        : (r - g) / delta + 4;
  }
  return { h: h * 60, s: v ? delta / v : 0, v };
}

/** The `#RRGGBB` color (uppercase) of a hue, saturation and brightness. Hue wraps; saturation and brightness are clamped. */
export function hsvToHex({ h, s, v }: Hsv): string {
  const hue = ((h % 360) + 360) % 360;
  const saturation = Math.min(1, Math.max(0, s));
  const value = Math.min(1, Math.max(0, v));
  const channel = (n: number) => {
    const k = (n + hue / 60) % 6;
    const level =
      value - value * saturation * Math.max(0, Math.min(k, 4 - k, 1));
    return Math.round(255 * level)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`.toUpperCase();
}

/** Linear light of an sRGB channel (0 to 1), as WCAG defines it */
function linearChannel(value: number): number {
  return value <= 0.04045
    ? value / 12.92
    : Math.pow((value + 0.055) / 1.055, 2.4);
}

/**
 * Black or white, whichever reads better on the color (a check mark on a swatch): the one with the higher WCAG
 * contrast ratio. A value that is not a hex color gets black.
 */
export function contrastInk(hex: string): '#000000' | '#FFFFFF' {
  const normalized = normalizeHex(hex);
  if (!normalized) return '#000000';
  const [r, g, b] = [1, 3, 5].map((i) =>
    linearChannel(parseInt(normalized.slice(i, i + 2), 16) / 255)
  );
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // contrast with white is 1.05 / (L + 0.05), with black (L + 0.05) / 0.05: white wins when L is below this
  return luminance > 0.179 ? '#000000' : '#FFFFFF';
}
