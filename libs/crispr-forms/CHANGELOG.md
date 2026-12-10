# Changelog

## 21.9.0

### Fixed
- The image upload field's `showClearFilesButton` and `selectButtonText` options now work. They were in the config and defaults but ignored: the Clear button always showed, and the Select button always read "SELECT". `showClearFilesButton: false` now hides the Clear button, and the Select button shows `selectButtonText`.
- The image upload field's buttons have accessible names that match what they show. The Reset button was announced as "Remove Selected File(s)", the Select button as the control name (for example "avatar") and the Clear button as "Remove Selected File(s)". Each is now its visible text followed by the field's label (for example "SELECT Avatar", "CLEAR Avatar", "RESET Avatar"), so a screen reader user can tell fields apart, and a speech control user can say what they see. **Check** tests that find these buttons by their old `aria-label`.

### Deprecated
- `ImageUploadFieldConfig.selectFilesButtonType`. The field never read it, so it has no effect. It will be removed in the next major version.

## 21.8.3

### Fixed
- Reopening a collapsed group list item (one with a `displayItemComponent`) keeps its edits. Its fields were recreated from the value first loaded, which overwrote edits and brought values back after a reset; after an item was added or deleted, chips came up empty instead. Every item's fields are now rendered once, with the item's own value, and stay rendered, hidden while the item is collapsed, so resets and values set by code reach them. All items' fields now load up front, as in a list without a `displayItemComponent`.
- An `AUTOCOMPLETE_CHIPLIST` field follows its control when code sets it to some of the options it knows (its chips and the options it was loaded with), for example `setValue(['apple'])` while Apple and Banana show. The chips used to stay as they were, and the next chip change brought the removed values back.
- A field's `data-testid` follows its group list item's index: after an item is deleted, the fields of the items after it are renamed to their new index (`list[1].name` becomes `list[0].name`).

### Removed
- `FormGroupListComponent.blockValue`. The list no longer uses it: each item keeps the value it was loaded with.

## 21.8.2

### Fixed
- An `AUTOCOMPLETE_CHIPLIST` control holds its options' values from creation and after every change of the form's `[value]`, also inside sub groups and group lists. It used to hold the options themselves (`SelectOption[]`) until the lazily loaded field rendered, and again after a `[value]` change that reused the same options array. The field is still loaded with options. **Check** code that read labels from the control in that window, such as a group list's `displayItemComponent`: an item not yet opened for editing now shows values, as an opened one already did.
- Chips can be cleared from outside: setting the field's value to `null`, or resetting the control or the form, removes the chips and leaves the control at `[]`. A value that is not given (`undefined`) leaves the chips alone.
- A group list given a new `[value]` after the user added or deleted an item now passes it to the items' fields, so their chips no longer come up empty.

## 21.8.0

### Added
- `BUTTON_GROUP` field: a row of buttons, built on Material's button toggles, for picking one option, or several with `multiple: true` (the value is then an array). `appearance` takes the form field names: `'fill'` (one tonal surface where the selected button fills and becomes a pill) or `'outline'` (separate outlined tiles), and when it is left out the group follows the app's `MAT_FORM_FIELD_DEFAULT_OPTIONS`, then `'fill'`, like the form fields; and `columns` lays the buttons out in a grid. Options can have an `icon`, a `badge` and `disabled`; its label and `hint` are styled like a form field's floated label and hint, and in multiple mode a check indicator on each button unless `hideSelectionIndicator` is set.
- `@tft/crispr-forms-testing`: `testButtonGroupField` (picked up by `testForm` and `testField`) and the `getButtonGroup`, `getButtonGroupOption`, `selectButtonGroupOption` and `getButtonGroupHint` helpers.

### Changed
- `OptionsType`, `OptionsCallback`, `AutocompleteOptionsCallback`, `observablifyOptions` and `callOptionsIfFunction` are generic over the option type. The type parameter defaults to `SelectOption`, so existing code compiles unchanged; a button group's options are `OptionsType<ButtonGroupOption>`.
- The form's `density` now also applies to button toggles inside the form. Material's button-toggle density stops at `-4`, so `-5` renders like `-4`.

### Fixed
- A field's initial value of `false`, `0` or `''` now reaches the field. The `value` input and the initial value passed to each field treated every falsy value as "no value", so, for example, a button group option with `value: false` could not be preselected. Only `null` and `undefined` mean no value now. A `UNIT_CONVERSION` field with a stored `0` now shows `0` instead of being blank.
- `@tft/crispr-forms-testing` declares `@tft/crispr-forms` `^21.8.0` as its peer dependency (it was `*`), since its button group tests import types that 21.8.0 adds.

## 21.7.1

