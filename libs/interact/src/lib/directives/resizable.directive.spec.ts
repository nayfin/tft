import { Component, ElementRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import interact from 'interactjs';
import { Subject } from 'rxjs';
import { provideInteract } from '../provide-interact';
import { TftResizeEvent } from '../models';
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
      [rotation]="rotation()"
    ></div>
  </div>`,
})
class AutoScrollHostComponent {
  readonly rotation = signal(0);
}

type Edges = Partial<Record<'left' | 'right' | 'top' | 'bottom', boolean>>;

describe('ResizableDirective', () => {
  let fixture: ComponentFixture<unknown>;
  let directive: ResizableDirective;
  let element: HTMLElement;
  let events: Record<'start' | 'move' | 'end', TftResizeEvent | undefined>;

  // jsdom has no layout, so the measured box is given here
  const mockRect = (width: number, height: number) => {
    element.getBoundingClientRect = () => ({ width, height } as DOMRect);
  };

  async function create<T>(host: new () => T): Promise<T> {
    const created = TestBed.createComponent(host);
    fixture = created;
    await created.whenStable();
    const debugElement = created.debugElement.query(
      By.directive(ResizableDirective)
    );
    directive = debugElement.injector.get(ResizableDirective);
    element = debugElement.nativeElement;
    mockRect(200, 100);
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
      mockRect(200 * scale, 100 * scale);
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
      mockRect(200.4, 100.6);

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
      mockRect(400, 200);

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
