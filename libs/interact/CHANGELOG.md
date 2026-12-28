# Changelog

## Unreleased

### Added
- `tftResizable`: resize events report `position`, the box's top left in the same units as `size`.

### Changed (may need code updates)
- `tftResizable`: `size` in resize events is no longer rounded and now includes the border. With `enableResizeDefault` set to `false` it is measured from the element as before.

### Fixed
- `tftResizable`: an element positioned only by CSS `left`/`top` no longer jumps when resized from its left or top edge.
- `tftResizable`: an element no longer slowly shrinks while an edge is dragged back and forth.
- `tftDragRoot`: the first click after dropping an item from outside the root is no longer swallowed.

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
