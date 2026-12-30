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
import { Dimensions, EdgeSigns, constrainSize, edgeSigns, resizedBox, sizeGrowth, toBoxAxes } from '../utils/resize-geometry';
import { AutoScrollDirective } from './auto-scroll.directive';
import { releaseInteractable } from '../utils/interactable';
import { autoScrollOptions } from '../utils/auto-scroll-options';
import { resolveScale } from '../utils/resolve-scale';
import { layoutSize } from '../utils/layout-size';

interface ActiveEdges {
  top: boolean;
  bottom: boolean;
  left: boolean;
  right: boolean;
}

// px. Browsers draw sizes to a fraction of this; anything more is a different size
const LAYOUT_ROUNDING = 0.5;
// Modifiers configured as resize options of their own, which interactjs applies when `modifiers` is empty
const PER_OPTION_MODIFIERS = ['snap', 'snapSize', 'snapEdges', 'restrict', 'restrictEdges', 'restrictSize'];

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
  el = inject<ElementRef<TftDragElement>>(ElementRef);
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
  /**
   * Degrees clockwise that the element's rotated ancestor is turned (the sum, if several are), read when
   * a resize starts. `size`, `position` and the box given to canResizeTo are in that ancestor's frame.
   * interactjs modifiers do not apply while it is set, and `edges` need handle selectors or elements,
   * because interactjs finds `true` edges on the upright bounds of the turned element
   */
  ancestorRotation = input(0);
  /**
   * The width and height being resized snap to the nearest multiple of this, in unscaled units. It is
   * the size that snaps, not the movement: 123 with a step of 5 becomes 125. Off when undefined or 0.
   * Does not apply when `enableResizeDefault` is false
   */
  resizeStep = input<number>();
  /**
   * Called with a proposed box in unscaled units. When it returns false the largest size toward the
   * pointer that passes is used instead. If the box fails already when the resize starts, its size
   * stays until the size the pointer asks for passes. It may be called several times per move, so keep
   * it cheap and free of side effects. Not called when `enableResizeDefault` is false.
   *
   * With interactjs's `aspectRatio` modifier, dragging a single edge keeps the ratio within this limit.
   * Dragging a corner does not: each dimension is limited on its own
   */
  canResizeTo = input<(box: ResizeBox) => boolean>();

  resizeStart = output<TftResizeEvent>();
  resizeMove = output<TftResizeEvent>();
  resizeInertiaStart = output<TftResizeEvent>();
  resizeEnd = output<TftResizeEvent>();

  defaultConfig: Partial<Interact.OrBoolean<ResizableOptions>> = {
    edges: { left: true, right: true, bottom: true, top: true },
  };
  registryId: string;
  interactable: Interactable;
  /** @deprecated unused, and will be removed in the next major version */
  dragRootEl: HTMLElement;
  _interactableId: string;

  private activeEdges: ActiveEdges = { left: false, right: false, top: false, bottom: false };
  // Top left and size of the box in unscaled units, captured at resizestart. Deltas are added to it
  // rather than to the element's measured size, because layout rounds what we write and that error
  // would grow with every move
  private box = { x: 0, y: 0, width: 0, height: 0 };
  // The box and dragged edges at resizestart
  private start: ResizeBox;
  private signs: EdgeSigns;
  // The dimension that follows the dragged one, once a resize has shown that there is one
  private linked: keyof Dimensions | undefined;
  // What the pointer asks for, kept apart from what the constraints let through so that a pointer going
  // past a limit and back picks up where it was. Upright on screen it is a box built from interactjs's
  // deltaRect, turned it is the growth since the start
  private unconstrained = { x: 0, y: 0, width: 0, height: 0 };
  private turnedGrowth: Dimensions | null = null;
  // Degrees from the screen's axes to the box's, captured at resizestart
  private screenAngle = 0;
  // Whether modifiers were ever set here, in which case a config without any has to clear them
  private setsModifiers = false;
  // A full turn is no turn; this also treats a missing rotation as none
  private turned = computed(() => !!(this.rotation() % 360 || this.ancestorRotation() % 360));
  // the resize `autoScroll` of a new interactable, to start from each time the config is applied
  private autoScrollDefaults: Interactable['options']['resize']['autoScroll'];
  private interactableSubscription: Subscription;
  private scrollEventsSubscription: Subscription;

  // Falls back to 1 when there is no tftAccountForScale, as the draggable does; sizes are divided by it
  scale = computed(() =>
    resolveScale(this.account_for_scale_dir, this.drag_root_dir?.account_for_scale_dir)
  );

  constructor() {
    this.dragRootEl = this.drag_root_dir?.el?.nativeElement || this._document.body;

    effect(() => {
      const config = this.resizeConfig();
      // read before the guard so that a first run without an interactable still tracks them
      this.resizeDisabled();
      this.turned();
      this.auto_scroll_dir?.autoScrollConfig();
      if (!this.interactable) return;
      // interactjs merges `edges` and `autoScroll` into those already set, so a dropped one would linger
      this.interactable.options.resize.edges = null;
      this.interactable.options.resize.autoScroll = { ...this.autoScrollDefaults };
      this.interactable.resizable(this.resizeOptions(config));
    });

    effect(() => {
      this.alignDimensionsWithInputs(this.width(), this.height());
    });
  }

  ngOnInit() {
    this.addResizePropertiesToElement(this.el.nativeElement);

    this.registryId = this.dropzone_dir?._registeredId() || DEFAULT_REGISTRY_ID;
    this._interactableId = this.draggable_dir?.interactableId || this.interactService.addDraggableToRegistry(this.registryId, this.interactableId());

    this.interactable = this.initiateResizeEvents(this.resizeConfig(), this.el.nativeElement);

    this.alignDimensionsWithInputs(this.width(), this.height());

    this.interactableSubscription = this.interactService
      .getInteractableState(this._interactableId, this.registryId)
      .subscribe();
  }

  ngOnDestroy() {
    releaseInteractable(this.interactable, this.el.nativeElement);
    this.scrollEventsSubscription?.unsubscribe();
    this.interactableSubscription.unsubscribe();
    this.interactService.destroyInteractable(this._interactableId, this.registryId);
  }

  resizeListener(event: ResizeEvent) {
    // interactjs works on the screen's axes, so for a turned box only the pointer movement is of use
    if (this.turnedGrowth) {
      this.resizeTurned(event.delta);
      return;
    }
    const scale = this.scale();
    const { deltaRect } = event;
    this.unconstrained.x += deltaRect.left / scale;
    this.unconstrained.y += deltaRect.top / scale;
    this.unconstrained.width += deltaRect.width / scale;
    this.unconstrained.height += deltaRect.height / scale;

    this.resizeUpright();
  }

  initiateResizeEvents(resizeConfig: Partial<Interact.OrBoolean<ResizableOptions>>, nativeElement: TftDragElement) {
    const interactable = this.draggable_dir?.interactable || interact(nativeElement);
    this.autoScrollDefaults = { ...interactable.options.resize.autoScroll };
    return interactable.resizable(this.resizeOptions(resizeConfig))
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
    const target = this.el.nativeElement;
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
    const element = this.el.nativeElement;
    // read on every resize: a draggable on the same element moves the box in between
    const state = this.interactService.dragRegistrySystem[this.registryId]?.[this._interactableId];
    const size = state?.size$.value;
    const position = state?.position$.value;
    const drawn = this.measureSize();
    // A position written to another element (a drag preview) says nothing about where this one is
    const { x, y } = position?.targetElement === element ? position : this.measurePosition();

    this.box = {
      x,
      y,
      width: this.isDrawnAs(size?.width, drawn.width) ? size.width : drawn.width,
      height: this.isDrawnAs(size?.height, drawn.height) ? size.height : drawn.height,
    };
    // a full turn is no turn, and a missing angle is none. Number() because a static attribute is a string
    const rotation = this.rotation() % 360 ? Number(this.rotation()) : 0;
    this.screenAngle = rotation + (this.ancestorRotation() % 360 || 0);
    this.start = { ...this.box, rotation };
    this.signs = edgeSigns(this.activeEdges);
    this.linked = undefined;
    this.unconstrained = { ...this.box };
    this.turnedGrowth = this.turned() ? { width: 0, height: 0 } : null;
  }

  /** Grows a turned box by a pointer movement given in viewport px on the screen's axes */
  private resizeTurned(movement: Point) {
    const { start, signs, turnedGrowth: growth } = this;
    const scale = this.scale();
    const scaled = { x: movement.x / scale, y: movement.y / scale };
    const added = sizeGrowth(toBoxAxes(scaled, this.screenAngle), signs);
    growth.width += added.width;
    growth.height += added.height;

    const target = { width: start.width + growth.width, height: start.height + growth.height };
    this.setBox(resizedBox(start, this.constrain(target, signs), signs));
  }

  /** Applies the box built from deltaRect, as far as the constraints allow */
  private resizeUpright() {
    const { start, unconstrained: target } = this;
    if (!this.resizeStep() && !this.canResizeTo()) {
      this.setBox(target);
      return;
    }
    this.detectLink();
    const size = this.constrain(target, this.signs, this.linked);
    const unchanged = size.width === target.width && size.height === target.height;
    this.setBox(unchanged ? target : resizedBox(start, size, this.signs));
  }

  /**
   * interactjs's aspectRatio changes the other dimension too, without adding its edge to event.edges.
   * The link and its side are kept once seen: a pointer back at the start size shows neither
   */
  private detectLink() {
    const { start, signs, unconstrained: target } = this;
    if (this.linked) return;
    if (!signs.y && target.height !== start.height) {
      this.linked = 'height';
      this.signs = { ...signs, y: target.y !== start.y ? -1 : 1 };
    } else if (!signs.x && target.width !== start.width) {
      this.linked = 'width';
      this.signs = { ...signs, x: target.x !== start.x ? -1 : 1 };
    }
  }

  private constrain(target: Dimensions, signs: EdgeSigns, linked?: keyof Dimensions) {
    return constrainSize({
      start: this.start,
      last: this.box,
      target,
      signs,
      linked,
      step: this.resizeStep(),
      canResizeTo: this.canResizeTo(),
    });
  }

  private setBox({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
    // Any edge can move a rotated box, the right and bottom included
    const moved = x !== this.box.x || y !== this.box.y;
    this.box = { x, y, width, height };
    this.applyBox(moved);
  }

  private resizeOptions(config: Partial<Interact.OrBoolean<ResizableOptions>>) {
    return {
      ...this.defaultConfig,
      ...config,
      ...this.modifierOptions(this.turned()),
      enabled: !this.resizeDisabled(),
      ...autoScrollOptions(this.auto_scroll_dir, config?.autoScroll),
    };
  }

  /** The `modifiers` to add to the resize options, none of which may apply to a turned box */
  private modifierOptions(turned: boolean) {
    const config = this.resizeConfig();
    const options = (typeof config === 'object' ? config : {}) as ResizableOptions;
    if (!turned && !options.modifiers && !this.setsModifiers) return {};
    this.setsModifiers = true;
    if (!turned) return { modifiers: options.modifiers ?? [] };

    const disabled = PER_OPTION_MODIFIERS.filter((name) => name in options).map(
      (name) => [name, { enabled: false }]
    );
    return { modifiers: [], ...Object.fromEntries(disabled) };
  }

  /**
   * Whether a size we wrote is the one on screen. It is more exact than the measured size, but CSS such
   * as max-width can draw another one, and a resize has to start from what is seen
   */
  private isDrawnAs(written: number | undefined, drawn: number): boolean {
    return Number.isFinite(written) && Math.abs(written - drawn) * this.pxPerUnit() < LAYOUT_ROUNDING;
  }

  /** The element's own size, in the unscaled css unit it is written in */
  private measureSize(): Dimensions {
    const { width, height } = layoutSize(this.el.nativeElement) ?? this.boundsSize();
    const pxPerUnit = this.pxPerUnit();
    return { width: width / pxPerUnit, height: height / pxPerUnit };
  }

  /** The size in px taken from the drawn bounds, for an element without a computed size */
  private boundsSize(): Dimensions {
    const { width, height } = this.el.nativeElement.getBoundingClientRect();
    // In em the font size already includes the scale (see tftApplyScale), so it is not divided out here
    const drawnScale = this.interactService.rootConfig?.cssDimensionUnit === 'em' ? 1 : this.scale();
    return { width: width / drawnScale, height: height / drawnScale };
  }

  /** What we write is in px, unless the css unit is em (see tftApplyScale) */
  private pxPerUnit(): number {
    if (this.interactService.rootConfig?.cssDimensionUnit !== 'em') return 1;
    return parseFloat(this._document.defaultView.getComputedStyle(this.el.nativeElement).fontSize);
  }

  /** The element's current `left` and `top`, in the css unit they are written in */
  private measurePosition(): Point {
    // The computed values already allow for the offset parent's border and scroll, margins and transforms
    const style = this._document.defaultView.getComputedStyle(this.el.nativeElement);
    const pxPerUnit = this.pxPerUnit();
    return {
      x: (parseFloat(style.left) || 0) / pxPerUnit,
      y: (parseFloat(style.top) || 0) / pxPerUnit,
    };
  }

  // The position is written only once the resize moves it, so that resizing from the right or bottom
  // leaves a box positioned by CSS alone
  private applyBox(moved: boolean) {
    const element = this.el.nativeElement;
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
      if (!this.enableResizeDefault()) return;
      if (this.turnedGrowth) {
        this.resizeTurned({ x: scrollLeft, y: scrollTop });
        return;
      }
      const scale = this.scale();
      const deltaHeight = scrollTop * (this.activeEdges.top ? -1 : this.activeEdges.bottom ? 1 : 0);
      const deltaWidth = scrollLeft * (this.activeEdges.left ? -1 : this.activeEdges.right ? 1 : 0);

      const deltaX = this.activeEdges.left ? (scrollLeft / scale) : 0;
      const deltaY = this.activeEdges.top ? (scrollTop / scale) : 0;
      this.unconstrained.width += deltaWidth / scale;
      this.unconstrained.height += deltaHeight / scale;
      this.unconstrained.x += deltaX;
      this.unconstrained.y += deltaY;
      this.resizeUpright();
    });
  }
}
