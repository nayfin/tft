import { Component, ElementRef, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Subject } from 'rxjs';
import { TftResizeEvent } from '../models';
import { AutoScrollDirective } from './auto-scroll.directive';
import { DragPreviewDirective } from './drag-preview.directive';
import { DragRootDirective } from './drag-root.directive';
import { DraggableDirective } from './draggable.directive';
import { DropzoneDirective } from './dropzone.directive';
import { ResizableDirective } from './resizable.directive';

@Component({
  imports: [DraggableDirective],
  template: `<div tftDraggable></div>`,
})
class TestHostComponent {}

describe('DraggableDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let directive: DraggableDirective;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    await fixture.whenStable();
    directive = fixture.debugElement
      .query(By.directive(DraggableDirective))
      .injector.get(DraggableDirective);
  });

  it('should create an instance on a host element', () => {
    expect(directive).toBeTruthy();
  });
});

@Component({
  imports: [DraggableDirective, DragPreviewDirective],
  template: `<div tftDraggable style="width: 100px; height: 60px">
    @if (template()) {
    <ng-template tftDragPreview>
      <div style="width: 300px; height: 200px"></div>
    </ng-template>
    }
  </div>`,
})
class PreviewHostComponent {
  readonly template = signal(false);
}

@Component({
  imports: [DraggableDirective, DropzoneDirective, ResizableDirective],
  template: `<div tftDropzone>
    <div
      tftDraggable
      tftResizable
      [enableResizeDefault]="false"
      style="width: 100px; height: 60px"
    ></div>
  </div>`,
})
class ResizeInZoneHostComponent {}

// jsdom has no layout: sizes come from inline styles, bounds are given here
const mockBounds = (element: Element, [left, top, width, height]: number[]) => {
  element.getBoundingClientRect = () =>
    ({ left, top, width, height } as DOMRect);
};

// the upright box around a 100 x 60 element turned 90 degrees, middle at 200, 150
const TURNED = [170, 100, 60, 100];

describe('DraggableDirective with a turned element', () => {
  async function startDrag(bounds: number[], template = false) {
    const fixture = TestBed.createComponent(PreviewHostComponent);
    fixture.componentInstance.template.set(template);
    await fixture.whenStable();
    const directive = fixture.debugElement
      .query(By.directive(DraggableDirective))
      .injector.get(DraggableDirective);
    mockBounds(directive.el.nativeElement, bounds);

    directive.interactable.fire({
      type: 'dragstart',
      target: directive.el.nativeElement,
      interaction: { pointerIsDown: true },
    } as never);

    const { left, top } = directive.previewRef.style;
    return { left, top };
  }

  it('starts the preview on the own top left of a turned source', async () => {
    expect(await startDrag(TURNED)).toEqual({ left: '150px', top: '120px' });
  });

  it('places a template preview of another size at the bounds of an unturned source', async () => {
    expect(await startDrag([10, 20, 100, 60], true)).toEqual({
      left: '10px',
      top: '20px',
    });
  });

  it('reports the own top left in resize events inside a turned ancestor', async () => {
    const fixture = TestBed.createComponent(ResizeInZoneHostComponent);
    await fixture.whenStable();
    const debugElement = fixture.debugElement.query(
      By.directive(ResizableDirective)
    );
    const directive = debugElement.injector.get(ResizableDirective);
    mockBounds(debugElement.nativeElement, TURNED);
    mockBounds(debugElement.parent.nativeElement, [10, 20, 400, 300]);
    let event: TftResizeEvent | undefined;
    directive.resizeStart.subscribe((e) => (event = e));

    directive.interactable.fire({
      type: 'resizestart',
      edges: { right: true },
    } as never);

    expect(event.positionInDropTarget).toEqual({ x: 140, y: 100 });
  });
});

class FakeAutoScroll {
  readonly scrollDeltaObserver = new Subject<{
    scrollLeft: number;
    scrollTop: number;
  }>();
  readonly el = new ElementRef(document.createElement('div'));
  readonly autoScrollConfig = () => ({ enabled: true });
}

@Component({
  imports: [DraggableDirective],
  providers: [{ provide: AutoScrollDirective, useClass: FakeAutoScroll }],
  template: `<div>
    <div
      tftDraggable
      [enableDragDefault]="applyDrag()"
      style="left: 40px; top: 30px"
    ></div>
  </div>`,
})
class AutoScrollHostComponent {
  readonly applyDrag = signal(true);
}

