# @tft/interact

An Angular directive library wrapping [interactjs](https://interactjs.io/) for drag-and-drop, resize, gesture, auto-scroll, and lasso selection.

---

## Installation

```bash
npm install @tft/interact interactjs
```

All directives are **standalone** — import them individually or use `InteractModule` for NgModule-based apps.

**Standalone (recommended):**
```typescript
import { DraggableDirective, DropzoneDirective, ResizableDirective } from '@tft/interact';

@Component({
  imports: [DraggableDirective, DropzoneDirective, ResizableDirective],
})
export class MyComponent {}
```

**Configuration (`provideInteract`):**
```typescript
import { provideInteract } from '@tft/interact';

// application-wide
bootstrapApplication(AppComponent, {
  providers: [provideInteract({ cssDimensionUnit: 'em' })], // defaults to 'px'
});

// or scoped to a route
{ path: 'demo', providers: [provideInteract({ cssDimensionUnit: 'em' })], loadChildren: ... }
```
`provideInteract()` provides `INTERACT_ROOT_CONFIG` (merged over `{ cssDimensionUnit: 'px' }`) and `InteractService`. It is optional: without it the service falls back to its defaults. It replaces `InteractModule.forRoot()`.

**NgModule (legacy):**
```typescript
import { InteractModule } from '@tft/interact';

@NgModule({
  imports: [InteractModule.forRoot({ cssDimensionUnit: 'px' })],
})
export class AppModule {}
```

> `InteractModule` (and `InteractModule.forRoot()`) is deprecated and will be removed in the next major version. Prefer importing directives directly and `provideInteract()` for configuration.

---

## Directives

| Directive | Selector | Purpose |
|---|---|---|
| `DraggableDirective` | `[tftDraggable]` | Makes an element draggable |
| `DropzoneDirective` | `[tftDropzone]` | Defines a drop target |
| `ResizableDirective` | `[tftResizable]` | Makes an element resizable |
| `GesturableDirective` | `[tftGesturable]` | Pinch/rotate gesture support |
| `DragRootDirective` | `[tftDragRoot]` | Sets where the drag clone is appended |
| `AccountForScaleDirective` | `[tftAccountForScale]` | Compensates coordinates for CSS `scale()` |
| `ApplyScaleDirective` | `[tftApplyScale]` | Applies a scale value as `font-size` |
| `AutoScrollDirective` | `[tftAutoScroll]` | Auto-scrolls a container during drag |
| `LassoDirective` | `[tftLasso]` | Drag-to-select rectangle on a canvas |
| `DragPreviewDirective` | `ng-template[tftDragPreview]` | Custom template for the drag clone |
| `ArrayOfNPipe` | `arrayOfN` | Creates an array of N items for `@for` |

---

## Draggable

```html
<div tftDraggable
  [x]="item.x" [y]="item.y"
  [dragData]="item"
  [dragDisabled]="isLocked"
  (dragEnd)="onDragEnd($event)">
</div>
```

**Key inputs:**

| Input | Type | Default | Description |
|---|---|---|---|
| `x` | `number` | — | Initial x position |
| `y` | `number` | — | Initial y position |
| `dragData` | `D` | — | Payload attached to drag events |
| `dragDisabled` | `boolean` | `false` | Disables drag |
| `dragZIndex` | `number` | `10000` | z-index while dragging |
| `zIndex` | `number` | — | z-index at rest |
| `dragConfig` | `DraggableOptions` | — | Raw interactjs config (inertia, modifiers, etc.) |
| `showPlaceholder` | `boolean` | `false` | Keep original element visible while dragging |
| `dragRoot` | `DragRootDirective` | — | Override drag root element |
| `enableDragDefault` | `boolean` | `true` | Use built-in clone+position behaviour |

**Outputs:** `dragStart`, `dragMove`, `dragInertiaStart`, `dragEnd` — all emit `TftDragEvent`.

**Inertia + restrict example:**
```typescript
dragConfig: DraggableOptions = {
  inertia: { resistance: 2, allowResume: true, endSpeed: 10, smoothEndDuration: 2000 },
  modifiers: [
    interact.modifiers.restrict({
      restriction: '.board',
      endOnly: false,
      elementRect: { top: 0, left: 0, bottom: 1, right: 1 },
    }),
  ],
};
```

### Dragging turned elements

An element turned with a CSS transform, by itself or by an ancestor, needs no configuration. The drag preview starts on the source, and `positionInDropTarget` is the element's own top left, not that of the upright box around it. This assumes the default center `transform-origin`.

A drag root that is itself turned is not supported: pointer movement is applied on the root's axes, unturned.

---

## Dropzone

```html
<div tftDropzone
  [dropzoneId]="'yard'"
  [dropzoneConfig]="{ overlap: 0.5 }"
  (dragDrop)="onDrop($event)"
  (dragEnter)="onEnter($event)"
  (dragLeave)="onLeave($event)">
</div>
```

**Key inputs:** `dropzoneId`, `dropzoneConfig` (`DropzoneOptions`), `dropzoneData`, `position` (CSS position, default `'relative'`), `zoneRotation` (default `0`, see [Rotated dropzones](#rotated-dropzones)).

**Outputs:** `dragDrop`, `dragEnter`, `dragLeave`, `dropActivate` — all emit `TftDropEvent`.

```typescript
onDrop(event: TftDropEvent) {
  if (event.dropTarget?.dropzoneId() === 'yard') { ... }
  const data = event.dragRef.dragData();
}
```

### Rotated dropzones

Set `zoneRotation` to the zone's angle on screen in degrees clockwise: its own plus its ancestors'. It does not turn the zone; do that with CSS. The zone takes a drag (enter, leave, drop) only inside its turned shape, and `positionInDropTarget` is in the zone's unturned frame, ready to write to the `left` / `top` of a child.

It is separate from `rotation` on `tftResizable`: with both directives on one element, set each one you need.

```html
<div tftDropzone
  [zoneRotation]="angle"
  [style.transform]="'rotate(' + angle + 'deg)'"
  (dragDrop)="onDrop($event)">
  <div tftDraggable [x]="item.x" [y]="item.y"></div>
</div>
```

```typescript
onDrop(event: TftDropEvent) {
  const { x, y } = event.positionInDropTarget;
  this.item = { x, y };
}
```

**Limits:**

- A numeric `overlap` uses the upright box around the zone.
- interactjs measures the dragged source, which is hidden while its preview is dragged. So a numeric `overlap` in any zone, and `'center'` in an unturned one, does not work with the drag preview.
- The zone's border and scroll offset are not taken into account in `positionInDropTarget`.
- interactjs's `origin` option is not taken into account by the pointer test in a turned zone.
- Turning assumes the default center `transform-origin`.

---

## Resizable

```html
<div tftResizable
  [width]="w" [height]="h"
  [resizeConfig]="{ edges: { right: true, bottom: true } }"
  (resizeEnd)="onResizeEnd($event)">
</div>
```

**Key inputs:**

| Input | Type | Default | Description |
|---|---|---|---|
| `width` / `height` | `number` | — | Size of the box |
| `resizeConfig` | `ResizableOptions` | all four edges | Raw interactjs config |
| `resizeDisabled` | `boolean` | `false` | Disables resize |
| `position` | `string` | `'absolute'` | CSS position of the host |
| `enableResizeDefault` | `boolean` | `true` | Apply the new size and position to the element |
| `rotation` | `number` | `0` | Degrees clockwise that the box is turned about its center (see below) |
| `ancestorRotation` | `number` | `0` | Degrees clockwise that the element's rotated ancestors are turned (see below) |
| `resizeStep` | `number` | — | The resized width / height snaps to multiples of this |
| `canResizeTo` | `(box: ResizeBox) => boolean` | — | Limits the box; the largest passing size is used |

**Outputs:** `resizeStart`, `resizeMove`, `resizeInertiaStart`, `resizeEnd` — all emit `TftResizeEvent`.

`TftResizeEvent` includes `size: { width, height }`, `position: { x, y }` and `positionInDropTarget`. `size` and `position` are unscaled units; `size` is unrounded and includes the border. With `enableResizeDefault` set to `false` they are measured from the element instead.

`ResizeBox` is `{ x, y, width, height, rotation }`: the box before rotation (`x` / `y` are its `left` / `top`) and the angle it is turned about its center. `resizeStep` and `canResizeTo` also work without rotation, and neither applies when `enableResizeDefault` is `false`.

### Resizing a rotated box

The directive does not turn anything. Rotate a wrapper **inside** the host, put the resize handles in the wrapper, and leave the host unrotated. The dragged edge follows the pointer along the box's own axes and the opposite edge stays in place on screen.

```html
<div tftResizable
  [width]="160" [height]="100"
  [rotation]="angle"
  [canResizeTo]="insideArea"
  [resizeConfig]="resizeConfig">
  <div class="turned" [style.transform]="'rotate(' + angle + 'deg)'">
    <!-- position these on the wrapper's edges; the corner has both classes -->
    <div class="handle-right"></div>
    <div class="handle-bottom"></div>
    <div class="handle-bottom handle-right"></div>
  </div>
</div>
```

```css
.turned { position: absolute; inset: 0; }
```

```typescript
resizeConfig = { edges: { right: '.handle-right', bottom: '.handle-bottom' } };

// Keeps the turned rectangle's corners inside a 400 x 320 offset parent
insideArea = ({ x, y, width, height, rotation }: ResizeBox) => {
  const radians = (rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  // How far the corners reach from the center along each screen axis.
  // For an ellipse use Math.hypot(width * cos, height * sin) / 2, and so on
  const reachX = (width * cos + height * sin) / 2;
  const reachY = (width * sin + height * cos) / 2;
  const centerX = x + width / 2;
  const centerY = y + height / 2;
  // Rounding room, so that a box flush with an edge counts as inside
  const slack = 1e-6;
  return (
    centerX - reachX >= -slack && centerX + reachX <= 400 + slack &&
    centerY - reachY >= -slack && centerY + reachY <= 320 + slack
  );
};
```

**Limits:**

- A rotated box needs selectors or elements for the handles in `resizeConfig.edges`. `right: true` tests the upright host box.
- interactjs modifiers do not apply while the box is rotated, and `square` / `preserveAspectRatio` are not supported.
- `rotation` is read when a resize starts.
- With the `aspectRatio` modifier, the ratio is kept at a `canResizeTo` limit when dragging a single edge, not a corner.
- A box that already fails `canResizeTo` keeps its size until the size the pointer asks for passes.
- `canResizeTo` may be called several times per move; keep it cheap and free of side effects.
- With CSS `min-width` / `max-width` (or the height equivalents), an event during the resize reports the directive's size, not the drawn one.
- interactjs's `invert` option (dragging an edge past the opposite one) is not supported while rotated or with `resizeStep` / `canResizeTo`.

### Resizing inside a rotated ancestor

Set `ancestorRotation` to the sum of the angles of the element's rotated ancestors, in degrees clockwise. The host has no transform of its own, and its layout, `size`, `position` and the box given to `canResizeTo` are in the ancestor's frame.

```html
<div [style.transform]="'rotate(' + areaAngle + 'deg)'">
  <div tftResizable
    [width]="160" [height]="100"
    [ancestorRotation]="areaAngle"
    [resizeConfig]="resizeConfig">
    <div class="handle-right"></div>
    <div class="handle-bottom"></div>
  </div>
</div>
```

```typescript
resizeConfig = { edges: { right: '.handle-right', bottom: '.handle-bottom' } };
```

`resizeStep` and `canResizeTo` work. As with `rotation`, `edges` need selectors or elements, interactjs modifiers do not apply, `invert` is not supported, and the angle is read when a resize starts. The two inputs work together: use `rotation` as well for a rotated wrapper inside the host.

---

## Scale Support

**`tftAccountForScale` is required whenever the elements are scaled with CSS.** Without it the drag preview starts in the wrong place, the reported positions are off, and a turned dropzone's hit area has the wrong size. A dropzone reads it only from itself or an ancestor.

Use `tftAccountForScale` on the drag root when CSS `scale()` is applied:

```html
<div tftDragRoot tftAccountForScale [scale]="scale">
  <div tftDraggable tftResizable [width]="w" [height]="h"></div>
</div>
```

For cross-dropzone dragging where the draggable is not a child of the drag root:
```html
<div tftDragRoot tftAccountForScale [scale]="scale" #root="tftDragRoot">
  <div tftDropzone>
    <div tftDraggable [dragRoot]="root"></div>
  </div>
  <div tftDropzone (dragDrop)="onDrop($event)"></div>
</div>
```

---

## Gesture (pinch-to-zoom)

```html
<div tftDragRoot tftGesturable tftAccountForScale
  [scale]="scale"
  [style.transform]="'scale(' + scale + ')'"
  [style.transform-origin]="transformOrigin"
  (gestureMove)="onGestureMove($event)">
</div>
```

```typescript
onGestureMove(event: TftGestureEvent) {
  this.scale += event.interactEvent?.ds || 0;  // ds = delta scale
  const { x0, y0 } = event.interactEvent;
  this.transformOrigin = `${x0}px ${y0}px`;
}
```

---

## Auto-Scroll

```html
<div class="scroll-container" tftAutoScroll>
  <div tftDragRoot>
    <div tftDraggable></div>
  </div>
</div>
```

Configure scroll sensitivity via `[autoScrollConfig]`:
```typescript
autoScrollConfig = { margin: 50, distance: 3, interval: 50, speed: 300, enabled: true };
```

---

## Drag Preview Template

```html
<div tftDraggable [dragData]="item">
  <ng-template tftDragPreview>
    <div class="drag-ghost">{{ item.name }}</div>
  </ng-template>
  Original content
</div>
```

---

## Lasso (Drag-to-Select)

`tftLasso` tracks a pointer drag on a background canvas and emits the selection rectangle. Hit-testing against child elements is the consumer's responsibility.

```html
<div tftLasso #lasso="tftLasso" [scale]="scale"
     (lassoStart)="clearSelection()"
     (lassoCommit)="onLassoCommit($event)">

  @if (lasso.lassoDisplayRect(); as r) {
    <div class="lasso-rect"
         [style.left.em]="r.x" [style.top.em]="r.y"
         [style.width.em]="r.w" [style.height.em]="r.h">
    </div>
  }
</div>
```

`lassoDisplayRect` is in canvas units (viewport px ÷ `scale`). The directive sets `font-size: <scale>px` on its host, so bind the rect with `.em` (as above, not `.px`). The rect must be a descendant of the `tftLasso` host and must not set its own `font-size`.

```typescript
onLassoCommit(rect: LassoRect) {
  // rect is in viewport (clientX/Y) space
  this.selected = this.items.filter(item => {
    const b = this.itemEl(item).getBoundingClientRect();
    return b.left < rect.right && b.right > rect.left &&
           b.top < rect.bottom && b.bottom > rect.top;
  });
}
```

**Inputs:** `scale` (default `1`), `lassoDisabled` (default `false`).
**Outputs:** `lassoStart` (`void`), `lassoCommit` (`LassoRect`).
**Exported signals:** `isLassoing`, `lassoDisplayRect` (null when not dragging).

Uses Pointer Events — works with mouse, touch, and stylus.

---

## Event Types

```typescript
TftDragEvent {
  interactEvent: NgDragEvent;
  dragRef: DraggableDirective;      // dragRef.dragData() to get payload
  dragOrigin?: DropzoneDirective;
  dropTarget?: DropzoneDirective;
  positionInDropTarget: { x, y } | null;
}

TftDropEvent   // same shape as TftDragEvent

TftResizeEvent {
  interactEvent: ResizeEvent;
  resizeRef: ResizableDirective;
  dragRef?: DraggableDirective;
  dragOrigin?: DropzoneDirective;
  dropTarget?: DropzoneDirective;
  positionInDropTarget: { x, y } | null;
  size: { width: number; height: number }; // unscaled units, unrounded, includes the border
  position: { x: number; y: number };      // the box's `left` / `top`, in the same units
}

TftGestureEvent {
  gestureRef: GesturableDirective;
  interactEvent: GestureEvent;      // .ds = delta scale, .x0/.y0 = touch origin
}

LassoRect {
  left: number; right: number;
  top: number;  bottom: number;     // all in viewport (clientX/Y) space
}
```

---

## Testing

[`@tft/interact-testing`](../interact-testing/README.md) has Playwright helpers for drag, drop and resize (`dragBy`, `dragOnto`, `resizeBy`, `startDrag`). Playwright's `dragTo()` doesn't reliably trigger interactjs, so use these instead.

```bash
npm install --save-dev @tft/interact-testing
```

---

## Migration to v21.1.0

Version 21.1.0 converted all directives to **standalone** and replaced `@Input()`/`@Output()` with signal-based `input()`/`output()`.

### Import directives directly

```typescript
// BEFORE
@NgModule({ imports: [InteractModule.forRoot({ cssDimensionUnit: 'px' })] })

// AFTER
@Component({ imports: [DraggableDirective, DropzoneDirective, ResizableDirective, ...] })
```

`InteractModule` still works but is deprecated. `InteractService` is `providedIn: 'root'`.
To configure the default CSS unit without the module, use `provideInteract()` (see below).

### `dragData` and `dropzoneData` are now signals

```typescript
// BEFORE
const team = event.dragRef.dragData.team;
const points = event.dropTarget.dropzoneData.points;

// AFTER
const team = event.dragRef.dragData().team;
const points = event.dropTarget.dropzoneData().points;
```

### `dropzoneId` is now a signal

```typescript
// BEFORE
if (event.dropTarget?.dropzoneId === 'yard') { ... }

// AFTER
if (event.dropTarget?.dropzoneId() === 'yard') { ... }
```

### `autoScrollConfig` and `scale` are now signals

```typescript
// BEFORE
const config = this.autoScrollDir.autoScrollConfig;
const scale = this.accountForScaleDir.scale;

// AFTER
const config = this.autoScrollDir.autoScrollConfig();
const scale = this.accountForScaleDir.scale();
```