### Fixed
- A long hint no longer runs under the next field. Material lays the hint over a one-line space reserved below the field, so a hint that wrapped spilled out of it. The field now grows when its hint wraps; fields with a one-line hint, or none, are unchanged. This applies to every field built on `mat-form-field` (input, select, textarea, datepicker, autocomplete, chiplist, file upload, unit conversion, map) with the default `subscriptSizing: 'fixed'`.
- The checkbox's error no longer overlaps its label. 16px is now reserved below every checkbox field, as for the radio field, so the error sits in that space and the content below doesn't jump when it appears.

## 21.7.0

### Added
- In dev mode, the `MAP` field logs a `console.warn` when `markers` emits markers without a `position`, naming them by `title` (or their index). It warns once per distinct set of such markers, not on every pan or zoom. Those markers are skipped, see below.

### Fixed
- A field's `disabledCallback` and `computeValue` subscriptions kept running after the field was destroyed (for example after its group list item was removed). They now end with the field.
- Deleting a group list item left the display components of the items after it with their old `index`. A `displayItemComponent` now gets its new `index` when its position changes. A display component may also declare `index` as an input (`index = input<number>()`); it is set through the input instead of overwriting it.
- A config that names a control the form group doesn't have, or a `controlType` with no component, now fails with an error naming the control or control type, instead of a `TypeError`. `testForm` from `@tft/crispr-forms-testing` does the same for a config without `fields`.
- The map field's location search failed entirely when one suggestion had no place prediction. Such suggestions are now left out, and the rest are shown.
- The `AUTOCOMPLETE` and `AUTOCOMPLETE_CHIPLIST` fields kept their search and a live `options` observable subscribed after the field was destroyed. They now unsubscribe with the field.

### Changed (may need code updates)
- `CrisprDisplayFieldComponent` (the optional base class for a group list's `displayItemComponent`) no longer extends `CrisprControlComponent`. It only has the `value` input and the plain `index` property. The `config`, `group` and `control` it inherited were never set, so a display component that read them got `undefined`; read `value` instead.
- `CrisprDisplayFieldDirective` no longer has a `group` input. It was never used.
- `config` and `group` are required inputs on the field components and on `CrisprFieldDirective`. Inside `<crispr-form>` nothing changes; a custom field or a direct use of `crisprField` must bind both.
- Map markers without a `position` are skipped. They were created but never shown on the map.
- The library is built with strict type checking, so a few members have more precise types (for example `| undefined` on values that are only set after initialisation). Code that used them without a check may need one.

## 21.6.1

### Fixed
- The edit buttons of a group list item (the pencil shown with a `displayItemComponent`) and the Select button in the map field's marker info window had no `type`, so inside the form they were submit buttons. Clicking an edit pencil fired `submitted` and `invalidSubmit`, opened the invalid fields snack bar when `showInvalidErrors` is on, showed the errors of every field, and in an app that feeds the submitted value back into the form it could drop text typed right afterwards. All buttons in the library now have an explicit `type`. If you (accidentally) relied on the pencil submitting the form, submit it explicitly instead.

## 21.6.0

### Added
- `compressionTimeoutMs` on the `IMAGE_UPLOAD` field: how long a selected image may take to process before the field gives up (default `30000` ms, `0` disables it). On timeout the compression is aborted and the field goes to `failed` with the message `Compressing "<name>" took too long. Please try again or choose a smaller image.`, under the same `imageProcessingFailed` error key as any other failure. A late result of the timed-out compression is ignored, and selecting another image works as usual.
- `processingState` signal on `<crispr-form>`: the aggregate processing state of all its image upload fields (sub-groups and group list items included), `'idle' | 'processing' | 'failed'`. A form without image fields is `'idle'`. Use it to disable a Save button outside the form, instead of wiring the `processingStateChange` callback into every image field's config (that callback still exists and is unchanged).
- `processingStateChange` output on `<crispr-form>`: emits the new `processingState` when it changes. It does not emit the initial `'idle'`, and changes within one change detection tick are coalesced. `submitted` is not blocked while an image is processing.
- `getProcessingState(control)` is exported, for forms built without `<crispr-form>`. It walks the control tree for the `imageProcessing` and `imageProcessingFailed` errors, skipping disabled controls.

### Fixed
- A required image upload showed "This field is required" while an image compressed or after it failed, because its processing error was added after the config's validators and the error display shows the first error. The processing error now comes first, so the field shows "Please wait while the image is processed", then the failure message. After the field is cleared `required` shows again.
- Selecting a file marks the image upload control as touched before it is cleared, so the processing error shows at once, also on a field the user had not touched.

### Changed (may need code updates)
- Image processing now times out after 30 seconds by default (`compressionTimeoutMs`). A compression that took longer used to finish, and now fails with the "took too long" message. Raise `compressionTimeoutMs`, or set it to `0`, to keep the old behaviour.

## 21.5.0

### Added
- `showInvalidErrors` on `FormConfig`, with the `InvalidErrorsConfig` type. It is off by default. With `true` (or an object), submitting an invalid form, from the submit button or `triggerSubmit()`, opens one Angular Material snack bar. It has a "Fix N field(s) to continue" heading, lists the invalid fields as `label: message`, shows "+N more" past `maxErrors` and has a Dismiss button. `InvalidErrorsConfig` sets `duration` (ms, default `8000`, `0` keeps it open until dismissed), `maxErrors` (default `5`) and `dismissLabel` (default `'Dismiss'`). Only one snack bar is open at a time, so a second invalid submit replaces the first. It does not move focus.
- `invalidFields` signal on `<crispr-form>`: what is wrong right now, one `InvalidField` per invalid field in config order, whether or not the fields have been touched. It keeps the same array while nothing observable has changed.
- `invalidSubmit` output on `<crispr-form>`: emits the same array when the form is submitted while invalid. `submitted` is unchanged and still fires for every submit.
- `getInvalidFields(config, group, errorDictionary?)` and the `InvalidField` type (`{ path, label, message, errorKey, control }`) are exported, for lists built outside `<crispr-form>`. Fields are named by `label`, else `heading.label`, else `controlName`, and fields inside sub-groups and group lists as `Street in Address` or `Photo in Photos 2` (`itemLabelBuilder` is used for list items when set). A group's own validator error is listed only when none of its fields are. Messages prefer the form's `errorDictionary` over the defaults.
- `@tft/crispr-forms-testing`: `testRadioField` (picked up by `testForm` and `testField`) and the `getRadioGroup`, `getRadioOption` and `selectRadioOption` helpers.
- Optional `label` on the `RADIO` field. It is shown above the radio group and is the group's accessible name (`aria-labelledby`). A radio with only a `heading` is named from the heading's text (`aria-label`), so existing radios get an accessible name without a config change. `heading` still captions the group as before.

### Fixed
- The `RADIO` field's validation error is shown under its radio group. It was rendered at the end of the form, outside the field (it could overlap the form's last button), and `getError(page, id, 'radio')` from `@tft/crispr-forms-testing` could not find it. The radio group now keeps 16px of space below its options, so the error sits clear of them instead of overlapping, and the content below does not jump when an error appears.

