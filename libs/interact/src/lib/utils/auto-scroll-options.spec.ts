import { ElementRef } from '@angular/core';
import { autoScrollOptions } from './auto-scroll-options';

describe('autoScrollOptions', () => {
  const container = document.createElement('div');
  const config = {
    margin: 50,
    distance: 3,
    interval: 50,
    speed: 300,
    enabled: false,
  };
  const dir = {
    el: new ElementRef(container),
    autoScrollConfig: () => config,
  } as unknown as Parameters<typeof autoScrollOptions>[0];
  const fromContainer = { ...config, container };

  it('adds nothing without a scroll container', () => {
    expect(autoScrollOptions(null, { speed: 1 })).toEqual({});
  });

  it('uses the container config when the element has none', () => {
    expect(autoScrollOptions(dir, undefined)).toEqual({
      autoScroll: fromContainer,
    });
  });

  it.each([true, false])('reads %s as enabled', (enabled) => {
    expect(autoScrollOptions(dir, enabled)).toEqual({
      autoScroll: { ...fromContainer, enabled },
    });
  });

  it('reads null as off', () => {
    const enabledDir = {
      ...dir,
      autoScrollConfig: () => ({ ...config, enabled: true }),
    } as typeof dir;

    expect(autoScrollOptions(enabledDir, null)).toEqual({
      autoScroll: { ...fromContainer, enabled: false },
    });
  });

  it('lets the element values win and turns auto scroll on', () => {
    expect(autoScrollOptions(dir, { speed: 900 })).toEqual({
      autoScroll: { ...fromContainer, speed: 900, enabled: true },
    });
  });

  it('takes the element container and enabled when given', () => {
    const own = document.createElement('div');

    const { autoScroll } = autoScrollOptions(dir, {
      container: own,
      enabled: false,
    });

    expect(autoScroll?.container).toBe(own);
    expect(autoScroll?.enabled).toBe(false);
  });
});
