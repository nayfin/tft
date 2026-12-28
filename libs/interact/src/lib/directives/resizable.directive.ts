import { Directive, OnInit, OnDestroy, ElementRef, output, input, effect, computed, Renderer2, DOCUMENT, inject } from '@angular/core';

import interact from 'interactjs';
import { InteractService } from '../services/interact.service';
import { ResizableOptions, ResizeEvent, Interactable, Point } from '@interactjs/types/index';
import { Subscription } from 'rxjs';
import { DraggableDirective } from './draggable.directive';
import { DropzoneDirective } from './dropzone.directive';
import { DragRootDirective } from './drag-root.directive';
import { AccountForScaleDirective } from './account-for-scale.directive';
import { NgResizeEvent, TftResizeEvent, DEFAULT_REGISTRY_ID, TftDragElement, ResizeBox } from '../models';
import { Dimensions, EdgeSigns, edgeSigns, resizedBox, sizeGrowth, toBoxAxes } from '../utils/resize-geometry';
import { AutoScrollDirective } from './auto-scroll.directive';

interface ActiveEdges {
  top: boolean;
  bottom: boolean;
  left: boolean;
  right: boolean;
}

// Modifiers configured as resize options of their own, which interactjs applies when `modifiers` is empty
const PER_OPTION_MODIFIERS = ['snap', 'snapSize', 'snapEdges', 'restrict', 'restrictEdges', 'restrictSize'];

/** @dynamic */
@Directive({
  selector: '[tftResizable]',
  standalone: true,
  host: {
    // prevents touch events from colliding with mouse events on touch screen
    '[style.touch-action]': 'resizeDisabled() ? "auto" : "none"',
    // default to absolute here to accommodate likely use cases
    '[style.position]': 'position()',
    // follows interactjs suggested practices
    '[style.box-sizing]': '"border-box"',
  },
})
export class ResizableDirective implements OnInit, OnDestroy {
  el = inject(ElementRef);
  private _document = inject<Document>(DOCUMENT);
  private interactService = inject(InteractService);
  private renderer = inject(Renderer2);
  private drag_root_dir = inject(DragRootDirective, { optional: true });
  account_for_scale_dir? = inject(AccountForScaleDirective, { optional: true });
  private draggable_dir = inject(DraggableDirective, { optional: true });
  private dropzone_dir = inject(DropzoneDirective, { optional: true, skipSelf: true });
  auto_scroll_dir? = inject(AutoScrollDirective, { optional: true, skipSelf: true });

  enableResizeDefault = input(true);
  position = input('absolute');
  resizeConfig = input<Partial<Interact.OrBoolean<ResizableOptions>>>();
  interactableId = input<string>();

  width = input<number>();
  height = input<number>();
  resizeDisabled = input(false);
  /**
   * Degrees clockwise that the box is turned about its center, read when a resize starts. The directive
   * does not turn anything: rotate a wrapper inside the host, with the resize handles in it, and leave
   * the host itself unrotated. interactjs modifiers do not apply while the box is rotated
   */
  rotation = input(0);

  resizeStart = output<TftResizeEvent>();
  resizeMove = output<TftResizeEvent>();
  resizeInertiaStart = output<TftResizeEvent>();
  resizeEnd = output<TftResizeEvent>();

  defaultConfig: Partial<Interact.OrBoolean<ResizableOptions>> = {
    edges: { left: true, right: true, bottom: true, top: true },
  };
  registryId: string;
  interactable: Interactable;
  dragRootEl: HTMLElement;
  _interactableId: string;

  private activeEdges: ActiveEdges = { left: false, right: false, top: false, bottom: false };
  // Top left and size of the box in unscaled units, captured at resizestart. Deltas are added to it
  // rather than to the element's measured size, because layout rounds what we write and that error
  // would grow with every move
  private box = { x: 0, y: 0, width: 0, height: 0 };
  // Set while resizing a rotated box. The growth is what the pointer asks for since the start, kept
  // apart from the applied size so that a pointer going past a limit and back picks up where it was
  private rotatedResize: { start: ResizeBox; signs: EdgeSigns; growth: Dimensions } | null = null;
  // Whether modifiers were ever set here, in which case a config without any has to clear them
  private setsModifiers = false;
  // A full turn is no turn; this also treats a missing rotation as none
  private rotated = computed(() => !!(this.rotation() % 360));
  private interactableSubscription: Subscription;
  private scrollEventsSubscription: Subscription;

  // Falls back to 1 when there is no tftAccountForScale, as the draggable does; sizes are divided by it
  scale = computed(() =>
    this.account_for_scale_dir?.scale() || this.drag_root_dir?.account_for_scale_dir?.scale() || 1
  );

