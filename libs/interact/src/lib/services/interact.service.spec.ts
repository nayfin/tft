import { TestBed } from '@angular/core/testing';

import { InteractService } from './interact.service';

describe('InteractService', () => {
  beforeEach(() => TestBed.configureTestingModule({}));

  it('should be created', () => {
    const service: InteractService = TestBed.inject(InteractService);
    expect(service).toBeTruthy();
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
