import { resolveScale } from './resolve-scale';

describe('resolveScale', () => {
  const dir = (scale: number) =>
    ({ scale: () => scale } as unknown as Parameters<typeof resolveScale>[0]);

  it('takes the first scale that is set', () => {
    expect(resolveScale(null, dir(0), dir(2), dir(3))).toBe(2);
  });

  it('is 1 when none is', () => {
    expect(resolveScale(undefined, dir(0))).toBe(1);
  });
});