describe('DraggableDirective while auto scrolling', () => {
  async function scrollDuringDrag(applyDrag: boolean) {
    const fixture = TestBed.createComponent(AutoScrollHostComponent);
    fixture.componentInstance.applyDrag.set(applyDrag);
    await fixture.whenStable();
    const directive = fixture.debugElement
      .query(By.directive(DraggableDirective))
      .injector.get(DraggableDirective);
    const element = directive.el.nativeElement;
    // the provider is on the host component, where the directive looks for it
    const autoScroll = fixture.debugElement.injector.get(
      AutoScrollDirective
    ) as unknown as FakeAutoScroll;

    directive.interactable.fire({
      type: 'dragstart',
      target: element,
      interaction: { pointerIsDown: true },
    } as never);
    // the element itself is what moves when the default is off
    const dragged = directive.previewRef;
    const before = { left: dragged.style.left, top: dragged.style.top };
    autoScroll.scrollDeltaObserver.next({ scrollLeft: 5, scrollTop: 10 });
    const after = { left: dragged.style.left, top: dragged.style.top };
    directive.interactable.fire({ type: 'dragend', target: element } as never);

    return { before, after };
  }

  it('moves the preview along with the scroll', async () => {
    const { before, after } = await scrollDuringDrag(true);

    expect(after).not.toEqual(before);
  });

  it('leaves the element alone when the app applies the drag', async () => {
    const { before, after } = await scrollDuringDrag(false);

    expect(before).toEqual({ left: '40px', top: '30px' });
    expect(after).toEqual(before);
  });
});

@Component({
  imports: [DraggableDirective, DragRootDirective],
  template: `<div class="input" tftDragRoot #inputRoot="tftDragRoot"></div>
    <div class="ancestor" tftDragRoot>
      <div tftDraggable [dragRoot]="inputRoot"></div>
    </div>`,
})
class TwoRootsHostComponent {}

describe('DraggableDirective with two drag roots', () => {
  it('suppresses the click on the root that held the preview', async () => {
    const fixture = TestBed.createComponent(TwoRootsHostComponent);
    await fixture.whenStable();
    const directive = fixture.debugElement
      .query(By.directive(DraggableDirective))
      .injector.get(DraggableDirective);
    const target = directive.el.nativeElement;
    const clicks = (selector: string) => {
      const root: HTMLElement = fixture.nativeElement.querySelector(selector);
      const listener = jest.fn();
      root.addEventListener('click', listener);
      return { root, listener };
    };
    const input = clicks('.input');
    const ancestor = clicks('.ancestor');

    directive.interactable.fire({
      type: 'dragstart',
      target,
      interaction: { pointerIsDown: true },
    } as never);
    expect(directive.previewRef.parentElement).toBe(input.root);
    directive.interactable.fire({ type: 'dragend', target } as never);

    input.root.click();
    ancestor.root.click();

    expect(input.listener).not.toHaveBeenCalled();
    expect(ancestor.listener).toHaveBeenCalledTimes(1);
  });
});

@Component({
  imports: [DraggableDirective, DragRootDirective],
  template: `<div tftDragRoot #inputRoot="tftDragRoot"></div>
    <div class="ancestor" tftDragRoot>
      <div
        tftDraggable
        [dragRoot]="inputRoot"
        [enableDragDefault]="false"
      ></div>
    </div>`,
})
class TwoRootsNoPreviewHostComponent {}

describe('DraggableDirective with two drag roots and no preview', () => {
  it('suppresses the click on the root the element stays in', async () => {
    const fixture = TestBed.createComponent(TwoRootsNoPreviewHostComponent);
    await fixture.whenStable();
    const directive = fixture.debugElement
      .query(By.directive(DraggableDirective))
      .injector.get(DraggableDirective);
    const target = directive.el.nativeElement;
    const ancestor: HTMLElement =
      fixture.nativeElement.querySelector('.ancestor');
    const listener = jest.fn();
    ancestor.addEventListener('click', listener);

    directive.interactable.fire({
      type: 'dragstart',
      target,
      interaction: { pointerIsDown: true },
    } as never);
    directive.interactable.fire({ type: 'dragend', target } as never);
    target.click();

    expect(listener).not.toHaveBeenCalled();
  });
});
