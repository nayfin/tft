import { Directive, ElementRef, OnInit, OnDestroy, output, input, inject, effect, signal, computed, Renderer2 } from '@angular/core';
import interact from 'interactjs';
import { DropFunctionChecker, DropzoneOptions, Interactable } from '@interactjs/types/index';
import { InteractService } from '../services/interact.service';
import { InteractableRegistry, NgDragEvent, NgDropEvent, TftDragElement, TftDropEvent } from '../models';
import { releaseInteractable } from '../utils/interactable';
import { drawnSize } from '../utils/layout-size';
import { fromZoneMiddle, middleOf, rotationOfZone, zoneRotations } from '../utils/zone-rotation';
import { AccountForScaleDirective } from './account-for-scale.directive';

export type PositionOption = 'relative' | 'absolute' | 'fixed' | 'static' | 'sticky' | 'unset' | 'inherit' | 'initial' | 'revert';

@Directive({
  selector: '[tftDropzone]',
  standalone: true,
  host: {
    '[id]': '_registeredId()',
    '[style.position]': 'position()',
  },
})
export class DropzoneDirective implements OnInit, OnDestroy {
  el = inject<ElementRef<HTMLElement>>(ElementRef);
  private renderer = inject(Renderer2);
  private interactService = inject(InteractService);
  private account_for_scale_dir = inject(AccountForScaleDirective, { optional: true });

  dropzoneId = input<string>();
  dropzoneConfig = input<DropzoneOptions>({});
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dropzoneData = input<any>();
  position = input<PositionOption>('relative');
  /**
   * The zone's angle on screen in degrees clockwise: its own plus its ancestors'. Apart from `rotation` on
   * tftResizable, which can be on the same element
   */
  zoneRotation = input(0);

  dropActivate = output<TftDropEvent>();
  dragEnter = output<TftDropEvent>();
  dragLeave = output<TftDropEvent>();
  dragDrop = output<TftDropEvent>();

  dropzone: Interactable;
  private registry: InteractableRegistry;
  /** The actual registered ID — may differ from the dropzoneId input if none was provided. Drives [id] host binding. */
  _registeredId = signal<string>(null);

  scale = computed(() => this.account_for_scale_dir?.scale());

  /** Items that may have this zone as their `dropTarget` */
  private readonly enteredItems = new Set<TftDragElement>();
  private destroyed = false;

  ngOnInit() {
    zoneRotations.set(this.el.nativeElement, () => this.zoneRotation());
    this.dropzone = this.connectDropzoneEvents(this.el.nativeElement, this.dropzoneConfig());
    this._registeredId.set(this.interactService.addRegistryToSystem(this.dropzoneId()));
    this.registry = this.interactService.dragRegistrySystem[this._registeredId()];
  }

  ngOnDestroy() {
    // interactjs keeps testing the zone until a running drag ends, see `checkDrop`
    this.destroyed = true;
    this.enteredItems.forEach((item) => this.clearDropTarget(item));
    this.enteredItems.clear();
    zoneRotations.delete(this.el.nativeElement);
    releaseInteractable(this.dropzone, this.el.nativeElement);
    this.interactService.removeRegistry(this._registeredId(), this.registry);
  }

  constructor() {
    effect(() => {
      const config = this.dropzoneConfig();
      if (!this.dropzone) return;
      this.dropzone.dropzone(this.dropzoneOptions(config));
    });
  }

