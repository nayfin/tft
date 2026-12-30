import { Component, Type, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { AutoScrollDirective } from './auto-scroll.directive';
import { DragRootDirective } from './drag-root.directive';
import { DraggableDirective } from './draggable.directive';
import { ResizableDirective } from './resizable.directive';

const scrollDefaults = {
  margin: 50,
  distance: 3,
  interval: 50,
  speed: 300,
  enabled: true,
};
const allEdges = { left: true, right: true, bottom: true, top: true };

@Component({
  imports: [AutoScrollDirective, DraggableDirective, ResizableDirective],
  template: `<div
    tftAutoScroll
    class="scroller"
    [autoScrollConfig]="scrollConfig()"
  >
    <div tftDraggable class="item" [dragConfig]="dragConfig()"></div>
    <div tftResizable class="box" [resizeConfig]="resizeConfig()"></div>
  </div>`,
})
class ScrollerHostComponent {
  readonly scrollConfig = signal(scrollDefaults);
  readonly dragConfig = signal<object | boolean | undefined>(undefined);
  readonly resizeConfig = signal<object | boolean | undefined>(undefined);
}

@Component({
  imports: [DraggableDirective, ResizableDirective],
  template: `<div tftDraggable class="item" [dragConfig]="dragConfig()"></div>
    <div tftResizable class="box" [resizeConfig]="resizeConfig()"></div>`,
})
class NoScrollerHostComponent {
  readonly dragConfig = signal<object | undefined>(undefined);
  readonly resizeConfig = signal<object | undefined>(undefined);
}

@Component({
  imports: [ResizableDirective],
  template: `<div tftResizable [resizeConfig]="resizeConfig()"></div>`,
})
class EdgesHostComponent {
  static initial: object | boolean | undefined;
  readonly resizeConfig = signal(EdgesHostComponent.initial);
}

@Component({
  imports: [DraggableDirective, DragRootDirective],
  template: `<div tftDragRoot class="ancestor">
      <div tftDraggable class="item" [dragRoot]="chosen()"></div>
    </div>
    <div tftDragRoot class="first" #first="tftDragRoot"></div>
    <div tftDragRoot class="second" #second="tftDragRoot"></div>`,
})
class DragRootHostComponent {
  readonly chosen = signal<DragRootDirective | undefined>(undefined);
}

async function create<T>(host: Type<T>): Promise<ComponentFixture<T>> {
  const fixture = TestBed.createComponent(host);
  await fixture.whenStable();
  return fixture;
}

const get = <T>(
  fixture: ComponentFixture<unknown>,
  selector: string,
  token: Type<T>
) => fixture.debugElement.query(By.css(selector)).injector.get(token);

describe('auto scroll options', () => {
  async function setup() {
    const fixture = await create(ScrollerHostComponent);
    const draggable = get(fixture, '.item', DraggableDirective);
    const resizable = get(fixture, '.box', ResizableDirective);
    return {
      fixture,
      host: fixture.componentInstance,
      container: fixture.nativeElement.querySelector(
        '.scroller'
      ) as HTMLElement,
      drag: () => draggable.interactable.options.drag.autoScroll as object,
      resize: () => resizable.interactable.options.resize.autoScroll as object,
    };
  }

  it('come from the scroll container', async () => {
    const { drag, resize, container } = await setup();

    for (const options of [drag(), resize()]) {
      expect(options).toMatchObject(scrollDefaults);
      expect((options as { container: unknown }).container).toBe(container);
    }
  });

  it('follow a changed autoScrollConfig', async () => {
    const { fixture, host, drag, resize } = await setup();

    host.scrollConfig.set({ ...scrollDefaults, margin: 10, enabled: false });
    await fixture.whenStable();

    for (const options of [drag(), resize()]) {
      expect(options).toMatchObject({ margin: 10, enabled: false });
    }
  });

  it('give way to the values of the element config', async () => {
    const { fixture, host, drag, resize, container } = await setup();

    host.dragConfig.set({ autoScroll: { speed: 900 } });
    host.resizeConfig.set({ autoScroll: false });
    await fixture.whenStable();

    expect(drag()).toMatchObject({ speed: 900, margin: 50 });
    expect(resize()).toMatchObject({ enabled: false });
    for (const options of [drag(), resize()]) {
      expect((options as { container: unknown }).container).toBe(container);
    }

    host.scrollConfig.set({ ...scrollDefaults, speed: 100, margin: 10 });
    await fixture.whenStable();

    expect(drag()).toMatchObject({ speed: 900, margin: 10 });
    expect(resize()).toMatchObject({ enabled: false, margin: 10 });
  });

  it('drop the element keys the container does not set', async () => {
    const { fixture, host, drag, resize } = await setup();
    host.dragConfig.set({ autoScroll: { extra: 1 } });
    host.resizeConfig.set({ autoScroll: { extra: 1 } });
    await fixture.whenStable();

    host.dragConfig.set(undefined);
    host.resizeConfig.set({});
    await fixture.whenStable();

    for (const options of [drag(), resize()]) {
      expect(options).not.toHaveProperty('extra');
      expect(options).toMatchObject(scrollDefaults);
    }
  });

  it('return when the element config drops its own', async () => {
    const { fixture, host, drag } = await setup();
    host.dragConfig.set({ autoScroll: false });
    await fixture.whenStable();

    host.dragConfig.set(undefined);
    await fixture.whenStable();

    expect(drag()).toMatchObject({ enabled: true });
  });
});

describe('auto scroll options without a scroll container', () => {
  async function setup() {
    const fixture = await create(NoScrollerHostComponent);
    const draggable = get(fixture, '.item', DraggableDirective);
    const resizable = get(fixture, '.box', ResizableDirective);
    // copies, because interactjs writes into the object it already has
    const read = () => ({
      drag: { ...draggable.interactable.options.drag.autoScroll },
      resize: { ...resizable.interactable.options.resize.autoScroll },
    });
    return {
      read,
      initial: read(),
      async set(config: object | undefined) {
        fixture.componentInstance.dragConfig.set(config);
        fixture.componentInstance.resizeConfig.set(config);
        await fixture.whenStable();
      },
    };
  }

  it.each([
    ['another object', { autoScroll: { speed: 900 } }],
    ['true', { autoScroll: true }],
  ])('drop a key when autoScroll becomes %s', async (_, config) => {
    const { read, initial, set } = await setup();
    await set({ autoScroll: { speed: 900, margin: 10 } });

    await set(config);

    const { drag, resize } = read();
    expect(drag).toMatchObject({ enabled: true, margin: initial.drag.margin });
    expect(resize).toMatchObject({
      enabled: true,
      margin: initial.resize.margin,
    });
  });

  it.each([
    ['the config', undefined],
    ['autoScroll', {}],
  ])('return to the defaults when %s is dropped', async (_, config) => {
    const { read, initial, set } = await setup();
    await set({ autoScroll: { speed: 900, margin: 10 } });

    await set(config);

    expect(read()).toEqual(initial);
  });
});

describe('resize edges', () => {
  async function setup(initial?: object | boolean) {
    EdgesHostComponent.initial = initial;
    const fixture = await create(EdgesHostComponent);
    const resizable = get(fixture, '[tftResizable]', ResizableDirective);
    return {
      edges: () => resizable.interactable.options.resize.edges,
      async set(config: object | boolean | undefined) {
        fixture.componentInstance.resizeConfig.set(config);
        await fixture.whenStable();
      },
    };
  }

  it.each([undefined, true, false, {}])(
    'are all on for a config of %o',
    async (config) => {
      const { edges } = await setup(config);

      expect(edges()).toEqual(allEdges);
    }
  );

  it('are only those of a config that has them from the start', async () => {
    const { edges } = await setup({ edges: { right: true } });

    expect(edges()).toEqual({ right: true });
  });

  it('are narrowed by a later config', async () => {
    const { edges, set } = await setup();

    await set({ edges: { right: true } });

    expect(edges()).toEqual({ right: true });
  });

  it.each([undefined, {}])(
    'return to the default when custom edges are replaced by %o',
    async (config) => {
      const { edges, set } = await setup({ edges: { right: true } });

      await set(config);

      expect(edges()).toEqual(allEdges);
    }
  );

  it('are replaced, not added to, by other custom edges', async () => {
    const { edges, set } = await setup({ edges: { right: true } });

    await set({ edges: { bottom: true } });

    expect(edges()).toEqual({ bottom: true });
  });
});

describe('drag root', () => {
  it('is the one set when the drag starts', async () => {
    const fixture = await create(DragRootHostComponent);
    const element = (selector: string) =>
      fixture.nativeElement.querySelector(selector) as HTMLElement;
    const draggable = get(fixture, '.item', DraggableDirective);
    const parentOfPreview = async (root: DragRootDirective | undefined) => {
      fixture.componentInstance.chosen.set(root);
      await fixture.whenStable();
      draggable.interactable.fire({
        type: 'dragstart',
        target: draggable.el.nativeElement,
        interaction: { pointerIsDown: true },
      } as never);
      return draggable.previewRef.parentElement;
    };
    const root = (selector: string) =>
      get(fixture, selector, DragRootDirective);

    expect(await parentOfPreview(root('.first'))).toBe(element('.first'));
    expect(await parentOfPreview(root('.second'))).toBe(element('.second'));
    expect(await parentOfPreview(undefined)).toBe(element('.ancestor'));
  });
});