  constructor() {
    this.dragRootEl = (this.drag_root_dir?.el?.nativeElement as HTMLElement) || this._document.body;

    effect(() => {
      const config = this.resizeConfig();
      const enabled = !this.resizeDisabled();
      const rotated = this.rotated();
      if (!this.interactable) return;
      this.interactable.resizable({ ...config, ...this.modifierOptions(rotated), enabled });
    });

    effect(() => {
      this.alignDimensionsWithInputs(this.width(), this.height());
    });
  }

  ngOnInit() {
    this.addResizePropertiesToElement(this.el.nativeElement);

    this.registryId = this.dropzone_dir?._registeredId() || DEFAULT_REGISTRY_ID;
    this._interactableId = this.draggable_dir?.interactableId || this.interactService.addDraggableToRegistry(this.registryId, this.interactableId());

    this.interactable = this.initiateResizeEvents(
      { ...this.defaultConfig, ...this.resizeConfig() },
      this.el.nativeElement
    );

    this.alignDimensionsWithInputs(this.width(), this.height());

    this.interactableSubscription = this.interactService
      .getInteractableState(this._interactableId, this.registryId)
      .subscribe();
  }

  ngOnDestroy() {
    this.interactableSubscription.unsubscribe();
    this.interactService.destroyInteractable(this._interactableId, this.registryId);
  }

  resizeListener(event: ResizeEvent) {
    // interactjs works on the screen's axes, so for a rotated box only the pointer movement is of use
    if (this.rotatedResize) {
      this.resizeRotated(event.delta);
      return;
    }
    const scale = this.scale();
    const { deltaRect } = event;
    this.box.x += deltaRect.left / scale;
    this.box.y += deltaRect.top / scale;
    this.box.width += deltaRect.width / scale;
    this.box.height += deltaRect.height / scale;

    this.applyBox(deltaRect.left !== 0 || deltaRect.top !== 0);
  }

  initiateResizeEvents(resizeConfig: Partial<Interact.OrBoolean<ResizableOptions>>, nativeElement: TftDragElement) {
    const defaultResizeConfig = {
      ...resizeConfig,
      ...this.modifierOptions(this.rotated()),
      enabled: !this.resizeDisabled(),
      ...(this.auto_scroll_dir && {
        autoScroll: {
          ...this.auto_scroll_dir.autoScrollConfig(),
          container: this.auto_scroll_dir.el.nativeElement as HTMLElement,
        },
      }),
    };
    const interactable = this.draggable_dir?.interactable || interact(nativeElement);
    return interactable.resizable(defaultResizeConfig)
      .on('resizestart', (event: NgResizeEvent) => {
        this.activeEdges = event.edges as ActiveEdges;
        this.captureBox();
        if (this.auto_scroll_dir) {
          this.subscribeToScrollEvents();
        }
        this.resizeStart.emit(this.mapResizeEvent(event));
      })
      .on('resizemove', (event: NgResizeEvent) => {
        if (this.enableResizeDefault()) {
          this.resizeListener(event);
        }
        this.resizeMove.emit(this.mapResizeEvent(event));
      })
      .on('resizeinertiastart', (event: NgResizeEvent) => this.resizeInertiaStart.emit(this.mapResizeEvent(event)))
      .on('resizeend', (event: NgResizeEvent) => {
        if (this.auto_scroll_dir) {
          this.scrollEventsSubscription.unsubscribe();
        }
        this.activeEdges = { left: false, right: false, top: false, bottom: false };
        this.resizeEnd.emit(this.mapResizeEvent(event));
      });
  }

  mapResizeEvent(event: NgResizeEvent): TftResizeEvent {
    const target = this.el.nativeElement as TftDragElement;
    const relatedTarget = this.draggable_dir?.dropzone_dir?.el.nativeElement;
    const scale = this.scale();
    const positionInDropTarget = target && relatedTarget
      ? this.interactService.calculatePositionInElement(relatedTarget, target, scale)
      : null;
    // When the directive applies the resize its own numbers are exact. Otherwise only the DOM knows
    const applied = this.enableResizeDefault();
    return {
      interactEvent: event,
      resizeRef: this,
      dragRef: this.draggable_dir,
      dragOrigin: this.dropzone_dir,
      dropTarget: this.el.nativeElement.dropTarget,
      positionInDropTarget,
      size: applied
        ? { width: this.box.width, height: this.box.height }
        : { width: target.clientWidth / scale, height: target.clientHeight / scale },
      position: applied ? { x: this.box.x, y: this.box.y } : this.measurePosition(),
    };
  }

