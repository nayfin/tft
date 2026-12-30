# Interact backlog

Work deferred from the library audit of 2026-12-28. Notes are from reading the code (interactjs 1.9.22, Angular 21.1). Items marked **unverified** need a failing test before any fix.

## Bugs to verify

### Drop position may ignore the zone's border and scroll (unverified)

- **Where:** `InteractService.calculatePositionInElement`, used by drag, drop and resize events, and by `draggable` to place the clone in the drag root.
- **Why:** it subtracts the two `getBoundingClientRect()` origins, which is relative to the zone's _border_ box. The result is then written as `left` / `top`, which are relative to the _padding_ box and to scrolled content. Expected error: the border width on each drop, plus `scrollLeft` / `scrollTop` in a scrolled zone.
- **Not caught today because** the demo stage uses `outline`, not `border`, and the dropzone e2e compares against the zone's border box with a 1px tolerance.
- **Start with:** an e2e demo zone with a thick border, and one that scrolls. Drop twice without moving and check for drift.
- **Likely fix:** subtract `clientLeft` / `clientTop` and add the scroll offset. Rects are scaled by CSS transforms but these values are not, so apply them after dividing by the scale. Check em mode (`tftApplyScale`) separately: its borders may not scale.
- **Decide first:** `positionInDropTarget` is public, so this changes reported values. Needs a CHANGELOG entry.

### `center` and numeric `overlap` never drop with the drag preview

- **Where:** interactjs measures the dragged source for these, and `tftDraggable` hides it (`display: none`) while its preview is dragged.
- **Seen:** on the rotated dropzone demo at 0 degrees, `overlap: 'center'` and `overlap: 0.5` give no `dragEnter` or `dragDrop`. `showPlaceholder` keeps the source shown, but then it is the source's starting place that is tested.
- **Turned zones:** `center` tests the preview there and works.
- **Shuffleboard demo:** its targets (`overlap: 0.5`) never count or score; only the surrounding target zone receives the drop. With the targets set to `'pointer'` in the page, they count and score.

### Drag distances may use the wrong drag root's scale (from reading, unverified)

- **Where:** the draggable's `scale` reads the ancestor `tftDragRoot` before the `[dragRoot]` input, but the preview goes in the input root first.
- **Effect:** if only one of the two is scaled and the draggable has no `tftAccountForScale` of its own, the preview may not follow the pointer.

### Directives compete for the element's `id`

- `tftDraggable` binds `[id]` to its generated `interactableId`, which overwrites an id the app put on the element. Apps may rely on the generated id, so changing this belongs in a major version.
- With `tftDropzone` and a `gesturableId` on one element, both write the `id` (from reading, unverified).

### Checked, no fix needed: directive import order

`tftResizable` reads the draggable's id in `ngOnInit`, so listing `ResizableDirective` first in `imports` looked like it could split their state. It does not: `teardown.spec.ts` covers both orders. Why the draggable always initializes first was not investigated.

## Next major version (breaking)

- **Remove `InteractModule` and `forRoot()`.** Deprecated in 21.2.0; replaced by standalone imports and `provideInteract()`. Also remove its spec and the README / `SKILL.md` sections.
- **Remove the draggable's `disabled` input.** Replaced by `dragDisabled`; it still logs a warning. Uses: `syncDragConfig`, `ngOnInit`, `initiateDragEvents`.
- **Remove `getClosestMatchingAncestor`.** Unused here; use `element.closest()`.
- **`dragRegistrySystem` to `Map`.** Public and mutable on `InteractService`; `resizable` reads it directly in `captureBox`. Make it private and add a read method.
- **Stop storing directives on DOM elements.** `dragRef`, `dragOrigin`, `dropTarget` and `resizeRef` are set as element properties; a `WeakMap<Element, ...>` in the service would replace them. Breaking because `TftDragElement`, `TftResizeElement` and `interactEvent.target.dragRef` are public.
- **Rename snake_case members** to camelCase: `account_for_scale_dir`, `drag_root_dir`, `dropzone_dir`, `auto_scroll_dir`, `draggable_dir`. The landscaping demo reads `dragRef.dropzone_dir`.
- **Narrow the public surface.** Internal methods such as `initiateDragEvents`, `mapDragEvent` and `addDragPropertiesToElement` are public, as is the resizable's unused `dragRootEl`.

## Design work

### Signals in `InteractService`

Position, size and delta are `BehaviorSubject`s combined into `interactable$`. Not a drop-in change: style writes must happen synchronously inside an interactjs event, because the event mapping measures the element straight after, and effects run later. A workable shape is a signal for the state plus a direct style write in the update methods. `InteractableSystem` and `interactableState` are public, so this is breaking.

### Fewer layout reads per move

Every drag and resize move computes `positionInDropTarget`, which measures two elements just after a style write. A lazy getter would skip it when unused, but a handler that stores the event would read a later, wrong value. Profile first: the browser may need that layout for the frame anyway.

### Zone.js apps

interactjs listeners are registered in the Angular zone, so pointer moves trigger change detection in zone-based apps. Registering outside it means re-entering for each output. Zoneless apps, such as the docs app, are not affected.

## Quality

- **Documentation unit tests do not run.** `nx test documentation` fails all 48 suites with 0 tests (an esbuild invariant error in test setup), and CI excludes the project.
- **Shuffleboard state outlives the page.** `game` is the module-level `initialGameState`, mutated in place, so puck positions and scores survive leaving the demo while the turn count restarts (from reading).
- **Shuffleboard preview jumps.** At drag start the puck preview appears 24px above the puck: `tft-board` lacks `position: relative`, so the preview is positioned against `mat-sidenav-content`.
- **Strict TypeScript.** Only the Angular template options are strict in `libs/interact/tsconfig.json`; `strict` is off. Expect most errors around `null` initial values in `models/interact.ts`, late-initialized fields, and optional `inject()` results. Enable `strictNullChecks` first.
- **SSR (unverified).** Directives call `interact(element)` in `ngOnInit`, and `AutoScrollDirective` reads scroll offsets in its constructor. Both would run on a server. Test with a server-rendered page, then consider `afterNextRender`; that delays `interactable`, which `resizable` and `gesturable` read from the draggable during init.
- **Landscaping e2e.** It is the only demo combining drag, resize, dropzone, auto-scroll, scale and gestures, and has no e2e spec.
- **Auto-scroll e2e.** No interact e2e spec covers `tftAutoScroll`.
- **Demo cleanup.** The older demos under `apps/documentation/src/app/interact-demo/` (landscaping, shuffleboard) were not audited.
