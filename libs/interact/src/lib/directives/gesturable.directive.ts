import { Directive, ElementRef, OnInit, OnDestroy, output, input, inject, effect, Renderer2 } from '@angular/core';
import interact from 'interactjs';
import { DraggableOptions, GesturableOptions, Interactable, GestureEvent } from '@interactjs/types/index';
import { Observable } from 'rxjs';
import { TftCoords, TftGestureEvent } from '../models';
import { DraggableDirective } from '../directives';
import { releaseInteractable } from '../utils/interactable';

/** @dynamic */
@Directive({
  selector: '[tftGesturable]',
  standalone: true,
  host: {
    // '[style.touch-action]': 'gestureDisabled() ? "auto" : "none"',
  },
})
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export class GesturableDirective<D = any> implements OnInit, OnDestroy {
  el = inject(ElementRef);
  private draggable_dir = inject(DraggableDirective, { optional: true });
  private renderer = inject(Renderer2);

  gesturableId = input<string>();
  gestureDisabled = input(false);
  gestureConfig = input<Partial<Interact.OrBoolean<DraggableOptions>>>();

  gestureStart = output<TftGestureEvent>();
  gestureMove = output<TftGestureEvent>();
  gestureEnd = output<TftGestureEvent>();

  interactableState: Observable<TftCoords>;
  interactable: Interactable;

  constructor() {
    // not a host binding: without an id that would overwrite the element's own, or a dropzone's
    effect(() => {
      const id = this.gesturableId();
      if (id != null) this.renderer.setProperty(this.el.nativeElement, 'id', id);
    });
    effect(() => {
      this.gestureConfig(); this.gestureDisabled();
      if (!this.interactable) return;
      this.setGestureConfig();
    });
  }

  ngOnInit() {
    this.interactable = this.initiateGestureEvents(this.gestureConfig(), this.el.nativeElement);
    this.setGestureConfig();
  }

  ngOnDestroy() {
    releaseInteractable(this.interactable, this.el.nativeElement);
  }

  setGestureConfig() {
    const enabled = !this.gestureDisabled();
    const gestureConfig = { ...this.gestureConfig(), enabled };
    this.interactable.gesturable(gestureConfig);
  }

  initiateGestureEvents(gestureConfig: Partial<Interact.OrBoolean<GesturableOptions>>, nativeElement: HTMLElement) {
    const defaultConfig: GesturableOptions = {
      enabled: !this.gestureDisabled(),
    };
    const interactable = this.draggable_dir?.interactable || interact(nativeElement);

    return interactable.gesturable({ ...defaultConfig, ...gestureConfig })
      .on('gesturestart', (event: GestureEvent) => {
        this.gestureStart.emit({ gestureRef: this, interactEvent: event });
      })
      .on('gesturemove', (event: GestureEvent) => {
        this.gestureMove.emit({ gestureRef: this, interactEvent: event });
      })
      .on('gestureend', (event: GestureEvent) => {
        this.gestureEnd.emit({ gestureRef: this, interactEvent: event });
      });
  }
}
