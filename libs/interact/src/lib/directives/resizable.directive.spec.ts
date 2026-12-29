import { Component, ElementRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import interact from 'interactjs';
import { Subject } from 'rxjs';
import { provideInteract } from '../provide-interact';
import { ResizeBox, TftResizeEvent } from '../models';
import { AccountForScaleDirective } from './account-for-scale.directive';
import { AutoScrollDirective } from './auto-scroll.directive';
import { DraggableDirective } from './draggable.directive';
import { ResizableDirective } from './resizable.directive';

@Component({
  imports: [ResizableDirective, AccountForScaleDirective],
  template: `<div tftAccountForScale [scale]="scale()">
    <div
      tftResizable
      style="left: 40px; top: 30px; font-size: 2px"
      [width]="width()"
      [height]="height()"
      [enableResizeDefault]="applyResize()"
      [rotation]="rotation()"
      [ancestorRotation]="ancestorRotation()"
      [resizeStep]="step()"
      [canResizeTo]="canResizeTo()"
      [resizeConfig]="resizeConfig()"
    ></div>
  </div>`,
})
class TestHostComponent {
  readonly scale = signal(1);
  readonly width = signal<number | undefined>(undefined);
  readonly height = signal<number | undefined>(undefined);
  readonly applyResize = signal(true);
  readonly rotation = signal(0);
  readonly ancestorRotation = signal<number | undefined>(0);
  readonly step = signal<number | undefined>(undefined);
  readonly canResizeTo = signal<((box: ResizeBox) => boolean) | undefined>(
    undefined
  );
  readonly resizeConfig = signal<object | boolean | undefined>(undefined);
}

@Component({
  imports: [DraggableDirective, ResizableDirective],
  template: `<div tftDraggable tftResizable [x]="100" [y]="50"></div>`,
})
class DraggableHostComponent {}

class FakeAutoScroll {
  readonly scrollDeltaObserver = new Subject<{
    scrollLeft: number;
    scrollTop: number;
  }>();
  readonly el = new ElementRef(document.createElement('div'));
  readonly autoScrollConfig = () => ({ enabled: true });
}

@Component({
  imports: [ResizableDirective],
  providers: [{ provide: AutoScrollDirective, useClass: FakeAutoScroll }],
  template: `<div>
    <div
      tftResizable
      style="left: 40px; top: 30px"
      [enableResizeDefault]="applyResize()"
      [rotation]="rotation()"
      [ancestorRotation]="ancestorRotation()"
      [resizeStep]="step()"
      [canResizeTo]="canResizeTo()"
    ></div>
  </div>`,
})
class AutoScrollHostComponent {
  readonly applyResize = signal(true);
  readonly rotation = signal(0);
  readonly ancestorRotation = signal(0);
  readonly step = signal<number | undefined>(undefined);
  readonly canResizeTo = signal<((box: ResizeBox) => boolean) | undefined>(
    undefined
  );
}

type Edges = Partial<Record<'left' | 'right' | 'top' | 'bottom', boolean>>;

describe('ResizableDirective', () => {
  let fixture: ComponentFixture<unknown>;
  let directive: ResizableDirective;
  let element: HTMLElement;
  let events: Record<'start' | 'move' | 'end', TftResizeEvent | undefined>;

  // jsdom has no layout, so the element's layout size is given here, in px
  let layout: { width: string; height: string };
  const mockSize = (width: number, height: number) => {
    layout = { width: `${width}px`, height: `${height}px` };
  };

  function mockComputedStyle() {
    const real = window.getComputedStyle.bind(window);
    jest.spyOn(window, 'getComputedStyle').mockImplementation((target) => {
      const style = real(target);
      if (target === element) {
        Object.defineProperties(style, {
          width: { value: layout.width },
          height: { value: layout.height },
        });
      }
      return style;
    });
  }

  // The upright box around the element as drawn, which differs from its size when turned or scaled
  const mockBounds = (width: number, height: number) => {
    element.getBoundingClientRect = () => ({ width, height } as DOMRect);
  };

  afterEach(() => jest.restoreAllMocks());

  async function create<T>(host: new () => T): Promise<T> {
    const created = TestBed.createComponent(host);
    fixture = created;
    await created.whenStable();
    const debugElement = created.debugElement.query(
      By.directive(ResizableDirective)
    );
    directive = debugElement.injector.get(ResizableDirective);
    element = debugElement.nativeElement;
    mockSize(200, 100);
    mockComputedStyle();
    events = { start: undefined, move: undefined, end: undefined };
    directive.resizeStart.subscribe((e) => (events.start = e));
    directive.resizeMove.subscribe((e) => (events.move = e));
    directive.resizeEnd.subscribe((e) => (events.end = e));
    return created.componentInstance;
  }

  const fire = (
    type: string,
    edges: Edges,
    deltaRect = {},
    delta = { x: 0, y: 0 }
  ) =>
    directive.interactable.fire({
      type,
      edges,
      delta,
      deltaRect: { left: 0, top: 0, width: 0, height: 0, ...deltaRect },
    } as never);

  function resize(edges: Edges, deltaRect: object) {
    fire('resizestart', edges);
    fire('resizemove', edges, deltaRect);
    fire('resizeend', edges);
  }

  const styles = () => {
    const { left, top, width, height } = element.style;
    return { left, top, width, height };
  };

  it('should create an instance on a host element', async () => {
    await create(TestHostComponent);

    expect(directive).toBeTruthy();
  });

  describe.each([1, 2])('at scale %i', (scale) => {
    async function createScaled() {
      const host = await create(TestHostComponent);
      host.scale.set(scale);
      await fixture.whenStable();
    }

    it('widens from the right without moving the box', async () => {
      await createScaled();

      resize({ right: true }, { width: 10 * scale });

      expect(styles()).toMatchObject({ width: '210px', height: '100px' });
      // still the inline values it was authored with: nothing wrote them
      expect(events.end.position).toEqual({ x: 40, y: 30 });
    });

    it.each([
      {
        edge: 'left',
        deltaRect: { left: -10, width: 10 },
        expected: { left: '30px', top: '30px', width: '210px' },
      },
      {
        edge: 'top',
        deltaRect: { top: -10, height: 10 },
        expected: { left: '40px', top: '20px', height: '110px' },
      },
    ])(
      'moves and grows the box from the $edge',
      async ({ edge, deltaRect, expected }) => {
        await createScaled();
        const scaled = Object.fromEntries(
          Object.entries(deltaRect).map(([k, v]) => [k, v * scale])
        );

        resize({ [edge]: true }, scaled);

        expect(styles()).toMatchObject(expected);
      }
    );
  });

  describe('position of a box positioned by CSS', () => {
    it('does not jump when resized from the left and top', async () => {
      await create(TestHostComponent);

      resize(
        { left: true, top: true },
        { left: -10, top: -5, width: 10, height: 5 }
      );

      expect(styles()).toMatchObject({ left: '30px', top: '25px' });
      expect(events.end.position).toEqual({ x: 30, y: 25 });
    });

    it('is not written when resized from the right and bottom', async () => {
      await create(TestHostComponent);
      const write = jest.spyOn(directive['interactService'], 'updatePosition');

      resize({ right: true, bottom: true }, { width: 10, height: 5 });

      expect(write).not.toHaveBeenCalled();
    });

    it('is read in em when that is the css unit', async () => {
      TestBed.configureTestingModule({
        providers: [provideInteract({ cssDimensionUnit: 'em' })],
      });
      await create(TestHostComponent);

      // font-size is 2px, so 40px is 20em
      fire('resizestart', { left: true });

      expect(events.start.position).toEqual({ x: 20, y: 15 });
    });
  });

  it('starts from the position of a draggable', async () => {
    await create(DraggableHostComponent);
    element.style.left = '999px';

    resize({ left: true }, { left: -10, width: 10 });

    expect(styles()).toMatchObject({ left: '90px', top: '50px' });
  });

  it('measures instead of using a position written to a drag preview', async () => {
    await create(DraggableHostComponent);
    const draggable = fixture.debugElement
      .query(By.directive(DraggableDirective))
      .injector.get(DraggableDirective);
    const preview = document.createElement('div');
    directive['interactService'].updatePosition(
      draggable.interactableId,
      'DEFAULT',
      { x: 500, y: 500 },
      preview
    );
    element.style.left = '40px';

    fire('resizestart', { left: true });

    expect(events.start.position.x).toBe(40);
  });

  describe('reported size', () => {
    it('includes the border, which clientWidth leaves out', async () => {
      await create(TestHostComponent);
      Object.defineProperty(element, 'clientWidth', { value: 196 });

      resize({ right: true }, { width: 10 });

      expect(events.end.size).toEqual({ width: 210, height: 100 });
    });

    it('is not rounded', async () => {
      await create(TestHostComponent);
      mockSize(200.4, 100.6);

      resize(
        { left: true, top: true },
        { left: -0.25, top: -0.5, width: 0.25, height: 0.5 }
      );

      expect(events.end.size).toEqual({ width: 200.65, height: 101.1 });
      expect(events.end.position).toEqual({ x: 39.75, y: 29.5 });
    });

    it('starts from the inputs rather than the measured box', async () => {
      const host = await create(TestHostComponent);
      host.width.set(120.5);
      host.height.set(60);
      await fixture.whenStable();
      // what layout makes of 120.5
      mockSize(120.484375, 60);

      fire('resizestart', { right: true });

      expect(events.start.size).toEqual({ width: 120.5, height: 60 });
    });
  });

  it('reports the start box, each move and then the last applied box', async () => {
    await create(TestHostComponent);
    const edges = { left: true };

    fire('resizestart', edges);
    fire('resizemove', edges, { left: -10, width: 10 });
    const first = events.move;
    fire('resizemove', edges, { left: -5, width: 5 });
    fire('resizeend', edges);

    expect(events.start).toMatchObject({
      size: { width: 200, height: 100 },
      position: { x: 40, y: 30 },
    });
    expect(first).toMatchObject({
      size: { width: 210, height: 100 },
      position: { x: 30, y: 30 },
    });
    expect(events.end).toMatchObject({
      size: { width: 215, height: 100 },
      position: { x: 25, y: 30 },
    });
  });

  it('measures size and position when the app applies the resize', async () => {
    const host = await create(TestHostComponent);
    host.scale.set(2);
    host.applyResize.set(false);
    await fixture.whenStable();
    Object.defineProperty(element, 'clientWidth', { value: 300 });
    Object.defineProperty(element, 'clientHeight', { value: 150 });

    fire('resizestart', { left: true });
    element.style.left = '12px';
    fire('resizemove', { left: true }, { left: -10, width: 10 });

    expect(events.move.size).toEqual({ width: 150, height: 75 });
    expect(events.move.position).toEqual({ x: 12, y: 30 });
    expect(element.style.width).not.toBe('210px');
  });

  it.each([
    { scale: 1, maxWidth: 200 },
    { scale: 2, maxWidth: 200 },
  ])(
    'starts from the drawn size when CSS limits it, at scale $scale',
    async ({ scale, maxWidth }) => {
      const host = await create(TestHostComponent);
      host.scale.set(scale);
      host.width.set(300);
      host.height.set(100);
      await fixture.whenStable();
      mockSize(maxWidth, 100);

      resize({ right: true }, { width: -10 * scale });

      expect(styles()).toMatchObject({ width: '190px', height: '100px' });
    }
  );

  it('compares with the drawn size in em when that is the css unit', async () => {
    TestBed.configureTestingModule({
      providers: [provideInteract({ cssDimensionUnit: 'em' })],
    });
    const host = await create(TestHostComponent);
    // tftApplyScale makes the font size the scale
    host.scale.set(2);
    host.width.set(150);
    host.height.set(50);
    await fixture.whenStable();

    // font-size is 2px, so the drawn 200 x 100px is 100 x 50em
    fire('resizestart', { right: true });

    expect(events.start.size).toEqual({ width: 100, height: 50 });
  });

  it('leaves the box alone while auto scrolling when the app applies the resize', async () => {
    const host = await create(AutoScrollHostComponent);
    const canResizeTo = jest.fn(() => true);
    host.applyResize.set(false);
    host.canResizeTo.set(canResizeTo);
    await fixture.whenStable();
    const before = styles();
    const scroll = directive.auto_scroll_dir
      .scrollDeltaObserver as unknown as Subject<object>;

    fire('resizestart', { right: true });
    scroll.next({ scrollLeft: 10, scrollTop: 0 });
    fire('resizeend', { right: true });

    expect(styles()).toEqual(before);
    expect(canResizeTo).not.toHaveBeenCalled();
  });

  it('updates the box while auto scrolling', async () => {
    await create(AutoScrollHostComponent);
    const scroll = directive.auto_scroll_dir
      .scrollDeltaObserver as unknown as Subject<object>;
    const edges = { left: true, bottom: true };

    fire('resizestart', edges);
    scroll.next({ scrollLeft: -10, scrollTop: 20 });
    fire('resizeend', edges);

    expect(styles()).toEqual({
      left: '30px',
      top: '30px',
      width: '210px',
      height: '120px',
    });
    expect(events.end).toMatchObject({
      size: { width: 210, height: 120 },
      position: { x: 30, y: 30 },
    });
  });

  describe('rotated', () => {
    // Nothing like the pointer movement, so that using it shows
    const DELTA_RECT = { left: 111, top: 222, width: 333, height: 444 };

    const move = (edges: Edges, x: number, y: number) =>
      fire('resizemove', edges, DELTA_RECT, { x, y });

    function expectBox(x: number, y: number, width: number, height: number) {
      const { left, top, width: w, height: h } = element.style;
      expect(parseFloat(w)).toBeCloseTo(width, 3);
      expect(parseFloat(h)).toBeCloseTo(height, 3);
      // unwritten until the box moves, in which case it is still the authored value
      expect(parseFloat(left)).toBeCloseTo(x, 3);
      expect(parseFloat(top)).toBeCloseTo(y, 3);
    }

    async function createRotated(rotation: number) {
      const host = await create(TestHostComponent);
      host.rotation.set(rotation);
      await fixture.whenStable();
      return host;
    }

    // The box starts at 40, 30 and is 200 x 100
    it.each([
      { rotation: 90, x: 0, y: 20, left: 30, top: 40 },
      { rotation: 180, x: -20, y: 0, left: 20, top: 30 },
      { rotation: 45, x: 14.142136, y: 14.142136, left: 37.0711, top: 37.0711 },
    ])(
      'widens from the right at $rotation degrees',
      async ({ rotation, x, y, left, top }) => {
        await createRotated(rotation);
        const edges = { right: true };

        fire('resizestart', edges);
        move(edges, x, y);
        fire('resizeend', edges);

        expectBox(left, top, 220, 100);
        expect(events.end.size.width).toBeCloseTo(220, 3);
        expect(events.end.size.height).toBe(100);
        expect(events.end.position.x).toBeCloseTo(left, 3);
        expect(events.end.position.y).toBeCloseTo(top, 3);
      }
    );

    it.each([
      {
        handle: 'left',
        edges: { left: true },
        delta: [0, -20],
        box: [30, 20, 220, 100],
      },
      {
        handle: 'top',
        edges: { top: true },
        delta: [20, 0],
        box: [50, 20, 200, 120],
      },
      {
        handle: 'bottom right corner',
        edges: { bottom: true, right: true },
        delta: [-5, 20],
        box: [27.5, 37.5, 220, 105],
      },
    ])(
      'resizes from the $handle at 90 degrees',
      async ({ edges, delta: [dx, dy], box: [x, y, width, height] }) => {
        await createRotated(90);

        fire('resizestart', edges);
        move(edges, dx, dy);

        expectBox(x, y, width, height);
      }
    );

    it('divides the movement by the scale', async () => {
      const host = await createRotated(90);
      host.scale.set(2);
      await fixture.whenStable();

      fire('resizestart', { right: true });
      move({ right: true }, 0, 40);

      expectBox(30, 40, 220, 100);
    });

    it('returns exactly to the start after many moves back and forth', async () => {
      await createRotated(37);
      const edges = { left: true, bottom: true };
      const moves = Array.from({ length: 100 }, (_, i) => [
        (i % 7) - 3.3,
        (i % 5) - 1.7,
      ]);

      fire('resizestart', edges);
      for (const [x, y] of moves) move(edges, x, y);
      for (const [x, y] of moves) move(edges, -x, -y);
      fire('resizeend', edges);

      const { size, position } = events.end;
      expect(size.width).toBeCloseTo(200, 6);
      expect(size.height).toBeCloseTo(100, 6);
      expect(position.x).toBeCloseTo(40, 6);
      expect(position.y).toBeCloseTo(30, 6);
    });

    it('follows the pointer back after it went past zero width', async () => {
      await createRotated(180);
      const edges = { right: true };

      fire('resizestart', edges);
      move(edges, 250, 0);
      expect(events.move.size.width).toBe(0);
      move(edges, -100, 0);

      // 200 - 250 + 100, not 0 + 100
      expect(events.move.size.width).toBeCloseTo(50);
    });

    it('keeps the rotation it started with for the whole resize', async () => {
      const host = await createRotated(90);
      const edges = { right: true };

      fire('resizestart', edges);
      host.rotation.set(0);
      await fixture.whenStable();
      move(edges, 0, 20);

      expectBox(30, 40, 220, 100);

      fire('resizeend', edges);
      mockSize(220, 100);
      fire('resizestart', edges);
      fire('resizemove', edges, { width: 5 }, { x: 0, y: 20 });

      expectBox(30, 40, 225, 100);
    });

    it('treats a full turn as no rotation', async () => {
      await createRotated(360);
      const edges = { right: true };

      fire('resizestart', edges);
      fire('resizemove', edges, { width: 10 }, { x: 0, y: 50 });

      expectBox(40, 30, 210, 100);
    });

    it('applies nothing when the app applies the resize', async () => {
      const host = await createRotated(90);
      host.applyResize.set(false);
      await fixture.whenStable();

      fire('resizestart', { right: true });
      move({ right: true }, 0, 20);

      expect(element.style.width).not.toBe('220px');
      expect(element.style.left).toBe('40px');
    });

    it('follows auto scrolling', async () => {
      const host = await create(AutoScrollHostComponent);
      host.rotation.set(90);
      await fixture.whenStable();
      const scroll = directive.auto_scroll_dir
        .scrollDeltaObserver as unknown as Subject<object>;

      fire('resizestart', { right: true });
      scroll.next({ scrollLeft: 0, scrollTop: 20 });
      fire('resizeend', { right: true });

      expectBox(30, 40, 220, 100);
      expect(events.end.size.width).toBeCloseTo(220);
    });
  });

  describe('inside a rotated ancestor', () => {
    const DELTA_RECT = { left: 111, top: 222, width: 333, height: 444 };

    const move = (edges: Edges, x: number, y: number) =>
      fire('resizemove', edges, DELTA_RECT, { x, y });

    const scroller = () =>
      directive.auto_scroll_dir
        .scrollDeltaObserver as unknown as Subject<object>;

    async function createTurned(
      ancestorRotation: number | undefined,
      { rotation = 0, scale = 1 } = {}
    ) {
      const host = await create(TestHostComponent);
      host.ancestorRotation.set(ancestorRotation);
      host.rotation.set(rotation);
      host.scale.set(scale);
      await fixture.whenStable();
      return host;
    }

    function expectStyles(...expected: number[]) {
      const { left, top, width, height } = element.style;
      [left, top, width, height].forEach((value, i) =>
        expect(parseFloat(value)).toBeCloseTo(expected[i], 3)
      );
    }

    /** A movement of `length` px out of an edge of the element, on the screen's axes */
    function outward(edge: string, degrees: number, length: number) {
      const angles = { right: 0, bottom: 90, left: 180, top: 270 };
      const radians = ((degrees + angles[edge]) * Math.PI) / 180;
      return [length * Math.cos(radians), length * Math.sin(radians)] as const;
    }

    // The box starts at 40, 30 and is 200 x 100; 40px at scale 2 is 20 units
    describe.each([90, 45])('turned %i degrees', (angle) => {
      it.each([
        { edge: 'right', box: [40, 30, 220, 100] },
        { edge: 'left', box: [20, 30, 220, 100] },
        { edge: 'bottom', box: [40, 30, 200, 120] },
        { edge: 'top', box: [40, 10, 200, 120] },
      ])(
        'grows from the $edge and keeps the opposite edge in the ancestor frame',
        async ({ edge, box: [x, y, width, height] }) => {
          await createTurned(angle, { scale: 2 });
          const edges = { [edge]: true };

          fire('resizestart', edges);
          move(edges, ...outward(edge, angle, 40));
          fire('resizeend', edges);

          expectStyles(x, y, width, height);
          expect(events.end.size.width).toBeCloseTo(width, 3);
          expect(events.end.size.height).toBeCloseTo(height, 3);
          expect(events.end.position.x).toBeCloseTo(x, 3);
          expect(events.end.position.y).toBeCloseTo(y, 3);
        }
      );

      it('starts a second pull from the size the first one left', async () => {
        await createTurned(angle, { scale: 2 });
        const edges = { right: true };
        // the upright box around the turned element, which is not its size
        mockBounds(424, 424);

        fire('resizestart', edges);
        expect(events.start.size).toEqual({ width: 200, height: 100 });
        move(edges, ...outward('right', angle, 40));
        fire('resizeend', edges);
        mockSize(220, 100);
        fire('resizestart', edges);
        move(edges, ...outward('right', angle, 40));

        expectStyles(40, 30, 240, 100);
      });
    });

    it('follows auto scrolling', async () => {
      const host = await create(AutoScrollHostComponent);
      host.ancestorRotation.set(90);
      await fixture.whenStable();

      fire('resizestart', { right: true });
      scroller().next({ scrollLeft: 0, scrollTop: 20 });

      expectStyles(40, 30, 220, 100);
    });

    it('snaps to the step and asks canResizeTo about an unturned box', async () => {
      const host = await createTurned(90);
      const asked: ResizeBox[] = [];
      host.step.set(25);
      host.canResizeTo.set(
        (box) => (asked.push(box), box.x + box.width <= 270)
      );
      await fixture.whenStable();

      fire('resizestart', { right: true });
      move({ right: true }, 0, 90);

      expectStyles(40, 30, 225, 100);
      expect(asked[asked.length - 1]).toMatchObject({
        x: 40,
        y: 30,
        rotation: 0,
      });
    });

    // The movement turns by the sum, the box stays anchored by `rotation` alone
    it.each([
      { ancestorRotation: 45, x: 0, y: 20 },
      { ancestorRotation: -45, x: 20, y: 0 },
    ])(
      'adds $ancestorRotation degrees to a rotation of 45',
      async ({ ancestorRotation, x, y }) => {
        const host = await createTurned(ancestorRotation, { rotation: 45 });
        const asked: ResizeBox[] = [];
        host.canResizeTo.set((box) => !!asked.push(box));
        await fixture.whenStable();

        fire('resizestart', { right: true });
        move({ right: true }, x, y);

        expectStyles(37.0711, 37.0711, 220, 100);
        expect(asked[asked.length - 1].rotation).toBe(45);
      }
    );

    it.each([360, -360, undefined])(
      'treats %s as unturned',
      async (ancestorRotation) => {
        await createTurned(ancestorRotation);

        fire('resizestart', { right: true });
        fire('resizemove', { right: true }, { width: 10 }, { x: 0, y: 50 });

        expectStyles(40, 30, 210, 100);
      }
    );

    it('accepts angles set as static attributes, which arrive as strings', async () => {
      const host = await createTurned('30' as never);
      host.rotation.set('60' as never);
      await fixture.whenStable();

      fire('resizestart', { right: true });
      move({ right: true }, 0, 20);
      fire('resizeend', { right: true });

      expect(events.end.size.width).toBeCloseTo(220, 3);
    });

    it('keeps the angle it started with for the whole resize', async () => {
      const host = await createTurned(90);

      fire('resizestart', { right: true });
      host.ancestorRotation.set(0);
      await fixture.whenStable();
      move({ right: true }, 0, 20);

      expectStyles(40, 30, 220, 100);
    });

    it('works in em', async () => {
      TestBed.configureTestingModule({
        providers: [provideInteract({ cssDimensionUnit: 'em' })],
      });
      // font-size is 2px, so the 200 x 100px box at 40px, 30px is 100 x 50em at 20, 15
      await createTurned(90, { scale: 2 });

      fire('resizestart', { right: true });
      move({ right: true }, 0, 40);
      fire('resizeend', { right: true });

      expect(events.end.size.width).toBeCloseTo(120);
      expect(events.end.size.height).toBe(50);
      expect(events.end.position).toEqual({ x: 20, y: 15 });
    });

    it('switches modifiers off and restores them', async () => {
      const host = await create(TestHostComponent);
      const modifiers = [interact.modifiers.restrictSize({ max: 'parent' })];
      const options = () =>
        directive.interactable.options.resize as { modifiers?: unknown[] };
      const set = async (angle: number) => {
        host.ancestorRotation.set(angle);
        await fixture.whenStable();
      };
      host.resizeConfig.set({ modifiers });

      await set(90);
      expect(options().modifiers).toEqual([]);

      await set(0);
      expect(options().modifiers).toEqual(modifiers);
    });
  });

  describe('when the computed size is auto', () => {
    it('starts from the bounds without the scale', async () => {
      const host = await create(TestHostComponent);
      host.scale.set(2);
      await fixture.whenStable();
      layout = { width: 'auto', height: 'auto' };
      mockBounds(400, 200);

      fire('resizestart', { right: true });

      expect(events.start.size).toEqual({ width: 200, height: 100 });
    });
  });

  describe('constraints', () => {
    // Nothing like the pointer movement, so that using it for a rotated box shows
    const DELTA_RECT = { left: 111, top: 222, width: 333, height: 444 };

    // The box starts at 40, 30 and is 200 x 100. Both kinds of movement are along the screen's axes
    const moveFlat = (edges: Edges, deltaRect: object) =>
      fire('resizemove', edges, deltaRect);
    const moveRotated = (edges: Edges, x: number, y: number) =>
      fire('resizemove', edges, DELTA_RECT, { x, y });

    interface Options {
      rotation?: number;
      scale?: number;
      step?: number;
      canResizeTo?: (box: ResizeBox) => boolean;
      resizeConfig?: object;
    }

    async function createConstrained({
      rotation = 0,
      scale = 1,
      step,
      canResizeTo,
      resizeConfig,
    }: Options) {
      const host = await create(TestHostComponent);
      host.rotation.set(rotation);
      host.scale.set(scale);
      host.step.set(step);
      host.canResizeTo.set(canResizeTo);
      host.resizeConfig.set(resizeConfig);
      await fixture.whenStable();
    }

    const box = () => {
      const { size, position } = events.move;
      return [position.x, position.y, size.width, size.height];
    };

    function expectBox(expected: number[]) {
      box().forEach((value, i) => expect(value).toBeCloseTo(expected[i], 1));
      const { left, top, width, height } = element.style;
      // the position stays as authored until the box moves
      [left, top, width, height].forEach((value, i) =>
        expect(parseFloat(value)).toBeCloseTo(expected[i], 1)
      );
    }

    /** An area from 0, 0 that the unrotated box may not leave */
    const inArea =
      (right: number, bottom: number) =>
      ({ x, y, width, height }: ResizeBox) =>
        x >= 0 && y >= 0 && x + width <= right && y + height <= bottom;

    describe.each([1, 2])('a step at scale %i', (scale) => {
      it.each([
        { edge: 'right', dx: 23, expected: [40, 30, 225, 100] },
        { edge: 'left', dx: -23, expected: [15, 30, 225, 100] },
      ])(
        'snaps the width in unscaled units from the $edge',
        async ({ edge, dx, expected }) => {
          await createConstrained({ scale, step: 5 });
          const edges = { [edge]: true };

          fire('resizestart', edges);
          moveFlat(edges, {
            left: edge === 'left' ? dx * scale : 0,
            width: 23 * scale,
          });

          expectBox(expected);
        }
      );

      it.each([
        { edge: 'right', dx: 23, expected: [15, 55, 225, 100] },
        { edge: 'left', dx: -23, expected: [15, 5, 225, 100] },
      ])(
        'snaps the width of a turned box from the $edge',
        async ({ edge, dx, expected }) => {
          await createConstrained({ rotation: 90, scale, step: 5 });
          const edges = { [edge]: true };
          // at 90 degrees the box's x axis points down the screen
          const sign = edge === 'right' ? 1 : -1;

          fire('resizestart', edges);
          moveRotated(edges, 0, dx * scale);

          const [, , width, height] = expected;
          expect(events.move.size.width).toBeCloseTo(width);
          expect(events.move.size.height).toBe(height);
          // the middle of the opposite edge stays at 140, -20 or 140, 180
          expect(events.move.position.x + width / 2).toBeCloseTo(140);
          expect(
            events.move.position.y + height / 2 - sign * (width / 2)
          ).toBeCloseTo(80 - sign * 100);
        }
      );
    });

    it('does not snap the dimension that is not dragged', async () => {
      await createConstrained({ step: 30 });

      fire('resizestart', { right: true });
      moveFlat({ right: true }, { width: 23 });

      expectBox([40, 30, 210, 100]);
    });

    it('applies the box it asked about', async () => {
      const asked: ResizeBox[] = [];
      await createConstrained({
        rotation: 30,
        step: 5,
        canResizeTo: (proposed) => !!asked.push(proposed),
      });

      fire('resizestart', { right: true });
      moveRotated({ right: true }, 20, 12);

      const { x, y, width, height, rotation } = asked[asked.length - 1];
      expect(rotation).toBe(30);
      expectBox([x, y, width, height]);
    });

    it.each([
      // half the upright width of each shape turned 30 degrees
      {
        shape: 'rectangle',
        reach: (a: number, b: number) =>
          a * Math.cos(Math.PI / 6) + b * Math.sin(Math.PI / 6),
      },
      {
        shape: 'ellipse',
        reach: (a: number, b: number) =>
          Math.hypot(a * Math.cos(Math.PI / 6), b * Math.sin(Math.PI / 6)),
      },
    ])('stops a turned $shape at the edge of an area', async ({ reach }) => {
      const right = ({ x, width, height }: ResizeBox) =>
        x + width / 2 + reach(width / 2, height / 2);
      await createConstrained({
        rotation: 30,
        canResizeTo: (proposed) => right(proposed) <= 300,
      });

      fire('resizestart', { right: true });
      moveRotated({ right: true }, 500, 0);

      const { size, position } = events.move;
      expect(size.width).toBeGreaterThan(200);
      expect(size.height).toBe(100);
      expect(right({ ...position, ...size, rotation: 30 })).toBeCloseTo(300, 1);
    });

    it('gives the last step inside a limit', async () => {
      await createConstrained({ step: 40, canResizeTo: inArea(335, 500) });

      fire('resizestart', { right: true });
      moveFlat({ right: true }, { width: 500 });

      expectBox([40, 30, 280, 100]);
    });

    it.each([
      { edge: 'right', sign: 1, expected: [40, 30, 260, 100] },
      { edge: 'left', sign: -1, expected: [0, 30, 240, 100] },
    ])(
      're-tracks a pointer coming back from past a limit on the $edge',
      async ({ edge, sign, expected }) => {
        await createConstrained({ canResizeTo: inArea(300, 500) });
        const edges = { [edge]: true };
        const by = (width: number) => ({
          left: sign < 0 ? -width : 0,
          width,
        });

        fire('resizestart', edges);
        moveFlat(edges, by(100));
        expectBox(expected);
        moveFlat(edges, by(-70));

        // 200 + 100 - 70, not the limit - 70
        expectBox([sign < 0 ? 10 : 40, 30, 230, 100]);
      }
    );

    it('re-tracks a turned box after a limit', async () => {
      await createConstrained({
        rotation: 180,
        canResizeTo: ({ width }) => width <= 250,
      });
      const edges = { right: true };

      fire('resizestart', edges);
      moveRotated(edges, -100, 0);
      expect(events.move.size.width).toBeCloseTo(250, 1);
      moveRotated(edges, 70, 0);

      expect(events.move.size.width).toBeCloseTo(230);
    });

    it('lets a corner slide along a wall', async () => {
      await createConstrained({ canResizeTo: inArea(300, 500) });
      const edges = { right: true, bottom: true };

      fire('resizestart', edges);
      moveFlat(edges, { width: 100, height: 20 });
      moveFlat(edges, { width: 10, height: 30 });

      expectBox([40, 30, 260, 150]);
    });

    it('keeps the size of a box that fails at the start until a size passes', async () => {
      await createConstrained({ canResizeTo: inArea(200, 500) });
      const edges = { right: true };

      fire('resizestart', edges);
      moveFlat(edges, { width: -20 });
      expect(box()).toEqual([40, 30, 200, 100]);
      moveFlat(edges, { width: -30 });

      expectBox([40, 30, 150, 100]);
    });

    it('snaps what the interactjs modifiers let through', async () => {
      await createConstrained({
        step: 5,
        resizeConfig: {
          modifiers: [interact.modifiers.restrictSize({ max: 'parent' })],
        },
      });
      const edges = { right: true };

      fire('resizestart', edges);
      // the pointer went further, but this is all the modifiers allow
      fire('resizemove', edges, { width: 13 }, { x: 90, y: 0 });

      expectBox([40, 30, 215, 100]);
    });

    // The deltaRect of interactjs's aspectRatio: the linked edge moves too but is not in `edges`
    it.each([
      {
        edge: 'right',
        deltaRect: { width: 200, height: 100 },
        expected: [40, 30, 260, 130],
      },
      {
        edge: 'bottom',
        deltaRect: { width: 200, height: 100 },
        expected: [40, 30, 260, 130],
      },
      {
        edge: 'left',
        deltaRect: { left: -200, top: -100, width: 200, height: 100 },
        expected: [0, 10, 240, 120],
      },
      {
        edge: 'top',
        deltaRect: { left: -200, top: -100, width: 200, height: 100 },
        expected: [0, 10, 240, 120],
      },
    ])(
      'keeps the ratio of linked dimensions at a wall from the $edge',
      async ({ edge, deltaRect, expected }) => {
        await createConstrained({ canResizeTo: inArea(300, 500) });
        const edges = { [edge]: true };

        fire('resizestart', edges);
        moveFlat(edges, deltaRect);

        expectBox(expected);
      }
    );

    it('keeps the link when the pointer comes back to the start size', async () => {
      await createConstrained({ canResizeTo: inArea(500, 500) });
      const edges = { right: true };

      fire('resizestart', edges);
      moveFlat(edges, { width: 20, height: 20 });
      moveFlat(edges, { width: -20, height: -20 });

      expectBox([40, 30, 200, 100]);
    });

    it('keeps the linked side when the step leaves the start size', async () => {
      await createConstrained({ step: 30 });
      const edges = { left: true };
      const expectAnchored = () => {
        const { size, position } = events.move;
        expect(position.x + size.width).toBeCloseTo(240);
        expect(position.y + size.height).toBeCloseTo(130);
      };

      fire('resizestart', edges);
      moveFlat(edges, { left: -20, top: -20, width: 20, height: 20 });
      expectAnchored();
      moveFlat(edges, { left: 20, top: 20, width: -20, height: -20 });

      expectAnchored();
      expect(events.move.size).toEqual({ width: 210, height: 105 });
    });

    it('takes up the ratio after a first move without a change', async () => {
      await createConstrained({ step: 30 });
      const edges = { right: true };

      fire('resizestart', edges);
      moveFlat(edges, {});
      moveFlat(edges, { width: 6, height: 3 });

      expectBox([40, 30, 210, 105]);
    });

    it('does not carry the link into the next resize', async () => {
      const host = await create(TestHostComponent);
      host.canResizeTo.set(inArea(500, 500));
      await fixture.whenStable();
      const edges = { right: true };
      fire('resizestart', edges);
      moveFlat(edges, { width: 20, height: 20 });
      fire('resizeend', edges);
      mockSize(220, 120);

      host.step.set(25);
      await fixture.whenStable();
      fire('resizestart', edges);
      moveFlat(edges, { width: 10 });

      expectBox([40, 30, 225, 120]);
    });

    it('steps the dragged one of linked dimensions', async () => {
      await createConstrained({ step: 30 });
      const edges = { right: true };

      fire('resizestart', edges);
      moveFlat(edges, { width: 20, height: 10 });

      expectBox([40, 30, 210, 105]);
    });

    it.each([0, 90])(
      'constrains auto scrolling at %i degrees',
      async (rotation) => {
        const host = await create(AutoScrollHostComponent);
        host.rotation.set(rotation);
        host.step.set(5);
        host.canResizeTo.set(({ width }) => width <= 220);
        await fixture.whenStable();
        const scroll = directive.auto_scroll_dir
          .scrollDeltaObserver as unknown as Subject<object>;
        const along = (by: number) =>
          scroll.next(
            rotation
              ? { scrollLeft: 0, scrollTop: by }
              : { scrollLeft: by, scrollTop: 0 }
          );

        fire('resizestart', { right: true });
        along(13);
        expect(parseFloat(element.style.width)).toBeCloseTo(215);
        along(50);
        expect(parseFloat(element.style.width)).toBeCloseTo(220);
        along(-55);
        fire('resizeend', { right: true });

        expect(events.end.size.width).toBeCloseTo(210);
      }
    );

    it('leaves the box alone when neither is set', async () => {
      await createConstrained({});
      const edges = { right: true };

      fire('resizestart', edges);
      // a linked change and a fraction, which the constrained path would rebuild
      moveFlat(edges, { width: 0.1, height: 0.2, top: -0.2 });

      expect(box()).toEqual([40, 29.8, 200.1, 100.2]);
    });

    it('reports the constrained box when the resize ends', async () => {
      await createConstrained({ canResizeTo: inArea(300, 500) });
      const edges = { right: true };

      fire('resizestart', edges);
      moveFlat(edges, { width: 500 });
      fire('resizeend', edges);

      expect(events.end.size).toEqual(events.move.size);
      expect(events.end.size.width).toBeCloseTo(260, 1);
    });
  });

  describe('interactjs modifiers', () => {
    const modifiers = [interact.modifiers.restrictSize({ max: 'parent' })];
    const options = () =>
      directive.interactable.options.resize as unknown as {
        modifiers: unknown[];
        restrictEdges?: { enabled: boolean };
      };

    let host: TestHostComponent;
    async function set(rotation: number, resizeConfig?: object | boolean) {
      host.rotation.set(rotation);
      host.resizeConfig.set(resizeConfig);
      await fixture.whenStable();
    }

    beforeEach(async () => {
      host = await create(TestHostComponent);
    });

    it('are dropped while rotated and restored afterwards', async () => {
      const config = { modifiers };
      await set(0, config);
      expect(options().modifiers).toEqual(modifiers);

      await set(90, config);
      expect(options().modifiers).toEqual([]);

      await set(0, config);
      expect(options().modifiers).toEqual(modifiers);
    });

    it('are not left behind when the config no longer has any', async () => {
      await set(0, { modifiers });

      await set(0, { edges: { right: true } });

      expect(options().modifiers).toEqual([]);
    });

    it.each([undefined, true])(
      'handles a %s config while rotating',
      async (config) => {
        await set(90, config);
        await set(0, config);

        expect(options().modifiers).toEqual([]);
      }
    );

    it('given as resize options of their own are disabled while rotated', async () => {
      const config = { restrictEdges: { outer: 'parent' } };
      await set(0, config);
      expect(options().restrictEdges.enabled).toBe(true);

      await set(90, config);
      expect(options().restrictEdges.enabled).toBe(false);

      await set(0, config);
      expect(options().restrictEdges.enabled).toBe(true);
    });
  });

  it('gets no modifiers when rotated from the start', async () => {
    @Component({
      imports: [ResizableDirective],
      template: `<div
        tftResizable
        [rotation]="90"
        [resizeConfig]="config"
      ></div>`,
    })
    class RotatedHostComponent {
      readonly config = {
        modifiers: [interact.modifiers.restrictSize({ max: 'parent' })],
      };
    }

    await create(RotatedHostComponent);

    expect(directive.interactable.options.resize).toMatchObject({
      modifiers: [],
    });
  });
});
