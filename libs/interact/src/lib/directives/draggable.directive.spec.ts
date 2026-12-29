import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TftResizeEvent } from '../models';
import { DragPreviewDirective } from './drag-preview.directive';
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
