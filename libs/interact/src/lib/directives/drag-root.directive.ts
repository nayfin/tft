import { AccountForScaleDirective } from './account-for-scale.directive';
import { DestroyRef, Directive, ElementRef, inject, Renderer2 } from '@angular/core';

/**
 * Use this directive to select which element to attach the element to while dragging
 * @example <div tftDragRoot><div tftDraggable> </div> </div>
 * @note this directive will overwrite any style transformations (e.g. transform: scale(2); )
 */
@Directive({
  selector: '[tftDragRoot]',
  exportAs: 'tftDragRoot',
  standalone: true,
})
export class DragRootDirective {
  el = inject<ElementRef<HTMLElement>>(ElementRef);
  // This is used when passing a dragRoot as in input to a draggable element that not a child of that dragRoot
  // It allows the the interact service to check if the drag root has some scaling applied to it and account for it when the component is dragged
  account_for_scale_dir? = inject(AccountForScaleDirective, { optional: true, self: true });

  private _suppressNextClick = false;

  constructor() {
    const renderer = inject(Renderer2);
    // Capture phase, which `host` listeners do not support: the click must be stopped before any (click)
    // binding on this element or its children, and a press must be seen even if a child stops its propagation
    const listen = (eventName: string, handler: (event: Event) => void) =>
      renderer.listen(this.el.nativeElement, eventName, handler, { capture: true });

    const unlisteners = [
      // Suppresses the spurious click that fires after a drag ends when the clone (a direct child of
      // this element) receives the pointerup and bubbles the event up.
      listen('click', (event) => {
        if (!this._suppressNextClick) return;
        this._suppressNextClick = false;
        event.stopImmediatePropagation();
      }),
      // The spurious click arrives before any new pointer or key press, so a press ends the suppression.
      // Without this, a drag that produces no click here would swallow the user's next one.
      // Keep the braces: Renderer2 prevents the default action when a handler returns false
      listen('pointerdown', () => { this._suppressNextClick = false; }),
      // Enter and Space click a button with no pointer press
      listen('keydown', () => { this._suppressNextClick = false; }),
    ];
    inject(DestroyRef).onDestroy(() => unlisteners.forEach((unlisten) => unlisten()));
  }

  /**
   * Called by DraggableDirective on dragend to suppress the spurious click that
   * fires when the drag clone (appended as a direct child of this element) receives
   * the pointerup and bubbles a click event up to this element.
   */
  suppressNextClick() {
    this._suppressNextClick = true;
  }
}
