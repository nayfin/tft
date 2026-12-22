import {
  contrastInk,
  hexToHsv,
  hsvToHex,
  isHexColor,
  normalizeHex,
} from './color';

describe('color helpers', () => {
  describe('normalizeHex', () => {
    it('should uppercase a #RRGGBB value', () => {
      expect(normalizeHex('#1565c0')).toBe('#1565C0');
    });

    it('should add the missing # to a bare RRGGBB value', () => {
      expect(normalizeHex('1565c0')).toBe('#1565C0');
    });

    it('should trim surrounding whitespace', () => {
      expect(normalizeHex('  #1565c0 ')).toBe('#1565C0');
    });

    it.each([
      ['a short form', '#fff'],
      ['too many digits', '#1565C0FF'],
      ['a non-hex digit', '#15G5C0'],
      ['an empty string', ''],
      ['a color name', 'red'],
    ])('should return null for %s', (_name, value) => {
      expect(normalizeHex(value)).toBeNull();
    });

    it.each([null, undefined, 12, {}, ['#FFFFFF']])(
      'should return null for the non-string %p',
      (value) => {
        expect(normalizeHex(value)).toBeNull();
      }
    );
  });

  describe('isHexColor', () => {
    it('should accept values normalizeHex accepts', () => {
      expect(isHexColor('abcdef')).toBe(true);
      expect(isHexColor('#ABCDEF')).toBe(true);
    });

    it('should reject others', () => {
      expect(isHexColor('#abc')).toBe(false);
      expect(isHexColor(null)).toBe(false);
    });
  });

  describe('hexToHsv', () => {
    it.each([
      ['#FF0000', { h: 0, s: 1, v: 1 }],
      ['#00FF00', { h: 120, s: 1, v: 1 }],
      ['#0000FF', { h: 240, s: 1, v: 1 }],
      ['#FFFFFF', { h: 0, s: 0, v: 1 }],
      ['#000000', { h: 0, s: 0, v: 0 }],
      ['#808080', { h: 0, s: 0, v: 128 / 255 }],
    ])('should convert %s', (hex, expected) => {
      const hsv = hexToHsv(hex);
      expect(hsv.h).toBeCloseTo(expected.h, 5);
      expect(hsv.s).toBeCloseTo(expected.s, 5);
      expect(hsv.v).toBeCloseTo(expected.v, 5);
    });

    it('should accept a bare lowercase value', () => {
      expect(hexToHsv('ff0000')).toEqual({ h: 0, s: 1, v: 1 });
    });

    it('should throw for something that is not a hex color', () => {
      expect(() => hexToHsv('nope')).toThrow(/hex color/);
    });
  });

  describe('hsvToHex', () => {
    it.each([
      [{ h: 0, s: 1, v: 1 }, '#FF0000'],
      [{ h: 120, s: 1, v: 1 }, '#00FF00'],
      [{ h: 240, s: 1, v: 1 }, '#0000FF'],
      [{ h: 60, s: 1, v: 1 }, '#FFFF00'],
      [{ h: 200, s: 0, v: 1 }, '#FFFFFF'],
      [{ h: 200, s: 0.5, v: 0 }, '#000000'],
    ])('should convert %p to %s', (hsv, hex) => {
      expect(hsvToHex(hsv)).toBe(hex);
    });

    it('should wrap hue and clamp saturation and brightness', () => {
      expect(hsvToHex({ h: 360, s: 2, v: 3 })).toBe('#FF0000');
      expect(hsvToHex({ h: -120, s: 1, v: 1 })).toBe('#0000FF');
    });
  });

  it('should round trip every palette color through HSV', () => {
    for (const hex of [
      '#C62828',
      '#EF6C00',
      '#FFB300',
      '#2E7D32',
      '#00796B',
      '#1565C0',
      '#3949AB',
      '#6A1B9A',
      '#D81B60',
      '#6D4C41',
      '#757575',
      '#212121',
    ]) {
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    }
  });

  describe('contrastInk', () => {
    it('should pick white on dark colors', () => {
      expect(contrastInk('#212121')).toBe('#FFFFFF');
      expect(contrastInk('#1565C0')).toBe('#FFFFFF');
      expect(contrastInk('#000000')).toBe('#FFFFFF');
    });

    it('should pick black on light colors', () => {
      expect(contrastInk('#FFB300')).toBe('#000000');
      expect(contrastInk('#FFFFFF')).toBe('#000000');
      expect(contrastInk('#EF6C00')).toBe('#000000');
    });

    it('should fall back to black for a value that is not a hex color', () => {
      expect(contrastInk('nope')).toBe('#000000');
    });
  });
});
