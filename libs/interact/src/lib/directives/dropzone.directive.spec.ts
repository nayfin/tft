import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { DropzoneOptions } from '@interactjs/types';
import interact from 'interactjs';
import { TftResizeEvent } from '../models';
import { rotationOfZone, zoneRotations } from '../utils/zone-rotation';
import { DraggableDirective } from './draggable.directive';
import { DropzoneDirective } from './dropzone.directive';
import { ResizableDirective } from './resizable.directive';

@Component({
  imports: [DropzoneDirective],
  template: `<div tftDropzone></div>`,
})
class TestHostComponent {}

describe('DropzoneDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let directive: DropzoneDirective;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    await fixture.whenStable();
    directive = fixture.debugElement
      .query(By.directive(DropzoneDirective))
      .injector.get(DropzoneDirective);
  });

  it('should create an instance on a host element', () => {
    expect(directive).toBeTruthy();
  });

  it('should register the element as an interact dropzone', () => {
    expect(directive.dropzone).toBeTruthy();
  });
});

@Component({
  imports: [DropzoneDirective, DraggableDirective, ResizableDirective],
  template: `<div
    tftDropzone
    [zoneRotation]="rotation()"
    [dropzoneConfig]="config()"
    style="width: 200px; height: 100px"
  >
    <div
      tftDraggable
      tftResizable
      [enableResizeDefault]="false"
      style="width: 80px; height: 40px"
    ></div>
  </div>`,
})
class TurnedHostComponent {
  static config: DropzoneOptions | boolean = {};
  readonly rotation = signal(45);
  readonly config = signal(TurnedHostComponent.config as DropzoneOptions);
}

@Component({
  imports: [DropzoneDirective, ResizableDirective],
  template: `<div tftDropzone tftResizable [rotation]="45"></div>`,
})
class ResizableZoneHostComponent {}

// jsdom has no layout: sizes come from inline styles, bounds are given here
const mockBounds = (element: Element, [left, top, width, height]: number[]) => {
  const bounds = {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  } as DOMRect;
  element.getBoundingClientRect = () => bounds;
  element.getClientRects = () => [bounds] as unknown as DOMRectList;
  return bounds;
};

// The 200 x 100 zone has its middle at 500, 400
const INSIDE = { x: 560, y: 460 }; // only inside when turned 45 degrees
const CORNER = { x: 590, y: 310 }; // in the upright box of the turned zone, not in the zone
const BOX_45 = [394, 294, 212, 212];

