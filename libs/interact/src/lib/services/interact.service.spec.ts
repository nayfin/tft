import { TestBed } from '@angular/core/testing';

import { INTERACT_ROOT_CONFIG } from '../models';
import { zoneRotations } from '../utils/zone-rotation';
import { InteractService } from './interact.service';

describe('InteractService', () => {
  beforeEach(() => TestBed.configureTestingModule({}));

  it('should be created', () => {
    const service: InteractService = TestBed.inject(InteractService);
    expect(service).toBeTruthy();
  });

  it('moves once per delta however many subscribers there are', () => {
    const service = TestBed.inject(InteractService);
    const id = service.addDraggableToRegistry();
    const state = service.getInteractableState(id);
    const positions: number[] = [];
    state.subscribe();
    state.subscribe(({ x }) => positions.push(x));

    service.updateDeltas(
      id,
      'DEFAULT',
      { deltaX: 5, deltaY: 5 },
      document.createElement('div')
    );

    expect(positions[positions.length - 1]).toBe(5);
  });

  describe('style writes', () => {
    const element = () => document.createElement('div');

    it('accepts a numeric string, which a static attribute gives', () => {
      const target = element();

      TestBed.inject(InteractService).setElementSize(
        '100' as unknown as number,
        50,
        target
      );

      expect(target.style.width).toBe('100px');
      expect(target.style.height).toBe('50px');
    });

    it.each([undefined, null, NaN, Infinity])(
      'skips a dimension of %s',
      (missing) => {
        const service = TestBed.inject(InteractService);
        const target = element();
        const write = jest.spyOn(service['renderer'], 'setStyle');
        const value = missing as number;

        service.setElementSize(10, value, target);
        service.setElementSize(value, 20, target);
        service.setElementTransform(30, value, {
          x: 0,
          y: 0,
          targetElement: target,
        });
        service.setElementTransform(value, 40, {
          x: 0,
          y: 0,
          targetElement: target,
        });

        expect(write.mock.calls.map((call) => [call[1], call[2]])).toEqual([
          ['width', '10px'],
          ['height', '20px'],
          ['left', '30px'],
          ['top', '40px'],
        ]);
      }
    );
  });

  describe('calculatePositionInElement', () => {
    const at = (left: number, top: number) => {
      const element = document.createElement('div');
      element.getBoundingClientRect = () => ({ left, top } as DOMRect);
      return element;
    };

    // jsdom has no layout: the size comes from inline styles, the bounds are given
    const drawn = (
      size: [number, number] | null,
      [left, top, width, height]: number[]
    ) => {
      const element = document.createElement('div');
      if (size) {
        element.style.width = `${size[0]}px`;
        element.style.height = `${size[1]}px`;
      }
      element.getBoundingClientRect = () =>
        ({ left, top, width, height } as DOMRect);
      return element;
    };

    // the upright box around a 100 x 60 element with its middle at 200, 150
    const diagonal = 160 / Math.SQRT2;
    const at45 = [200 - diagonal / 2, 150 - diagonal / 2, diagonal, diagonal];
    const at90 = [170, 100, 60, 100];

    it.each([
      ['unturned', [150, 120, 100, 60]],
      ['turned 45 degrees', at45],
      ['turned 90 degrees', at90],
    ])('gives the own top left of an element %s', (_, bounds) => {
      const service = TestBed.inject(InteractService);

      const { x, y } = service.calculatePositionInElement(
        at(10, 20),
        drawn([100, 60], bounds)
      );

      expect(x).toBeCloseTo(140);
      expect(y).toBeCloseTo(100);
    });

    it('scales the layout size to the screen in px mode', () => {
      const service = TestBed.inject(InteractService);
      // 100 x 60 at scale 2, turned 90 degrees, with its middle at 200, 150
      const element = drawn([100, 60], [140, 50, 120, 200]);

      expect(service.calculatePositionInElement(at(0, 0), element, 2)).toEqual({
        x: 50,
        y: 45,
      });
    });

    it('does not scale the layout size again in em mode', () => {
      TestBed.configureTestingModule({
        providers: [
          {
            provide: INTERACT_ROOT_CONFIG,
            useValue: { cssDimensionUnit: 'em' },
          },
        ],
      });
      const service = TestBed.inject(InteractService);
      // in em mode the layout size already includes the scale of 2
      const element = drawn([200, 120], [140, 50, 120, 200]);

      expect(service.calculatePositionInElement(at(0, 0), element, 2)).toEqual({
        x: 50,
        y: 45,
      });
    });

    it.each([
      ['has no layout size', null],
      ['is within half a pixel of its bounds', [100, 60]],
    ])('uses the bounds of an element that %s', (_, size) => {
      const service = TestBed.inject(InteractService);
      const element = drawn(
        size as [number, number] | null,
        [10, 20, 100.4, 59.6]
      );

      expect(service.calculatePositionInElement(at(0, 0), element)).toEqual({
        x: 10,
        y: 20,
      });
    });

    describe('in a turned zone', () => {
      // a 200 x 100 zone and an 80 x 40 element that belongs at 30, 20 in it
      const ZONE_MIDDLE = { x: 500, y: 400 };
      const FROM_ZONE_MIDDLE = { x: -30, y: -10 };

      const turnedZone = (angle: number, size: [number, number] | null) => {
        // the bounds of a turned zone only matter for their middle
        const zone = drawn(size, [200, 250, 600, 300]);
        zoneRotations.set(zone, () => angle);
        return zone;
      };

      // the middle of the element on screen, and bounds around it
      const placed = (
        angle: number,
        scale: number,
        size: [number, number] | null,
        [width, height]: number[]
      ) => {
        const radians = (angle * Math.PI) / 180;
        const x = FROM_ZONE_MIDDLE.x * scale;
        const y = FROM_ZONE_MIDDLE.y * scale;
        const middleX =
          ZONE_MIDDLE.x + x * Math.cos(radians) - y * Math.sin(radians);
        const middleY =
          ZONE_MIDDLE.y + x * Math.sin(radians) + y * Math.cos(radians);
        return drawn(size, [
          middleX - width / 2,
          middleY - height / 2,
          width,
          height,
        ]);
      };

      it.each([45, 90, 180, -90])(
        'gives the position in the zone turned %s degrees',
        (angle) => {
          const service = TestBed.inject(InteractService);

          for (const scale of [1, 2]) {
            const { x, y } = service.calculatePositionInElement(
              turnedZone(angle, [200, 100]),
              // turned by itself too: its bounds are not its size
              placed(angle, scale, [80, 40], [130, 150]),
              scale
            );

            expect(x).toBeCloseTo(30);
            expect(y).toBeCloseTo(20);
          }
        }
      );

      it('does not scale the layout sizes again in em mode', () => {
        TestBed.configureTestingModule({
          providers: [
            {
              provide: INTERACT_ROOT_CONFIG,
              useValue: { cssDimensionUnit: 'em' },
            },
          ],
        });
        const service = TestBed.inject(InteractService);

        const { x, y } = service.calculatePositionInElement(
          turnedZone(45, [400, 200]),
          placed(45, 2, [160, 80], [170, 170]),
          2
        );

        expect(x).toBeCloseTo(30);
        expect(y).toBeCloseTo(20);
      });

      it('uses the bounds of a zone and an element with no layout size', () => {
        const service = TestBed.inject(InteractService);

        const { x, y } = service.calculatePositionInElement(
          turnedZone(180, null),
          placed(180, 1, null, [80, 40])
        );

        // the zone's bounds are 600 x 300, not 200 x 100
        expect(x).toBeCloseTo(230);
        expect(y).toBeCloseTo(120);
      });

      it.each([0, 360, -360, null, undefined])(
        'calculates as for an unturned zone at %s degrees',
        (angle) => {
          const service = TestBed.inject(InteractService);
          const element = drawn([100, 60], at90);

          expect(
            service.calculatePositionInElement(
              turnedZone(angle, [200, 100]),
              element
            )
          ).toEqual(
            service.calculatePositionInElement(
              drawn([200, 100], [200, 250, 600, 300]),
              element
            )
          );
        }
      );
    });

    it.each([undefined, 0, 1, 2])(
      'reports a zero position as zero with a scale of %s',
      (scale) => {
        const service = TestBed.inject(InteractService);

        expect(
          service.calculatePositionInElement(at(10, 20), at(10, 20), scale)
        ).toEqual({ x: 0, y: 0 });
      }
    );

    it.each([
      [undefined, { x: 20, y: 40 }],
      [0, { x: 20, y: 40 }],
      [2, { x: 10, y: 20 }],
    ])('divides by a scale of %s', (scale, expected) => {
      const service = TestBed.inject(InteractService);

      expect(
        service.calculatePositionInElement(at(10, 20), at(30, 60), scale)
      ).toEqual(expected);
    });
  });
});
