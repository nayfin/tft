import { getClosestMatchingAncestor } from './helpers';

describe('getClosestMatchingAncestor', () => {
  const outer = document.createElement('div');
  outer.className = 'match outer';
  outer.innerHTML =
    '<div class="match inner"><span class="match leaf"></span></div>';
  const inner = outer.querySelector<HTMLElement>('.inner');
  const leaf = outer.querySelector<HTMLElement>('.leaf');

  it('skips the element itself', () => {
    expect(getClosestMatchingAncestor(leaf, '.match')).toBe(inner);
  });

  it('finds a matching ancestor', () => {
    expect(getClosestMatchingAncestor(leaf, '.outer')).toBe(outer);
  });

  it('returns null when no ancestor matches', () => {
    expect(getClosestMatchingAncestor(leaf, '.missing')).toBeNull();
    expect(getClosestMatchingAncestor(outer, '.match')).toBeNull();
  });
});
