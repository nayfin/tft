
import { Injectable, Renderer2, RendererFactory2, inject } from '@angular/core';
import { BehaviorSubject, Observable, combineLatest } from 'rxjs';
import { tap, map, shareReplay } from 'rxjs/operators';
import {
  TftCoords, Delta, Size, Position, InteractableRegistry,
  defaultPosition, defaultSize, defaultDelta, DEFAULT_REGISTRY_ID, TftDragElement, TftResizeElement, INTERACT_ROOT_CONFIG, InteractRootConfig, CssDimensionUnit
} from '../models';
import { drawnSize } from '../utils/layout-size';
import { fromZoneMiddle, middleOf, rotationOfZone } from '../utils/zone-rotation';



@Injectable({providedIn: 'root'})
export class InteractService {
  rootConfig = inject(INTERACT_ROOT_CONFIG, { optional: true });


  private _interactableIndex = 0;
  private _dropzoneIndex = 0;
  private renderer: Renderer2 = inject(RendererFactory2).createRenderer(null, null);

  // TODO: consider using Map here
  readonly dragRegistrySystem: { [key: string]: InteractableRegistry } = { };
  /** How many dropzones share each registry */
  private zoneCounts = new WeakMap<InteractableRegistry, number>();
  private cssUnit: CssDimensionUnit = this.rootConfig?.cssDimensionUnit || 'px';

  addDeltaToPosition(delta: Delta, position: Position) {
    return {
      x: delta.deltaX + position.x,
      y: delta.deltaY + position.y,
      targetElement: position.targetElement || delta.targetElement
    }
  }

  addRegistryToSystem(customRegistryId: string | null = null) {
    const registryId = customRegistryId || this.createDropzoneId(this._dropzoneIndex++);
    // dropzones with the same id share the registry, so its draggables keep their state
    if (!Object.prototype.hasOwnProperty.call(this.dragRegistrySystem, registryId)) {
      this.dragRegistrySystem[registryId] = {};
    }
    const registry = this.dragRegistrySystem[registryId];
    this.zoneCounts.set(registry, (this.zoneCounts.get(registry) ?? 0) + 1);
    return registryId;
  }

  /** Removes a dropzone's registry, once no other dropzone shares it */
  removeRegistry(registryId: string, registry: InteractableRegistry) {
    // a dropzone destroyed before it initialized has none
    if (!registry) return;
    const others = (this.zoneCounts.get(registry) ?? 1) - 1;
    this.zoneCounts.set(registry, others);
    if (!others && this.dragRegistrySystem[registryId] === registry) {
      delete this.dragRegistrySystem[registryId];
    }
  }

  addDraggableToRegistry(customRegistryId = null, interactableId: string | null = null ) {
    const registryId = customRegistryId || DEFAULT_REGISTRY_ID;
    // if we pass an id to createInteractableId then it is used when creating the interactable
    // and returned, otherwise a new id is created for the draggable.
    const key = this.createInteractableId(interactableId );
    if (!Object.prototype.hasOwnProperty.call(this.dragRegistrySystem, registryId)) {
      this.dragRegistrySystem[registryId] = {};
    }
    this.dragRegistrySystem[registryId][key] = this.createInteractableState(defaultPosition, defaultSize, defaultDelta);
    return key
  }

  destroyInteractable(interactableId: string, registryId = DEFAULT_REGISTRY_ID) {
    // a parent dropzone can be destroyed, and take its registry with it, before its children
    const interactableSystem = this.dragRegistrySystem[registryId]?.[interactableId];
    if(interactableSystem) {
      // unsubscribe from all the subscriptions if they're subscriptions
      for (const propName in interactableSystem)  {
        const prop = interactableSystem[propName];
        if (prop.unsubscribe && typeof prop.unsubscribe === 'function' ) {
          prop.unsubscribe();
        }
      }
      delete this.dragRegistrySystem[registryId][interactableId];
    }
  }

  subscribeToInteractable(interactableId: string, registryId = DEFAULT_REGISTRY_ID) {
    return this.dragRegistrySystem[registryId][interactableId];
  }

  createInteractableState(initialPosition: Position, initialSize: Size, initialDelta: Delta ) {

    const deltas$ = new BehaviorSubject(initialDelta);
    // tracks the size of the element
    const size$ = new BehaviorSubject({...initialSize, ...initialDelta});
    // Stream of positions as they change
    const position$ = new BehaviorSubject(initialPosition);

    // All draggable data mapped together
    const interactable$: Observable<TftCoords> = combineLatest([
      size$.pipe(
        tap(({deltaX, deltaY, width, height, targetElement}) => {
          this.setElementSize(width, height, targetElement);
          // only reposition if necessary i.e when resizing left or up
          if(deltaX || deltaY) {
            deltas$.next({deltaX, deltaY, targetElement});
          }
        })
      ),
      deltas$.pipe(
        tap((delta) => {
          const position = position$.value;
          const newPosition = this.addDeltaToPosition(delta, position);
          position$.next(newPosition);
        })
      ),
      position$.pipe(
        tap( position => {
          this.setElementTransform(position.x, position.y, position);
        })
      )
      ]).pipe(
      shareReplay(1),
      map( ([size, deltas, position]): TftCoords=> {
        return {
          x: position.x,
          y: position.y,
          deltaX: deltas.deltaX,
          deltaY: deltas.deltaY,
          width: size.width,
          height: size.height,
          targetElement: size.targetElement || position.targetElement || deltas.targetElement
        }
      }),
    )
    // TODO: update system to handle only returning interactable$
    return {
      deltas$,
      position$,
      size$,
      interactable$
    }
  }