  /**
   * Connects element to interact's dropzone events and returns a reference to the interactable
   */
  connectDropzoneEvents(nativeElement, dropzoneConfig: DropzoneOptions) {
    return interact(nativeElement).dropzone(this.dropzoneOptions(dropzoneConfig))
      .on('dropactivate', (event: NgDropEvent) => {
        this.dropActivate.emit(this.mapDropzoneEvent(event));
      })
      .on('dragenter', (event: NgDropEvent) => {
        this.renderer.setProperty(event.relatedTarget, 'dropTarget', this);
        // an item removed while in the zone gets no `dragleave`
        this.enteredItems.forEach((item) => {
          if (!item.isConnected) this.enteredItems.delete(item);
        });
        this.enteredItems.add(event.relatedTarget as TftDragElement);
        this.dragEnter.emit(this.mapDropzoneEvent(event));
      })
      .on('dragleave', (event: NgDropEvent) => {
        // the zone's outputs can no longer emit
        if (this.destroyed) return;
        this.clearDropTarget(event.relatedTarget as TftDragElement);
        this.enteredItems.delete(event.relatedTarget as TftDragElement);
        this.dragLeave.emit(this.mapDropzoneEvent(event));
      })
      .on('drop', (event: NgDropEvent) => {
        this.dragDrop.emit(this.mapDropzoneEvent(event));
      });
  }

  private clearDropTarget(item: TftDragElement) {
    if (item.dropTarget === this) {
      this.renderer.setProperty(item, 'dropTarget', null);
    }
  }

  /** The config with our drop checker in place of the app's, which the checker calls */
  private dropzoneOptions(config: DropzoneOptions): DropzoneOptions {
    // interactjs also takes `true` / `false`, to enable or disable
    if (typeof config === 'boolean') {
      return { enabled: config, checker: this.checkDrop };
    }
    return config && { ...config, checker: this.checkDrop };
  }

  private checkDrop: DropFunctionChecker = (
    dragEvent,
    event,
    dropped,
    dropzone,
    dropElement,
    draggable,
    draggableElement
  ) => {
    if (this.destroyed) return false;
    const result =
      this.turnedDropCheck(dragEvent, dropzone, dropElement, draggableElement) ??
      dropped;
    const appChecker = this.dropzoneConfig()?.checker;
    return appChecker
      ? appChecker(dragEvent, event, result, dropzone, dropElement, draggable, draggableElement)
      : result;
  };

  /** Null when interactjs's own result stands: the zone is not turned, or the overlap is numeric */
  private turnedDropCheck(
    dragEvent: NgDragEvent,
    dropzone: Interactable,
    zoneElement: Element,
    draggableElement: Element
  ): boolean | null {
    const rotation = rotationOfZone(zoneElement);
    const { overlap } = dropzone.options.drop;
    if (!rotation || typeof overlap === 'number') return null;

    let point = { x: dragEvent.clientX, y: dragEvent.clientY };
    if (overlap === 'center') {
      // the source is hidden while its preview is dragged
      const dragged =
        (draggableElement as TftDragElement).dragRef?.previewRef ??
        draggableElement;
      point = middleOf(dragged.getBoundingClientRect());
    }
    const bounds = zoneElement.getBoundingClientRect();
    // a hidden zone has no bounds, but can still have a computed size
    if (!bounds.width || !bounds.height) return false;
    const { x, y } = fromZoneMiddle(point, bounds, rotation);
    const size =
      drawnSize(
        zoneElement,
        this.scale() || 1,
        this.interactService.rootConfig?.cssDimensionUnit
      ) ?? bounds;
    return Math.abs(x) <= size.width / 2 && Math.abs(y) <= size.height / 2;
  }

  /**
   * Maps the drop event emitted by interact to something a little easier to use
   */
  mapDropzoneEvent(event: NgDropEvent): TftDropEvent {
    const zoneElement = event.target;
    // there is no preview when the draggable's `enableDragDefault` is false
    const dragElement = (event.relatedTarget?.dragRef?.previewRef ?? event.relatedTarget) as TftDragElement;
    const scale = this.scale();
    const positionInDropTarget = zoneElement && dragElement
      ? this.interactService.calculatePositionInElement(zoneElement, dragElement, scale)
      : null;
    return {
      interactEvent: event,
      dragRef: dragElement.dragRef,
      dragOrigin: dragElement.dragOrigin,
      dropTarget: event.relatedTarget.dropTarget,
      positionInDropTarget,
    };
  }
}
