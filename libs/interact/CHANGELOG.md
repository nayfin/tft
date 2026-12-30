# Changelog

## 21.4.2

### Fixed
- `tftDraggable`: with `enableDragDefault` set to `false`, auto scrolling no longer moves the element.
- `tftDraggable`: with both a `[dragRoot]` input and an ancestor `tftDragRoot`, the click that follows a drop is suppressed on the root that held the preview.
- `tftDropzone`: a zone destroyed during a drag can no longer be entered or dropped on, and is cleared from the `dropTarget` of the items in it. It does not emit `dragLeave`, and its `checker` is no longer called.
- `tftDropzone`: zones with the same `dropzoneId` no longer drop each other's draggable state.
- `tftDraggable`, `tftResizable`: a key removed from the `autoScroll` config returns to its default. `autoScroll` set directly on the `interactable` is overwritten on the next config change.

## 21.4.0

### Added
- `tftResizable`: an `ancestorRotation` input, to resize an element inside a rotated ancestor. A pull along a side of the element grows it along that side, and `size` and `position` are in the ancestor's frame. interactjs modifiers do not apply while it is set.
- `tftDropzone`: a `zoneRotation` input, the zone's angle on screen. The zone takes a drag only inside its turned shape, and `positionInDropTarget` is in the zone's own unturned frame. A numeric `overlap` still uses the upright box around the zone.

### Fixed
- `tftResizable`: a resize starts from the element's own layout size instead of its bounding rect. An element turned or scaled with a CSS transform no longer jumps to the size of the box drawn around it.
- `tftDraggable`: the drag preview of an element turned with a CSS transform starts on the element, and `positionInDropTarget` in drag, drop and resize events is the element's own top left, not that of the upright box around it. Apps that scale with CSS need `tftAccountForScale`, or the preview start and these positions will be off.

## 21.3.0

### Added
- `tftResizable`: resize events report `position`, the box's top left in the same units as `size`.
- `tftResizable`: a `rotation` input, to resize a box whose inner wrapper is rotated. The dragged edge follows the pointer along the box's own axes and the opposite edge stays in place. interactjs modifiers do not apply while the box is rotated.
- `tftResizable`: `resizeStep` and `canResizeTo` inputs, to snap the resized width and height to a step and to limit the box, rotated or not. With interactjs's `aspectRatio` modifier the ratio is kept at a limit when dragging a single edge, not a corner.

### Changed (may need code updates)
- `tftResizable`: `size` in resize events is no longer rounded and now includes the border. With `enableResizeDefault` set to `false` it is measured from the element as before.
- `tftDraggable`: the `zIndex` input now takes effect.
- `tftLasso`: a cancelled pointer no longer commits a selection.
- `el` on the directives is a typed `ElementRef` instead of `any`.
- `ArrayOfNPipe` returns `number[]` instead of `any`.

### Deprecated
- `getClosestMatchingAncestor`: use `element.closest()`. It will be removed in the next major version.
- `tftResizable`: `dragRootEl` is unused and will be removed in the next major version.

### Fixed
- `tftResizable`: an element positioned only by CSS `left`/`top` no longer jumps when resized from its left or top edge.
- `tftResizable`: an element no longer slowly shrinks while an edge is dragged back and forth.
- `tftResizable`: auto scrolling no longer resizes the element when `enableResizeDefault` is `false`.
- `tftDragRoot`: the first click after dropping an item from outside the root is no longer swallowed.
- `tftDraggable`, `tftDropzone`, `tftResizable`, `tftGesturable`: destroyed directives are unregistered from interactjs, so destroyed dropzones are no longer drop targets.
- `tftDraggable`: a `*tftDragPreview` view is destroyed after each drag instead of piling up.
- `tftDraggable`, `tftResizable`: destroying an element mid drag or resize removes the drag clone and stops listening for auto scrolling.
- `tftDraggable`: with `enableDragDefault` set to `false` inside a dropzone, drag and drop events no longer throw.
- `tftGesturable`: without a `gesturableId` it no longer overwrites the element's id, including a `tftDropzone`'s.
- Drag, drop and resize events report a position of `0` as `0` instead of `1`.
- `tftLasso`: the click after a cancelled or abandoned lasso is no longer swallowed.
- `tftDraggable`, `tftResizable`: changes to `autoScrollConfig` after init now apply.
- `tftResizable`: clearing or replacing custom `edges` in `resizeConfig` no longer leaves the old edges on.
- `tftDraggable`: a `dragRoot` changed after init is now used.

### Performance
- `tftLasso`, `tftAutoScroll`: in zoneless apps, idle pointer moves and scrolling no longer run change detection.

## 21.2.0

Angular modernization: standalone, signals, zoneless-ready and `strictTemplates`-clean.

### Added
- `provideInteract(config?)`: standalone replacement for `InteractModule.forRoot()`. Add it to your application or route providers.
- `InteractService` is exported from the package entry point.

### Deprecated
- `InteractModule` (including `forRoot()`) is deprecated. It still works, but it will be removed in the next major version. Import the standalone directives and pipe directly, and use `provideInteract()` for configuration.

### Changed (may need code updates)
- Inputs, outputs and view queries are signal-based. Template bindings work as before. Code that set an input directly (`instance.foo = x`) must use `ComponentRef.setInput()` instead.
- Outputs are `OutputEmitterRef`s. `.subscribe()` still works, but `.pipe()` is not available. Use `outputToObservable()` if you need operators.
- Works in zoneless apps (`provideZonelessChangeDetection()`) as well as zone-based ones.

### Fixed
- `tftResizable` no longer computes `NaN` sizes without a `tftAccountForScale` ancestor.