### Changed (may need code updates)
- `@tft/crispr-forms` now requires `@tft/form-validation-handler` `^21.2.0` (it was `^21.1.0`), which exports the `getErrorMessage` it uses. Update both packages together.

## 21.4.0

### Changed (may need code updates)
- The `UNIT_CONVERSION` field now passes the stored value to `initialDisplayValueConversion` unchanged. A stored `0` used to arrive as `null`, so the two could not be told apart. It now arrives as `0`, and only a missing value arrives as `null`. A conversion that treats a falsy `value` as "no measurement" (for example `value ? convert(value) : 0`) now gets `0` for a stored `0` and should check `value == null` instead.
- `storedValueConversion` and `initialDisplayValueConversion` on the `UNIT_CONVERSION` field may now return `null` as well as a number. Return `null` from both for an empty measurement and the field stays `null` on load, so a `required` field is invalid until the user enters a value. Existing configs that return a number keep compiling and behave as before.

## 21.3.0

### Added
- `clearable` and `clearButtonLabel` on the `DATEPICKER` field. With `clearable: true`, a small text button (no icon) appears next to the calendar toggle while the control has a value and is enabled. Clicking it sets the value to `null` and marks the control dirty and touched, so a required field shows its required error. `clearButtonLabel` sets the button's visible text (default `'Clear'`). Both are off by default, so existing forms are unchanged.
- `CrisprControlComponent` exposes `controlValue` and `controlEnabled` signals next to `controlValid` and `controlTouched`. They follow the control when the form changes it from outside the template.
- `@tft/crispr-forms-testing`: `testDatepickerField` covers clearable datepickers, with new `enterDatepickerDate` and `getDatepickerClearButton` helpers.
- `@tft/crispr-forms-testing`: `testDatepickerField` also checks the `cellClassFunction` and `dateClass` options by comparing every day of an open calendar with the classes the config returns, with new `openDatepickerCalendar`, `closeDatepickerCalendar` and `getCalendarDayClasses` helpers.

## 21.2.0

### Fixed
- The field components are lazily loaded again, restoring the chunking of 21.0.x. 21.1.0 to 21.1.3 shipped one bundle that statically imported `@angular/google-maps`, `browser-image-compression` and `@angular/material-date-fns-adapter`. They are no longer part of the entry bundle.

