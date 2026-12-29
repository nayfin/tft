import { layoutSize } from './layout-size';

describe('layoutSize', () => {
  // jsdom's computed style is the inline style, which is all this reads
  const element = (style: string) => {
    const div = document.createElement('div');
    div.setAttribute('style', style);
    return div;
  };

  const EXTRAS =
    'width: 100px; height: 50.5px; ' +
    'padding-left: 3px; padding-right: 4px; padding-top: 1px; padding-bottom: 2px; ' +
    'border-left-width: 5px; border-right-width: 6px; ' +
    'border-top-width: 7px; border-bottom-width: 8px';

  it('is the width and height of a border-box element', () => {
    expect(layoutSize(element(`box-sizing: border-box; ${EXTRAS}`))).toEqual({
      width: 100,
      height: 50.5,
    });
  });

  it('adds padding and border to a content-box element', () => {
    expect(layoutSize(element(`box-sizing: content-box; ${EXTRAS}`))).toEqual({
      width: 118,
      height: 68.5,
    });
  });

  it('is null when a size is auto', () => {
    expect(layoutSize(element('width: auto; height: 50px'))).toBeNull();
  });
});