describe('DropzoneDirective with a turned zone', () => {
  afterEach(() => (TurnedHostComponent.config = {}));

  async function setup(config: DropzoneOptions | boolean = {}) {
    TurnedHostComponent.config = config;
    const fixture = TestBed.createComponent(TurnedHostComponent);
    await fixture.whenStable();
    const zoneDebug = fixture.debugElement.query(
      By.directive(DropzoneDirective)
    );
    const dragDebug = fixture.debugElement.query(
      By.directive(DraggableDirective)
    );
    const zone = zoneDebug.injector.get(DropzoneDirective);
    const zoneEl: HTMLElement = zoneDebug.nativeElement;
    const dragEl: HTMLElement = dragDebug.nativeElement;
    const box = mockBounds(zoneEl, BOX_45);
    mockBounds(dragEl, [0, 0, 0, 0]);

    // interactjs's own drop check, against the upright box as it caches it
    const drops = ({ x, y }: { x: number; y: number }) =>
      zone.dropzone.dropCheck(
        { pageX: x, pageY: y, clientX: x, clientY: y } as never,
        {} as never,
        interact(dragEl),
        dragEl,
        zoneEl,
        box as never
      );
    const update = async (change: () => void) => {
      change();
      await fixture.whenStable();
    };
    return {
      fixture,
      host: fixture.componentInstance,
      zone,
      draggable: dragDebug.injector.get(DraggableDirective),
      resizable: dragDebug.injector.get(ResizableDirective),
      zoneEl,
      dragEl,
      drops,
      update,
    };
  }

  it('takes the pointer only inside the turned shape', async () => {
    const { drops } = await setup();

    expect(drops(INSIDE)).toBe(true);
    expect(drops(CORNER)).toBe(false);
    expect(drops({ x: 700, y: 400 })).toBe(false);
  });

  it('refuses a drag while it is hidden', async () => {
    const { zoneEl, drops } = await setup();
    // display: none leaves a computed size but no bounds
    mockBounds(zoneEl, [0, 0, 0, 0]);

    expect(drops({ x: 10, y: 10 })).toBe(false);
  });

  it('is not turned by the rotation of a resizable on the same element', async () => {
    const fixture = TestBed.createComponent(ResizableZoneHostComponent);
    await fixture.whenStable();
    const zoneEl = fixture.debugElement.query(By.directive(DropzoneDirective));

    expect(zoneEl.injector.get(ResizableDirective).rotation()).toBe(45);
    expect(rotationOfZone(zoneEl.nativeElement)).toBe(0);
  });

  it('follows a change of the rotation', async () => {
    const { host, drops, update } = await setup();

    await update(() => host.rotation.set(0));
    expect(drops(CORNER)).toBe(true);
    await update(() => host.rotation.set(90));
    expect(drops({ x: 500, y: 490 })).toBe(true);
    expect(drops({ x: 590, y: 400 })).toBe(false);
  });

  it.each([0, 360])('keeps the upright result at %s degrees', async (angle) => {
    const { host, drops, update } = await setup();
    await update(() => host.rotation.set(angle));

    expect(drops(CORNER)).toBe(true);
  });

  it('tests the middle of the preview for a center overlap', async () => {
    const { dragEl, drops } = await setup({ overlap: 'center' });
    const previewRef = document.createElement('div');
    Object.assign(dragEl, { dragRef: { previewRef } });
    // the source is hidden during a drag and has no bounds of its own
    const at = ({ x, y }: { x: number; y: number }) =>
      mockBounds(previewRef, [x - 40, y - 20, 80, 40]);

    at(INSIDE);
    expect(drops(CORNER)).toBe(true);
    at(CORNER);
    expect(drops(INSIDE)).toBe(false);
  });

  it('keeps the upright box for a numeric overlap', async () => {
    const { dragEl, drops } = await setup({ overlap: 0.5 });
    mockBounds(dragEl, [520, 300, 80, 40]); // over the empty corner

    expect(drops(CORNER)).toBe(true);
  });

  it("asks the app's checker, with the turned result, and takes its answer", async () => {
    const checker = jest.fn((...args: unknown[]) => !args[2]);
    const config = { checker };
    const { zone, zoneEl, dragEl, drops } = await setup(config);

    expect(drops(CORNER)).toBe(true);
    expect(drops(INSIDE)).toBe(false);
    expect(checker.mock.calls.map((args) => args[2])).toEqual([false, true]);
    expect(checker.mock.calls[0].slice(3)).toEqual([
      zone.dropzone,
      zoneEl,
      interact(dragEl),
      dragEl,
    ]);
    expect(config).toEqual({ checker });
    expect(config.checker).toBe(checker);
  });

  it('follows a checker added, changed and removed through the config', async () => {
    const { host, drops, update } = await setup();

    await update(() => host.config.set({ checker: () => true }));
    expect(drops(CORNER)).toBe(true);
    await update(() => host.config.set({ checker: () => false }));
    expect(drops(INSIDE)).toBe(false);
    await update(() => host.config.set({}));
    expect(drops(INSIDE)).toBe(true);
    expect(drops(CORNER)).toBe(false);
  });

  it('keeps a boolean config working', async () => {
    const { host, zone, drops, update } = await setup(true);

    expect(zone.dropzone.options.drop.enabled).toBe(true);
    expect(drops(CORNER)).toBe(false);
    await update(() => host.config.set(false as never));
    expect(zone.dropzone.options.drop.enabled).toBe(false);
    await update(() => host.config.set(true as never));
    expect(zone.dropzone.options.drop.enabled).toBe(true);
    expect(drops(CORNER)).toBe(false);
  });

  it('reports the same turned position in drag, drop and resize events', async () => {
    const { host, zone, draggable, resizable, zoneEl, dragEl, update } =
      await setup();
    await update(() => host.rotation.set(90));
    mockBounds(zoneEl, [450, 300, 100, 200]);
    // belongs at 30, 20: its middle is 30 left and 10 up of the zone's, turned 90 degrees
    mockBounds(dragEl, [470, 350, 80, 40]);
    let resize: TftResizeEvent | undefined;
    resizable.resizeStart.subscribe((event) => (resize = event));

    const drag = draggable.mapDragEvent({
      target: dragEl,
      dropzone: { target: zoneEl },
    } as never);
    const drop = zone.mapDropzoneEvent({
      target: zoneEl,
      relatedTarget: dragEl,
    } as never);
    resizable.interactable.fire({
      type: 'resizestart',
      edges: { right: true },
    } as never);

    for (const event of [drag, drop, resize]) {
      expect(event.positionInDropTarget.x).toBeCloseTo(30);
      expect(event.positionInDropTarget.y).toBeCloseTo(20);
    }
  });

  it('forgets the zone on destroy', async () => {
    const { fixture, zoneEl } = await setup();
    expect(zoneRotations.has(zoneEl)).toBe(true);

    fixture.destroy();

    expect(zoneRotations.has(zoneEl)).toBe(false);
  });
});
