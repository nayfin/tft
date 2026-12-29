import { TestBed } from '@angular/core/testing';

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
    const at = (left: number, top: number) =>
      ({
        getBoundingClientRect: () => ({ left, top }),
      } as unknown as HTMLElement);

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
