# TODOS

## Sooner 
- untangle field-based dependencies (`@angular/google-maps`, `@angular/material-date-fns-adapter`, `browser-image-compression`) at the next Angular major upgrade, as a breaking change. the lazy `import()`s in `field-component-map.const.ts` were being inlined into the main chunk from 21.1.0 to 21.1.3 (the entry barrel exported the field components as values; fixed in 21.2.0, guarded by a `no-restricted-syntax` lint override), so the three packages are no longer in the initial bundle. Consumers must probably still install them, because a bundler has to resolve the lazy chunks' imports at build time (inferred, not verified). Plan: `@tft/crispr-forms/map` and `/image-upload` secondary entry points, a `provideCrisprFields({ map: () => import(...) })` registry so the app's own dynamic import keeps them lazy, the datepicker stops bundling the date-fns adapter (app provides a `DateAdapter`), and the three become optional peers
- next major: deprecate the exported `CrisprDisplayFieldDirective`, then replace it in the group list with `NgComponentOutlet` (inputs: `value`, `index`). Migration note for a `displayItemComponent`: declare `index = input<number>()` instead of a plain `index` property (and keep `value` an input); `CrisprDisplayFieldComponent` should declare `index` as an input too
- strictly typed forms
  - would switching to signal forms enable?
  - signal forms' `[formField]` reads number inputs natively (even with a bound `[type]`), which would make crispr-forms' `valueAsNumber` flag and its duplicated number `<input>` unnecessary
- file-upload and image-upload `writeValue` are no-ops, so `form.reset()` / `patchValue(null)` leave the old file or preview on screen; implement them
- map element tests
- enable triggering blur on unit-conversion field and trigger validators
- autocomplete new chip form should use cdk overlay setting to achieve styling
- convert to signal forms 
- map field binds the legacy `map-marker` with `TftMapMarker`s typed as `google.maps.marker.AdvancedMarkerElementOptions`; at the next major, migrate to `map-advanced-marker` (or retype `TftMapMarker` to `google.maps.MarkerOptions`)
- input field duplicates its text `<input>` so `[pattern]` is bound only when a pattern is configured, because `PatternValidator`'s input type (`string | RegExp`) excludes undefined and `''` writes a native `pattern=""`; collapse the two branches if Angular widens the type
- the `crispr-forms-e2e` app has no type-check target, and its tsconfig can't type-check: it lists `@playwright/test` in `types`, and `moduleResolution: node` from `tsconfig.base.json` can't resolve `@angular/material/*`. Add a typecheck target with `moduleResolution: bundler` so the e2e specs are checked in CI

- chiplist takes its chips from the `value` input (`SelectOption[]`), because its control holds only the option values and the chips need labels. Fields therefore can't load from their control, and a group list has to keep every item's fields rendered so they are not rebuilt from a stale value. Resolve the chips from the control's values instead (look them up in the options, keeping the labels of options already seen), so a field can always load from its control. Then the group list could render only the open item again, and the form wouldn't need to convert loaded options to values (`toControlValue`)


## Later
- improve `getError` e2e helper — currently scopes to `crispr-${fieldType}-field` host which requires knowing the field type; explore using `getMatFormField` pattern instead
- switch `getError` selector from `p.tft-control-error` back to `tft-control-error` if the dual-input pattern in autocomplete/chiplist is ever refactored away