### Changed (may need code updates)
- The field components (`InputFieldComponent`, `SelectFieldComponent`, `MapFieldComponent`, `OptionComponent`, and so on) and `FormGroupListComponent` are exported from the entry point as types only. `SubGroupComponent` and `SubGroupModule` are not exported. They were exported as values in 21.1.0 to 21.1.3, and the exports were reverted because they defeated lazy loading. Type uses such as `ComponentRef<InputFieldComponent>` keep working. `CrisprFormComponent`, `FieldContainerComponent`, the file upload, file dropzone, selected file, heading and info components, the directives and the pipes are still exported as values.

## 21.1.1

### Fixed
- Form group list with a `displayItemComponent`: opening an item for editing no longer opens the last item as well. When nothing is selected the last item is the one open for editing. Adding an item now opens the new item for editing, and deleting an item keeps the selection on the same item (or clears it if that item was deleted).
- A field hidden through `hideDisabled` no longer keeps its place in a flex or grid form. The field component's own element, and any `classes` set on it, used to stay in the layout and leave an empty slot and gap.
- Hints on the input, select, textarea, file upload, autocomplete, chiplist, datepicker and unit conversion fields now follow the control's state when the form changes it from outside the template (`markAsTouched`, `setErrors`, `patchValue`, an async validator finishing). `CrisprControlComponent` exposes this as the `controlValid`, `controlTouched` and `hintVisible` signals.
- The map field no longer has an unused `onSelectLocation` handler. The map was already recentred on the chosen location.
- The `SLIDER` field's `displayWith` falls back to the raw value when it is unset.

## 21.1.0

Angular modernization: standalone, signals, zoneless-ready and `strictTemplates`-clean.

### Added
- `processingState` signal and `processingStateChange` callback on the `IMAGE_UPLOAD` field (`'idle' | 'processing' | 'failed'`). While an image compresses, and after compression fails, the control is invalid with the `imageProcessing` or `imageProcessingFailed` error, so a form can no longer be submitted mid-compression. Buttons with `disabledOnInvalidForm` are disabled in that window.

### Fixed
- `filesChanged` on `IMAGE_UPLOAD` and `FILE_UPLOAD` fires: with the final processed `File`, or the selected or dropped `FileList`, once it is set as the control value. It was declared but never called, so existing callbacks start running.
- An image compression failure no longer breaks the field for later selections. Selecting a new image, clearing, resetting or destroying the field cancels the compression in flight, and the preview no longer replays a stale image.
- Group list items receive their initial values. Nested fields that read only the `value` input (such as `AUTOCOMPLETE_CHIPLIST`) used to start empty and fire their required validators.
- An initial value of `0`, `false` or `''` is no longer turned into `null`. A checkbox seeded with `false` now reports `false`, and `Validators.required` treats it as filled; use `Validators.requiredTrue` for "must be ticked".
- `@tft/crispr-forms-testing` can be imported again. A previous build failed with `Cannot find module .../helpers/form.helpers`. Its README is rewritten for consumers and included in the published package.
- `FILE_UPLOAD`: the `uploadComponent` passed to `uploadFiles` keeps its `isUploaded` boolean, now signal-backed, so assigning it asynchronously re-renders the field without zone.js.

### Deprecated
- `CrisprFormsModule`, `CrisprPipesModule` and `SubGroupModule` are deprecated. They still work, but they will be removed in the next major version. Import the standalone pieces (`CrisprFormComponent`, `FieldContainerComponent`, `SubGroupComponent`, `InitialControlValuePipe`, …) directly.

### Changed (may need code updates)
- All inputs, outputs and view queries are signal-based (`input()`, `output()`, `viewChild()`). Template bindings work as before. Code that set a component input directly (`instance.foo = x`) must use `ComponentRef.setInput()` instead.
- Outputs are `OutputEmitterRef`s. `.subscribe()` still works, but they are no longer RxJS observables, so `.pipe()` is not available (e.g. `CrisprControlComponent.valueChanges`). Use `outputToObservable()` if you need operators.
- Template-read state that used to be plain fields is now signals: `FormGroupListComponent.blockValue` and `selectedIndex`, `SelectFieldComponent.allSelected` and `ImageUploadFieldComponent.progress`.
- Works in zoneless apps (`provideZonelessChangeDetection()`) as well as zone-based ones.
- `MapFieldComponent` passes the `GoogleMap` component to the `markers` callback on initialisation, matching its declared type and what `onMove` already receives.
- All standalone pieces, including the `ui/*` field components, are exported from the package entry point.
- Peer dependencies now match what the package is built with: Angular (`common`, `core`, `forms`, `material`, `cdk`) `^21.0.0`, up from the stale `^18.0.0`, and `@tft/form-validation-handler` `^21.1.0`, since it imports its standalone directives.