  createInteractableId(customInteractableId: string | null = null) {
    return customInteractableId || `interactable${this._interactableIndex++}`
  }

  createDropzoneId(index: number) {
    return `dropzone${index}`
  }

  getInteractableState( interactableId: string, registryId = DEFAULT_REGISTRY_ID) {
    return this.dragRegistrySystem[registryId][interactableId].interactable$;
  }

  updateDeltas(interactId: string, registryId: string, { deltaX, deltaY }, targetElement) {
    if (!this.interactableExistOnRegistry(interactId, registryId)) return;
    this.dragRegistrySystem[registryId][interactId].deltas$.next({ deltaX, deltaY, targetElement })
  }

  updatePosition(interactId: string, registryId: string, { x, y }: {x: number; y: number;}, targetElement) {
    if (!this.interactableExistOnRegistry(interactId, registryId)) return;
    this.dragRegistrySystem[registryId][interactId].position$.next({ x, y, targetElement })
  }

  updateSize(interactId: string, registryId: string, { deltaX, deltaY, width, height }, targetElement) {
    if (!this.interactableExistOnRegistry(interactId, registryId)) return
    this.dragRegistrySystem[registryId][interactId].size$.next({deltaX, deltaY, width, height, targetElement});
  }

  interactableExistOnRegistry(interactId: string, registryId = DEFAULT_REGISTRY_ID) {
    // eslint-disable-next-line no-prototype-builtins
    return this.dragRegistrySystem.hasOwnProperty(registryId) && this.dragRegistrySystem[registryId].hasOwnProperty(interactId);
  }
  /**
   * Uses renderer to set width and height of angular component
   * @param width the desired width of component
   * @param height the desired height of component
   * @param target the element to transform
   */
  setElementSize(width: number, height: number, target: TftResizeElement) {
    if(!target) return;
    this.setDimension(target, 'width', width);
    this.setDimension(target, 'height', height);
  }
  /**
   * Uses renderer to set position of angular component
   * @param x position on x axis
   * @param y position on y axis
   * @param target the element to transform
   */
  setElementTransform(x: number, y: number, position: Position ) {
    if(!position?.targetElement) return;
    this.setDimension(position.targetElement, 'left', x);
    this.setDimension(position.targetElement, 'top', y);
  }
  private setDimension(target: unknown, style: string, value: number) {
    // Number() because an input set as a static attribute (width="100") arrives as a string
    if (value == null || !Number.isFinite(Number(value))) return;
    this.renderer.setStyle(target, style, `${value}${this.cssUnit}`);
  }
  /**
   * Generates a translate string for the x and y arguments passed to
   * be passed to css transform
   * @param x the position along the x axis
   * @param y the position along the y axis
   */
  createTransformString(x: number, y: number) {
    return `translate3d(${x}${this.cssUnit}, ${y}${this.cssUnit}, 0)`
  }

  calculatePositionInElement(zoneElement: Interact.Element, dragElement: TftDragElement, scale?: number) {
    // TODO: this calculation may not cover a lot of scenarios, keep an eye out for possible improvements
    const zoneRect = zoneElement.getBoundingClientRect();
    const dragRect = dragElement.getBoundingClientRect();
    const divisor = scale || 1;
    const rotation = rotationOfZone(zoneElement);
    if (rotation) {
      // from the middles, in the zone's own frame
      const middle = fromZoneMiddle(middleOf(dragRect), zoneRect, rotation);
      const zoneSize = drawnSize(zoneElement, divisor, this.cssUnit) ?? zoneRect;
      const dragSize = drawnSize(dragElement, divisor, this.cssUnit) ?? dragRect;
      return {
        x: (middle.x + (zoneSize.width - dragSize.width) / 2) / divisor,
        y: (middle.y + (zoneSize.height - dragSize.height) / 2) / divisor
      };
    }
    const { left, top } = this.unturnedTopLeft(dragElement, dragRect, divisor);
    const position = {
      x: (left - zoneRect.left) / divisor,
      y: (top - zoneRect.top) / divisor
    };
    return position;
  }

  /**
   * The element's own top left in viewport px, as `left` / `top` mean it. The bounds of a turned element are
   * the upright box around it, but turning about the centre leaves the middle where it was
   */
  private unturnedTopLeft(element: Element, bounds: DOMRect, scale: number) {
    const size = drawnSize(element, scale, this.cssUnit);
    if (!size) return bounds;
    const extraWidth = bounds.width - size.width;
    const extraHeight = bounds.height - size.height;
    // keeps the exact bounds of an element that is not turned
    if (Math.abs(extraWidth) <= 0.5 && Math.abs(extraHeight) <= 0.5) return bounds;
    return { left: bounds.left + extraWidth / 2, top: bounds.top + extraHeight / 2 };
  }
}