  private captureBox() {
    const element: TftDragElement = this.el.nativeElement;
    // read on every resize: a draggable on the same element moves the box in between
    const state = this.interactService.dragRegistrySystem[this.registryId]?.[this._interactableId];
    const size = state?.size$.value;
    const position = state?.position$.value;
    const rect = element.getBoundingClientRect();
    const scale = this.scale();
    // A position written to another element (a drag preview) says nothing about where this one is
    const { x, y } = position?.targetElement === element ? position : this.measurePosition();

    this.box = {
      x,
      y,
      width: Number.isFinite(size?.width) ? size.width : rect.width / scale,
      height: Number.isFinite(size?.height) ? size.height : rect.height / scale,
    };
    this.rotatedResize = this.rotated()
      ? {
          start: { ...this.box, rotation: this.rotation() },
          signs: edgeSigns(this.activeEdges),
          growth: { width: 0, height: 0 },
        }
      : null;
  }

  /** Grows a rotated box by a pointer movement given in viewport px on the screen's axes */
  private resizeRotated(movement: Point) {
    const { start, signs, growth } = this.rotatedResize;
    const scale = this.scale();
    const scaled = { x: movement.x / scale, y: movement.y / scale };
    const added = sizeGrowth(toBoxAxes(scaled, start.rotation), signs);
    growth.width += added.width;
    growth.height += added.height;

    const size = {
      width: signs.x ? Math.max(0, start.width + growth.width) : start.width,
      height: signs.y ? Math.max(0, start.height + growth.height) : start.height,
    };
    const { x, y, width, height } = resizedBox(start, size, signs);
    // Any edge can move a rotated box, the right and bottom included
    const moved = x !== this.box.x || y !== this.box.y;
    this.box = { x, y, width, height };
    this.applyBox(moved);
  }

  /** The `modifiers` to add to the resize options, none of which may apply to a rotated box */
  private modifierOptions(rotated: boolean) {
    const config = this.resizeConfig();
    const options = (typeof config === 'object' ? config : {}) as ResizableOptions;
    if (!rotated && !options.modifiers && !this.setsModifiers) return {};
    this.setsModifiers = true;
    if (!rotated) return { modifiers: options.modifiers ?? [] };

    const disabled = PER_OPTION_MODIFIERS.filter((name) => name in options).map(
      (name) => [name, { enabled: false }]
    );
    return { modifiers: [], ...Object.fromEntries(disabled) };
  }

  /** The element's current `left` and `top`, in the css unit they are written in */
  private measurePosition(): Point {
    // The computed values already allow for the offset parent's border and scroll, margins and transforms
    const style = this._document.defaultView.getComputedStyle(this.el.nativeElement);
    // They are in px, which is what we write unless the unit is em (see tftApplyScale)
    const pxPerUnit =
      this.interactService.rootConfig?.cssDimensionUnit === 'em' ? parseFloat(style.fontSize) : 1;
    return {
      x: (parseFloat(style.left) || 0) / pxPerUnit,
      y: (parseFloat(style.top) || 0) / pxPerUnit,
    };
  }

  // The position is written only once the resize moves it, so that resizing from the right or bottom
  // leaves a box positioned by CSS alone
  private applyBox(moved: boolean) {
    const element: TftDragElement = this.el.nativeElement;
    const { x, y, width, height } = this.box;
    this.interactService.updateSize(
      this._interactableId,
      this.registryId,
      { deltaX: 0, deltaY: 0, width, height },
      element
    );
    if (moved) {
      this.interactService.updatePosition(this._interactableId, this.registryId, { x, y }, element);
    }
  }

  alignDimensionsWithInputs(width: number, height: number) {
    this.interactService.updateSize(
      this._interactableId,
      this.registryId,
      { deltaX: 0, deltaY: 0, width, height },
      this.el.nativeElement
    );
  }

  addResizePropertiesToElement(nativeElement: TftDragElement) {
    this.renderer.setProperty(nativeElement, 'resizeRef', this);
  }

  subscribeToScrollEvents() {
    this.scrollEventsSubscription = this.auto_scroll_dir.scrollDeltaObserver.subscribe(({ scrollLeft, scrollTop }) => {
      if (this.rotatedResize) {
        this.resizeRotated({ x: scrollLeft, y: scrollTop });
        return;
      }
      const scale = this.scale();
      const deltaHeight = scrollTop * (this.activeEdges.top ? -1 : this.activeEdges.bottom ? 1 : 0);
      const deltaWidth = scrollLeft * (this.activeEdges.left ? -1 : this.activeEdges.right ? 1 : 0);

      const deltaX = this.activeEdges.left ? (scrollLeft / scale) : 0;
      const deltaY = this.activeEdges.top ? (scrollTop / scale) : 0;
      this.box.width += deltaWidth / scale;
      this.box.height += deltaHeight / scale;
      this.box.x += deltaX;
      this.box.y += deltaY;
      this.applyBox(deltaX !== 0 || deltaY !== 0);
    });
  }
}
