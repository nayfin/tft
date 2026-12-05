import { Component, Injector, afterNextRender, inject, signal } from '@angular/core';
import { TftGestureEvent, DragRootDirective, DropzoneDirective, AccountForScaleDirective, GesturableDirective, ResizableDirective, DraggableDirective } from '@tft/interact';

/**
 * The scale stays between these. At 0.2 the 1600em board is 320px and the draggable 16px, still big enough to grab;
 * at 5 the draggable is 400px, already a large part of the screen. Both keep the scale positive, which the font-size
 * and the drag maths (they divide by the scale) need.
 */
const MIN_SCALE = 0.2;
const MAX_SCALE = 5;

function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));
}

/** The nearest ancestor that scrolls, or the document's scrolling element. */
function scrollParent(element: HTMLElement): Element {
  for (let el = element.parentElement; el; el = el.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(el);
    const scrolls = /auto|scroll/.test(overflowX + overflowY);
    if (scrolls && (el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth)) {
      return el;
    }
  }
  return document.scrollingElement ?? document.documentElement;
}

@Component({
    selector: 'tft-pinch-to-zoom',
    templateUrl: './pinch-to-zoom.component.html',
    styleUrls: ['./pinch-to-zoom.component.scss'],
    imports: [DragRootDirective, DropzoneDirective, AccountForScaleDirective, GesturableDirective, ResizableDirective, DraggableDirective]
})
export class PinchToZoomComponent {
  private readonly injector = inject(Injector);

  readonly scale = signal(1);

  onGestureMove(event: TftGestureEvent) {
    this.scale.update((scale) => clampScale(scale + (event?.interactEvent?.ds || 0)));
  }

  onGestureStart(event: TftGestureEvent) {
    this.scale.update((scale) => clampScale(scale + (event?.interactEvent?.ds || 0)));
  }

  onGestureEnd(event: TftGestureEvent) {
    console.log('end', {scale: this.scale(), event });
  }

  // handles mousewheel and trackpad pinch to zoom
  handleMouseWheel(event: WheelEvent) {
    if (event.ctrlKey) {
      event.preventDefault();
      const previous = this.scale();
      // Divides the wheel delta into a zoom step: a mouse notch (deltaY of about 100) scales by e^0.5, about 1.65,
      // and a trackpad pinch, which sends many small deltas, zooms smoothly. Multiplying keeps the scale positive.
      const scale = clampScale(previous * Math.exp(-event.deltaY / 200));
      this.scale.set(scale);
      this.keepPointUnderCursor(event, scale / previous);
    }
  }

  /**
   * The zoom changes the board's font-size, so everything grows away from the board's top left corner. Scrolling by
   * the growth of the cursor's offset into the board keeps the point under the cursor where it was.
   */
  private keepPointUnderCursor(event: WheelEvent, factor: number) {
    if (factor === 1) {
      return;
    }
    const board = event.currentTarget as HTMLElement;
    const rect = board.getBoundingClientRect();
    const dx = (event.clientX - rect.left) * (factor - 1);
    const dy = (event.clientY - rect.top) * (factor - 1);
    // After the new font-size is rendered, so the scroll container has grown (or shrunk) to fit the board
    afterNextRender(() => scrollParent(board).scrollBy(dx, dy), { injector: this.injector });
  }
}
