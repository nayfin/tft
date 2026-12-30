import {
  Component,
  ElementRef,
  ProviderToken,
  Type,
  ViewContainerRef,
  signal,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import interact from 'interactjs';
import { Subject } from 'rxjs';
import { InteractService } from '../services/interact.service';
import { TftDragElement, TftDragEvent, TftDropEvent } from '../models';
import { AutoScrollDirective } from './auto-scroll.directive';
import { DragPreviewDirective } from './drag-preview.directive';
import { DragRootDirective } from './drag-root.directive';
import { DraggableDirective } from './draggable.directive';
import { DropzoneDirective } from './dropzone.directive';
import { GesturableDirective } from './gesturable.directive';
import { ResizableDirective } from './resizable.directive';

class FakeAutoScroll {
  readonly scrollDeltaObserver = new Subject<{
    scrollLeft: number;
    scrollTop: number;
  }>();
  readonly el = new ElementRef(document.createElement('div'));
  readonly autoScrollConfig = () => ({ enabled: true });
}

@Component({
  imports: [
    DraggableDirective,
    DropzoneDirective,
    ResizableDirective,
    GesturableDirective,
  ],
  template: `@if (show()) {
    <div class="drag" tftDraggable></div>
    <div class="drop" tftDropzone></div>
    <div class="resize" tftResizable></div>
    <div class="gesture" tftGesturable></div>
    <div class="both" tftDraggable tftResizable></div>
    }`,
})
class AllDirectivesHostComponent {
  readonly show = signal(true);
}

@Component({
  imports: [DraggableDirective, DragRootDirective, DragPreviewDirective],
  template: `<div tftDragRoot class="root">
    @if (show()) { @if (multi()) {
    <div tftDraggable class="item">
      <ng-template tftDragPreview><b>one</b><i>two</i></ng-template>
    </div>
    } @else {
    <div tftDraggable class="item">
      <div *tftDragPreview class="preview">preview</div>
    </div>
    } }
  </div>`,
})
class PreviewHostComponent {
  readonly show = signal(true);
  readonly multi = signal(false);
}

@Component({
  imports: [DraggableDirective, ResizableDirective, DragRootDirective],
  providers: [{ provide: AutoScrollDirective, useClass: FakeAutoScroll }],
  template: `<div tftDragRoot class="root">
    @if (show()) {
    <div tftDraggable class="item"></div>
    <div tftResizable class="box"></div>
    }
  </div>`,
})
class ScrollHostComponent {
  readonly show = signal(true);
}

@Component({
  imports: [DropzoneDirective],
  template: `@if (first()) {
    <div class="first" tftDropzone dropzoneId="zone"></div>
    } @if (second()) {
    <div class="second" tftDropzone dropzoneId="zone"></div>
    }`,
})
class ReplacedZoneHostComponent {
  readonly first = signal(true);
  readonly second = signal(false);
}

@Component({
  imports: [DropzoneDirective, DraggableDirective],
  template: `@if (first()) {
    <div tftDropzone dropzoneId="zone">
      <div tftDraggable class="in-first"></div>
    </div>
    } @if (second()) {
    <div tftDropzone dropzoneId="zone">
      <div tftDraggable class="in-second"></div>
    </div>
    }`,
})
class SharedIdHostComponent {
  readonly first = signal(true);
  readonly second = signal(false);
}

@Component({
  imports: [DropzoneDirective, DraggableDirective, ResizableDirective],
  template: `@if (show()) {
    <div tftDropzone dropzoneId="parent">
      <div tftDraggable></div>
      <div tftDraggable tftResizable></div>
    </div>
    }`,
})
class ParentZoneHostComponent {
  readonly show = signal(true);
}

@Component({
  imports: [DropzoneDirective, DraggableDirective],
  template: `<div tftDropzone class="zone">
    <div tftDraggable class="item" [enableDragDefault]="false"></div>
  </div>`,
})
class NoDefaultHostComponent {}

@Component({
  imports: [DraggableDirective, ResizableDirective],
  template: `<div tftDraggable tftResizable [x]="100" [y]="50"></div>`,
})
class DraggableFirstHostComponent {}

@Component({
  imports: [ResizableDirective, DraggableDirective],
  template: `<div tftResizable tftDraggable [x]="100" [y]="50"></div>`,
})
class ResizableFirstHostComponent {}

describe('directive teardown', () => {
  async function create<T>(host: Type<T>): Promise<ComponentFixture<T>> {
    const fixture = TestBed.createComponent(host);
    await fixture.whenStable();
    return fixture;
  }

  const query = (fixture: ComponentFixture<unknown>, selector: string) =>
    fixture.nativeElement.querySelector(selector) as HTMLElement;

  const get = <T>(
    fixture: ComponentFixture<unknown>,
    selector: string,
    token: ProviderToken<T>
  ) => fixture.debugElement.query(By.css(selector)).injector.get(token);

  const flushTimers = () => new Promise((resolve) => setTimeout(resolve));

  function fireDrag(
    directive: DraggableDirective,
    type: 'dragstart' | 'dragmove' | 'dragend'
  ) {
    directive.interactable.fire({
      type,
      dx: 0,
      dy: 0,
      target: directive.el.nativeElement,
      interaction: { pointerIsDown: true },
    } as never);
  }

  describe('interactables', () => {
    it.each(['drag', 'drop', 'resize', 'gesture', 'both'])(
      'releases the interactable of the %s element',
      async (name) => {
        const fixture = await create(AllDirectivesHostComponent);
        const element = query(fixture, `.${name}`);
        expect(interact.isSet(element)).toBe(true);

        fixture.componentInstance.show.set(false);
        await fixture.whenStable();

        expect(interact.isSet(element)).toBe(false);
      }
    );

    it('leaves unrelated interactables alone when directives share one', async () => {
      // `isSet` does not notice an interactable missing from this list, which is what pointer events search
      let interactables: { list: unknown[] } | undefined;
      interact.use({
        id: 'test/capture-scope',
        install: (scope) => (interactables = scope.interactables),
      });
      const fixture = await create(AllDirectivesHostComponent);
      const unrelated = interact(document.createElement('div'));

      fixture.componentInstance.show.set(false);
      await fixture.whenStable();

      expect(interactables?.list).toContain(unrelated);
      unrelated.unset();
    });
  });

  describe('drag preview', () => {
    const setup = async (multi: boolean) => {
      const fixture = TestBed.createComponent(PreviewHostComponent);
      fixture.componentInstance.multi.set(multi);
      await fixture.whenStable();
      return {
        fixture,
        root: query(fixture, '.root'),
        item: query(fixture, '.item'),
        directive: get(fixture, '.item', DraggableDirective),
        views: get(fixture, '.item', ViewContainerRef),
      };
    };

    describe.each([
      ['single node', false],
      ['multi node', true],
    ])('with a %s template', (_name, multi) => {
      it('destroys the view and removes the clone after every drag', async () => {
        const { root, item, directive, views } = await setup(multi);

        for (let i = 0; i < 3; i++) {
          fireDrag(directive, 'dragstart');
          fireDrag(directive, 'dragend');
          await flushTimers();
        }

        expect(views.length).toBe(0);
        expect(Array.from(root.children)).toEqual([item]);
        expect(directive.previewRef).toBe(item);
      });

      it('removes the clone when destroyed mid-drag', async () => {
        const { fixture, root, directive } = await setup(multi);
        fireDrag(directive, 'dragstart');
        expect(root.children.length).toBe(2);

        fixture.componentInstance.show.set(false);
        await fixture.whenStable();

        expect(root.children.length).toBe(0);
        expect(root.textContent?.trim()).toBe('');
      });
    });

    it('keeps the preview of a drag that starts before the last one was cleaned up', async () => {
      const { root, directive, views } = await setup(false);
      fireDrag(directive, 'dragstart');
      fireDrag(directive, 'dragend');
      fireDrag(directive, 'dragstart');
      const preview = directive.previewRef;

      await flushTimers();

      expect(preview.parentElement).toBe(root);
      expect(views.length).toBe(1);
    });

    it('cleans up once when destroyed before the post-drag timeout', async () => {
      const { fixture, root, directive } = await setup(false);
      fireDrag(directive, 'dragstart');
      fireDrag(directive, 'dragend');

      fixture.componentInstance.show.set(false);
      await fixture.whenStable();
      expect(root.children.length).toBe(0);
      await flushTimers();
    });
  });

  // the animations renderer holds removals back until a change detection pass
  it('removes the clone without waiting for change detection', async () => {
    TestBed.configureTestingModule({ providers: [provideNoopAnimations()] });
    const fixture = await create(ScrollHostComponent);
    const root = query(fixture, '.root');
    const draggable = get(fixture, '.item', DraggableDirective);

    fireDrag(draggable, 'dragstart');
    fireDrag(draggable, 'dragend');
    await flushTimers();

    expect(root.querySelectorAll('.item').length).toBe(1);
  });

  describe('auto scroll', () => {
    const scrollDeltas = (fixture: ComponentFixture<unknown>) =>
      (
        fixture.debugElement.injector.get(
          AutoScrollDirective
        ) as unknown as FakeAutoScroll
      ).scrollDeltaObserver;

    it('closes the subscription and removes the clone when destroyed mid-drag', async () => {
      const fixture = await create(ScrollHostComponent);
      const root = query(fixture, '.root');
      const deltas = scrollDeltas(fixture);
      fireDrag(get(fixture, '.item', DraggableDirective), 'dragstart');
      expect(deltas.observed).toBe(true);

      fixture.componentInstance.show.set(false);
      await fixture.whenStable();

      expect(deltas.observed).toBe(false);
      expect(root.children.length).toBe(0);
    });

    it('closes the subscription when destroyed mid-resize', async () => {
      const fixture = await create(ScrollHostComponent);
      const deltas = scrollDeltas(fixture);
      get(fixture, '.box', ResizableDirective).interactable.fire({
        type: 'resizestart',
        edges: { right: true },
      } as never);
      expect(deltas.observed).toBe(true);

      fixture.componentInstance.show.set(false);
      await fixture.whenStable();

      expect(deltas.observed).toBe(false);
    });
  });

  describe('dropzone registry', () => {
    const registries = () => TestBed.inject(InteractService).dragRegistrySystem;

    it('may be gone before its draggables are destroyed', () => {
      const service = TestBed.inject(InteractService);

      expect(() => service.destroyInteractable('item', 'gone')).not.toThrow();
    });

    it('is removed with the dropzone', async () => {
      const fixture = await create(ReplacedZoneHostComponent);
      expect(registries()['zone']).toBeDefined();

      fixture.componentInstance.first.set(false);
      await fixture.whenStable();

      expect(registries()['zone']).toBeUndefined();
    });

    it('is kept for a replacement dropzone with the same id', async () => {
      const fixture = await create(ReplacedZoneHostComponent);
      const old = registries()['zone'];
      fixture.componentInstance.second.set(true);
      await fixture.whenStable();
      const replacement = registries()['zone'];
      expect(replacement).toBe(old);

      fixture.componentInstance.first.set(false);
      await fixture.whenStable();

      expect(registries()['zone']).toBe(replacement);
    });

    describe('shared by two dropzones with the same id', () => {
      async function setup() {
        const fixture = await create(SharedIdHostComponent);
        fixture.componentInstance.second.set(true);
        await fixture.whenStable();
        const moves = (selector: string) => {
          const draggable = get(fixture, selector, DraggableDirective);
          const element = query(fixture, selector);
          element.style.left = '';
          draggable.setPosition(5, 5);
          return element.style.left === '5px';
        };
        const destroy = async (zone: 'first' | 'second') => {
          fixture.componentInstance[zone].set(false);
          await fixture.whenStable();
        };
        return { moves, destroy };
      }

      it('keeps the draggables of both moving', async () => {
        const { moves } = await setup();

        expect(moves('.in-first')).toBe(true);
        expect(moves('.in-second')).toBe(true);
      });

      it.each([
        ['first', '.in-second'],
        ['second', '.in-first'],
      ] as const)(
        'keeps the other draggable moving when the %s is destroyed',
        async (zone, other) => {
          const { moves, destroy } = await setup();

          await destroy(zone);

          expect(moves(other)).toBe(true);
        }
      );

      it.each([
        ['first', 'second'],
        ['second', 'first'],
      ] as const)(
        'is removed with the last one, destroying the %s first',
        async (one, two) => {
          const { destroy } = await setup();

          await destroy(one);
          expect(registries()['zone']).toBeDefined();
          await destroy(two);

          expect(registries()['zone']).toBeUndefined();
        }
      );
    });

    it('can be destroyed along with the draggables in it', async () => {
      const fixture = await create(ParentZoneHostComponent);

      fixture.componentInstance.show.set(false);

      await expect(fixture.whenStable()).resolves.not.toThrow();
      expect(registries()['parent']).toBeUndefined();
    });
  });

  describe('with enableDragDefault false inside a dropzone', () => {
    const rectAt = (element: HTMLElement, left: number, top: number) => {
      element.getBoundingClientRect = () => ({ left, top } as DOMRect);
    };

    async function setup() {
      const fixture = await create(NoDefaultHostComponent);
      const zone = query(fixture, '.zone');
      const item = query(fixture, '.item');
      rectAt(zone, 10, 20);
      rectAt(item, 40, 60);
      return {
        zone,
        item,
        draggable: get(fixture, '.item', DraggableDirective),
        dropzone: get(fixture, '.zone', DropzoneDirective),
      };
    }

    it('reports drag events measured from the host element', async () => {
      const { item, draggable } = await setup();
      const events: TftDragEvent[] = [];
      draggable.dragStart.subscribe((event) => events.push(event));
      draggable.dragMove.subscribe((event) => events.push(event));
      draggable.dragEnd.subscribe((event) => events.push(event));

      fireDrag(draggable, 'dragstart');
      fireDrag(draggable, 'dragmove');
      fireDrag(draggable, 'dragend');
      await flushTimers();

      expect(events.map((event) => event.positionInDropTarget)).toEqual(
        Array(3).fill({ x: 30, y: 40 })
      );
      // the default behaviour is off, so dropping does not move the element
      expect(item.style.left).toBe('');
    });

    it('reports drop events measured from the host element', async () => {
      const { zone, item, dropzone } = await setup();
      const events: TftDropEvent[] = [];
      dropzone.dropActivate.subscribe((event) => events.push(event));
      dropzone.dragEnter.subscribe((event) => events.push(event));
      dropzone.dragLeave.subscribe((event) => events.push(event));
      dropzone.dragDrop.subscribe((event) => events.push(event));

      for (const type of ['dropactivate', 'dragenter', 'dragleave', 'drop']) {
        dropzone.dropzone.fire({
          type,
          target: zone,
          relatedTarget: item,
        } as never);
      }

      expect(events.map((event) => event.positionInDropTarget)).toEqual(
        Array(4).fill({ x: 30, y: 40 })
      );
    });
  });

  describe.each([
    ['draggable', DraggableFirstHostComponent],
    ['resizable', ResizableFirstHostComponent],
  ])('draggable and resizable with the %s imported first', (_name, host) => {
    it('share one state', async () => {
      const fixture = await create(host as Type<unknown>);
      const draggable = get(fixture, '[tftDraggable]', DraggableDirective);
      const resizable = get(fixture, '[tftDraggable]', ResizableDirective);

      expect(resizable._interactableId).toBe(draggable.interactableId);
      expect(
        Object.keys(TestBed.inject(InteractService).dragRegistrySystem.DEFAULT)
      ).toEqual([draggable.interactableId]);
    });
  });
});

@Component({
  imports: [DropzoneDirective, DraggableDirective],
  template: `@if (first()) {
    <div class="first" tftDropzone></div>
    }
    <div class="second" tftDropzone></div>
    <div tftDraggable class="item"></div>`,
})
class DestroyedZoneHostComponent {
  readonly first = signal(true);
}

describe('a dropzone destroyed with an item over it', () => {
  // jsdom has no layout; interactjs reads client rects to find the zone under the pointer
  const rectAt = (element: Element, left: number, size: number) => {
    const rect = { left, top: left, width: size, height: size } as DOMRect;
    Object.assign(rect, { right: left + size, bottom: left + size });
    element.getBoundingClientRect = () => rect;
    element.getClientRects = () => [rect] as unknown as DOMRectList;
  };

  // real pointer input, so that interactjs itself decides which zone is under the pointer
  const pointer = (
    type: string,
    at: number,
    target: EventTarget = document
  ) => {
    const PointerEventType = window.PointerEvent ?? window.MouseEvent;
    const name = window.PointerEvent ? `pointer${type}` : `mouse${type}`;
    target.dispatchEvent(
      new PointerEventType(name, {
        bubbles: true,
        clientX: at,
        clientY: at,
        buttons: type === 'up' ? 0 : 1,
      })
    );
  };

  let warn: jest.SpyInstance;
  beforeEach(() => (warn = jest.spyOn(console, 'warn').mockImplementation()));
  afterEach(() => warn.mockRestore());

  async function setup() {
    const fixture = TestBed.createComponent(DestroyedZoneHostComponent);
    await fixture.whenStable();
    const element = (selector: string) =>
      fixture.nativeElement.querySelector(selector) as HTMLElement;
    const directive = <T>(selector: string, token: Type<T>) =>
      fixture.debugElement.query(By.css(selector)).injector.get(token);
    const item = element('.item') as TftDragElement;
    rectAt(element('.first'), 100, 100);
    rectAt(element('.second'), 300, 100);
    rectAt(item, 0, 20);

    const first = directive('.first', DropzoneDirective);
    const second = directive('.second', DropzoneDirective);
    const draggable = directive('.item', DraggableDirective);
    const zoneEvents: string[] = [];
    first.dragEnter.subscribe(() => zoneEvents.push('enter'));
    first.dragLeave.subscribe(() => zoneEvents.push('leave'));
    first.dragDrop.subscribe(() => zoneEvents.push('drop'));
    let end: TftDragEvent | undefined;
    draggable.dragEnd.subscribe((event) => (end = event));

    return {
      item,
      first,
      second,
      zoneEvents,
      end: () => end,
      destroyFirst: async () => {
        fixture.componentInstance.first.set(false);
        await fixture.whenStable();
      },
      dragTo: (...positions: number[]) => {
        pointer('down', 10, item);
        pointer('move', 20);
        positions.forEach((at) => pointer('move', at));
      },
    };
  }

  it.each([
    ['released at once', []],
    ['moved over its old place', [160]],
  ])('is not the drop target when the item is %s', async (_name, moves) => {
    const { item, zoneEvents, end, destroyFirst, dragTo } = await setup();
    dragTo(150);
    expect(zoneEvents).toEqual(['enter']);

    await destroyFirst();
    expect(item.dropTarget).toBeNull();
    moves.forEach((at) => pointer('move', at));
    pointer('up', 160);

    expect(end()).toMatchObject({
      dropTarget: null,
      positionInDropTarget: null,
    });
    expect(zoneEvents).toEqual(['enter']);
  });

  it('cannot be entered later in the same drag', async () => {
    const { item, zoneEvents, end, destroyFirst, dragTo } = await setup();
    dragTo();

    await destroyFirst();
    pointer('move', 160);
    pointer('up', 160);

    expect(item.dropTarget).toBeNull();
    expect(end().positionInDropTarget).toBeNull();
    expect(zoneEvents).toEqual([]);
  });

  it('is cleared from an item that was dropped in it', async () => {
    const { item, first, destroyFirst, dragTo } = await setup();
    dragTo(150);
    pointer('up', 150);
    expect(item.dropTarget).toBe(first);

    await destroyFirst();

    expect(item.dropTarget).toBeNull();
  });

  it('lets go of items that have left the document', async () => {
    const { item, first } = await setup();
    const enter = (relatedTarget: Element) =>
      first.dropzone.fire({
        type: 'dragenter',
        target: first.el.nativeElement,
        relatedTarget,
      } as never);
    const other = document.body.appendChild(document.createElement('div'));
    enter(item);
    item.remove();

    enter(other);

    expect(first['enteredItems'].has(item)).toBe(false);
    expect(first['enteredItems'].has(other)).toBe(true);
    other.remove();
  });

  it('leaves the drop target of an item that is in another zone', async () => {
    const { item, first, second, destroyFirst } = await setup();
    const enter = (zone: DropzoneDirective) =>
      zone.dropzone.fire({
        type: 'dragenter',
        target: zone.el.nativeElement,
        relatedTarget: item,
      } as never);
    // without the first zone's dragleave, so that it still tracks the item
    enter(first);
    enter(second);

    await destroyFirst();

    expect(item.dropTarget).toBe(second);
  });
});

@Component({
  imports: [DropzoneDirective],
  template: `<div tftDropzone></div>`,
})
class UninitializedZoneHostComponent {}

describe('a dropzone destroyed before it initializes', () => {
  it('does not throw', () => {
    // without change detection, `ngOnInit` never runs
    const fixture = TestBed.createComponent(UninitializedZoneHostComponent);
    const zone =
      fixture.debugElement.children[0].injector.get(DropzoneDirective);

    expect(zone.dropzone).toBeUndefined();
    expect(() => zone.ngOnDestroy()).not.toThrow();
  });
});
